import {
  HIGH_IMPACT_SFX,
  computeDuckedBgmGain,
  shouldAllowSfxRetrigger,
} from '@/services/audio/audioMixPolicy';
import HS_BGM_SUSPENSE from '../../../assets/audio/hs_bgm_suspense.wav';
import HS_SFX_CLICK from '../../../assets/audio/hs_sfx_click.wav';
import HS_SFX_FOOTSTEP from '../../../assets/audio/hs_sfx_footstep.wav';
import HS_SFX_TRANSFORM from '../../../assets/audio/hs_sfx_transform.wav';
import HS_SFX_XRAY from '../../../assets/audio/hs_sfx_xray.wav';
import HS_SFX_COUNTER from '../../../assets/audio/hs_sfx_counter.wav';
import HS_SFX_ALERT from '../../../assets/audio/hs_sfx_alert.wav';
import HS_SFX_ELIMINATE from '../../../assets/audio/hs_sfx_eliminate.wav';
import HS_SFX_TICK from '../../../assets/audio/hs_sfx_tick.wav';

export type HideAndSeekSfxName =
  | 'click'
  | 'footstep'
  | 'transform'
  | 'xray'
  | 'counter'
  | 'alert'
  | 'eliminate'
  | 'tick';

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

const SFX_SOURCES: Record<HideAndSeekSfxName, number> = {
  click: HS_SFX_CLICK,
  footstep: HS_SFX_FOOTSTEP,
  transform: HS_SFX_TRANSFORM,
  xray: HS_SFX_XRAY,
  counter: HS_SFX_COUNTER,
  alert: HS_SFX_ALERT,
  eliminate: HS_SFX_ELIMINATE,
  tick: HS_SFX_TICK,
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
 * Native `expo-audio` sound controller for 3D Hide and Seek.
 * - Looping suspense BGM (`hs_bgm_suspense.wav`) with smooth ducking during alerts/eliminations.
 * - Per-cue anti-stacking SFX pool (zero clipping distortion) scaled by Sound slider (0..100).
 * - Clean pause/resume on app background/foreground and full disposal on exit.
 */
export class HideAndSeekAudioController {
  private bgm: AudioPlayerLike | null = null;
  private sfxPool = new Map<HideAndSeekSfxName, AudioPlayerLike>();
  private lastPlayedMs = new Map<HideAndSeekSfxName, number>();
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private bgmVolume = 0.5;
  private sfxVolume = 0.75;
  private speakerMuted = false;
  private pausedForBackground = false;
  private duckActive = false;
  private initialized = false;
  private lifecycleGen = 0;

  async init(initialBgmPct: number, initialSfxPct: number): Promise<void> {
    this.bgmVolume = Math.max(0, Math.min(1, initialBgmPct / 100));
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
      // Non-fatal audio mode setup
    }
    if (gen !== this.lifecycleGen) return;

    try {
      const player = mod.createAudioPlayer(HS_BGM_SUSPENSE);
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
      const effective = computeDuckedBgmGain(this.bgmVolume, 0.48, {
        muted: this.speakerMuted,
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
      // Ignore native race
    }
  }

  setBgmVolume(pct: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, pct / 100));
    this.syncBgmOutput();
  }

  setSfxVolume(pct: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, pct / 100));
  }

  setSpeakerMuted(muted: boolean): void {
    this.speakerMuted = muted;
    this.syncBgmOutput();
  }

  setPausedForBackground(paused: boolean): void {
    this.pausedForBackground = paused;
    this.syncBgmOutput();
  }

  playSfx(name: HideAndSeekSfxName): void {
    if (this.speakerMuted || this.pausedForBackground || this.sfxVolume <= 0) return;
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
            this.speakerMuted ||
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
      // Never crash gameplay on audio error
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
      // Ignore cleanup race
    }
    this.bgm = null;
    for (const p of this.sfxPool.values()) {
      try {
        p.pause?.();
        p.remove?.();
      } catch {
        // Ignore cleanup race
      }
    }
    this.sfxPool.clear();
    this.initialized = false;
  }
}

export const hideAndSeekAudio = new HideAndSeekAudioController();
