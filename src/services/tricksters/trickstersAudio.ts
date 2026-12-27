import {
  HIGH_IMPACT_SFX,
  computeDuckedBgmGain,
  shouldAllowSfxRetrigger,
} from '@/services/audio/audioMixPolicy';
import BGM_SOURCE from '../../../assets/audio/bgm_cafe.wav';
import SFX_DEAL from '../../../assets/audio/sfx_deal.wav';
import SFX_FLIP from '../../../assets/audio/sfx_flip.wav';
import SFX_PLAY from '../../../assets/audio/sfx_play.wav';
import SFX_QUESTION from '../../../assets/audio/sfx_question.wav';
import SFX_WIRE_CUT from '../../../assets/audio/sfx_wire_cut.wav';
import SFX_EXPLOSION from '../../../assets/audio/sfx_explosion.wav';
import SFX_TIMER from '../../../assets/audio/sfx_timer.wav';
import SFX_BUTTON from '../../../assets/audio/sfx_button.wav';

export type TrickstersSfxName =
  | 'deal'
  | 'flip'
  | 'play'
  | 'question'
  | 'wire_cut'
  | 'explosion'
  | 'timer'
  | 'button';

interface AudioPlayerLike {
  volume: number;
  loop?: boolean;
  play(): void;
  pause?(): void;
  seekTo?(seconds: number): Promise<void> | void;
  remove?(): void;
}

interface ExpoAudioModuleLike {
  createAudioPlayer?: (source: number) => AudioPlayerLike;
  setAudioModeAsync?: (opts: Record<string, unknown>) => Promise<void>;
}

const SFX_SOURCES: Record<TrickstersSfxName, number> = {
  deal: SFX_DEAL,
  flip: SFX_FLIP,
  play: SFX_PLAY,
  question: SFX_QUESTION,
  wire_cut: SFX_WIRE_CUT,
  explosion: SFX_EXPLOSION,
  timer: SFX_TIMER,
  button: SFX_BUTTON,
};

function getExpoAudio(): ExpoAudioModuleLike | null {
  if (process.env.NODE_ENV === 'test') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio') as ExpoAudioModuleLike;
  } catch {
    return null;
  }
}

/**
 * Native `expo-audio` playback controller for Tricksters Cafe:
 * - Seamless looping jazz-noir lounge BGM with smooth ducking on `question`/`explosion`.
 * - Anti-stacking preloaded SFX pool wired to the Game Effect slider (0..100).
 * - Clean background pause/resume and full teardown on exit.
 */
export class TrickstersAudioController {
  private bgm: AudioPlayerLike | null = null;
  private sfxPool = new Map<TrickstersSfxName, AudioPlayerLike>();
  private lastPlayedMs = new Map<TrickstersSfxName, number>();
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private musicVolume = 0.5;
  private sfxVolume = 0.75;
  private pausedForBackground = false;
  private duckActive = false;
  private initialized = false;
  private lifecycleGen = 0;

  async init(initialMusicPct: number, initialSfxPct: number): Promise<void> {
    this.musicVolume = Math.max(0, Math.min(1, initialMusicPct / 100));
    this.sfxVolume = Math.max(0, Math.min(1, initialSfxPct / 100));
    this.pausedForBackground = false;
    if (this.initialized) {
      this.syncBgmOutput();
      return;
    }

    const gen = ++this.lifecycleGen;
    const mod = getExpoAudio();
    if (!mod?.createAudioPlayer) return;

    try {
      await mod.setAudioModeAsync?.({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
        interruptionMode: 'mixWithOthers',
      });
    } catch {
      // Non-fatal audio session config
    }
    if (gen !== this.lifecycleGen) return;

    try {
      const player = mod.createAudioPlayer(BGM_SOURCE);
      if (gen !== this.lifecycleGen) {
        player.pause?.();
        player.remove?.();
        return;
      }
      player.loop = true;
      this.bgm = player;
      this.initialized = true;
      this.syncBgmOutput();
    } catch {
      this.bgm = null;
    }
  }

  private syncBgmOutput(): void {
    if (!this.bgm) return;
    try {
      const effective = computeDuckedBgmGain(this.musicVolume, 0.45, {
        muted: false,
        pausedForBackground: this.pausedForBackground,
        duckActive: this.duckActive,
      });
      this.bgm.volume = effective;
      if (effective <= 0) {
        this.bgm.pause?.();
      } else {
        this.bgm.play();
      }
    } catch {
      // Ignore native playback race
    }
  }

  setMusicVolume(pct: number): void {
    this.musicVolume = Math.max(0, Math.min(1, pct / 100));
    this.syncBgmOutput();
  }

  setSfxVolume(pct: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, pct / 100));
  }

  setPausedForBackground(paused: boolean): void {
    this.pausedForBackground = paused;
    this.syncBgmOutput();
  }

  playSfx(name: TrickstersSfxName): void {
    if (this.pausedForBackground || this.sfxVolume <= 0) return;
    const now = Date.now();
    if (!shouldAllowSfxRetrigger(name, this.lastPlayedMs.get(name), now)) return;
    this.lastPlayedMs.set(name, now);

    if (HIGH_IMPACT_SFX.has(name)) {
      this.duckActive = true;
      this.syncBgmOutput();
      if (this.duckTimer) clearTimeout(this.duckTimer);
      this.duckTimer = setTimeout(() => {
        this.duckActive = false;
        this.duckTimer = null;
        this.syncBgmOutput();
      }, 650);
    }

    const mod = getExpoAudio();
    if (!mod?.createAudioPlayer) return;

    try {
      let player = this.sfxPool.get(name);
      if (!player) {
        player = mod.createAudioPlayer(SFX_SOURCES[name]);
        this.sfxPool.set(name, player);
      }
      player.volume = this.sfxVolume;
      const seekRes = player.seekTo?.(0);
      if (seekRes && typeof (seekRes as Promise<void>).then === 'function') {
        const expected = player;
        void (seekRes as Promise<void>).finally(() => {
          if (
            this.pausedForBackground ||
            this.sfxVolume <= 0 ||
            this.sfxPool.get(name) !== expected
          ) {
            return;
          }
          try {
            expected.play();
          } catch {
            // Ignore race
          }
        });
      } else {
        player.play();
      }
    } catch {
      // Never block gameplay on audio errors
    }
  }

  dispose(): void {
    this.lifecycleGen += 1;
    if (this.duckTimer) {
      clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    this.duckActive = false;
    this.pausedForBackground = false;
    this.lastPlayedMs.clear();
    try {
      this.bgm?.pause?.();
      this.bgm?.remove?.();
    } catch {
      // Ignore cleanup error
    }
    this.bgm = null;
    for (const player of this.sfxPool.values()) {
      try {
        player.pause?.();
        player.remove?.();
      } catch {
        // Ignore cleanup error
      }
    }
    this.sfxPool.clear();
    this.initialized = false;
  }
}

export const trickstersAudio = new TrickstersAudioController();
