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
 * - Seamless looping cafe lounge BGM (`bgm_cafe.wav`) wired to the Music slider (0..100).
 * - Low-latency preloaded SFX cues wired to the Game Effect slider (0..100).
 * - Safe no-op in Jest / unlinked environments (never crashes JS thread).
 */
export class TrickstersAudioController {
  private bgm: AudioPlayerLike | null = null;
  private sfxPool = new Map<TrickstersSfxName, AudioPlayerLike>();
  private musicVolume = 0.5;
  private sfxVolume = 0.75;
  private initialized = false;

  async init(initialMusicPct: number, initialSfxPct: number): Promise<void> {
    this.musicVolume = Math.max(0, Math.min(1, initialMusicPct / 100));
    this.sfxVolume = Math.max(0, Math.min(1, initialSfxPct / 100));
    if (this.initialized) {
      this.setMusicVolume(initialMusicPct);
      return;
    }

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

    try {
      const player = mod.createAudioPlayer(BGM_SOURCE);
      player.loop = true;
      player.volume = this.musicVolume * 0.45;
      if (this.musicVolume > 0) {
        player.play();
      }
      this.bgm = player;
      this.initialized = true;
    } catch {
      this.bgm = null;
    }
  }

  setMusicVolume(pct: number): void {
    this.musicVolume = Math.max(0, Math.min(1, pct / 100));
    if (!this.bgm) return;
    try {
      this.bgm.volume = this.musicVolume * 0.45;
      if (this.musicVolume <= 0) {
        this.bgm.pause?.();
      } else {
        this.bgm.play();
      }
    } catch {
      // Ignore native playback race
    }
  }

  setSfxVolume(pct: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, pct / 100));
  }

  playSfx(name: TrickstersSfxName): void {
    if (this.sfxVolume <= 0) return;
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
        void (seekRes as Promise<void>).finally(() => {
          try {
            player?.play();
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
