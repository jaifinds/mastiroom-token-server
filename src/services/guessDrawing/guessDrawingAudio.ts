import { shouldAllowSfxRetrigger } from '@/services/audio/audioMixPolicy';
import GD_SFX_CLICK from '../../../assets/audio/gd_sfx_click.wav';
import GD_SFX_DRAW from '../../../assets/audio/gd_sfx_draw.wav';
import GD_SFX_CORRECT from '../../../assets/audio/gd_sfx_correct.wav';
import GD_SFX_WRONG from '../../../assets/audio/gd_sfx_wrong.wav';
import GD_SFX_HINT from '../../../assets/audio/gd_sfx_hint.wav';
import GD_SFX_ROUND_END from '../../../assets/audio/gd_sfx_round_end.wav';
import GD_SFX_GAME_OVER from '../../../assets/audio/gd_sfx_game_over.wav';

export type GuessDrawingSfxName =
  | 'click'
  | 'draw'
  | 'correct'
  | 'wrong'
  | 'hint'
  | 'round_end'
  | 'game_over';

interface AudioPlayerLike {
  volume: number;
  play(): void;
  pause?(): void;
  seekTo?(seconds: number): Promise<void> | void;
  remove?(): void;
}

interface ExpoAudioModuleLike {
  createAudioPlayer?: (source: number) => AudioPlayerLike;
}

const SFX_SOURCES: Record<GuessDrawingSfxName, number> = {
  click: GD_SFX_CLICK,
  draw: GD_SFX_DRAW,
  correct: GD_SFX_CORRECT,
  wrong: GD_SFX_WRONG,
  hint: GD_SFX_HINT,
  round_end: GD_SFX_ROUND_END,
  game_over: GD_SFX_GAME_OVER,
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

export class GuessDrawingAudioController {
  private pool = new Map<GuessDrawingSfxName, AudioPlayerLike>();
  private lastPlayed = new Map<GuessDrawingSfxName, number>();
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  playSfx(name: GuessDrawingSfxName): void {
    if (!this.enabled) return;
    const now = Date.now();
    if (!shouldAllowSfxRetrigger(name, this.lastPlayed.get(name), now)) return;
    this.lastPlayed.set(name, now);

    const mod = getExpoAudio();
    if (!mod?.createAudioPlayer) return;
    try {
      let player = this.pool.get(name);
      if (!player) {
        player = mod.createAudioPlayer(SFX_SOURCES[name]);
        this.pool.set(name, player);
      }
      player.volume = name === 'draw' ? 0.35 : 0.78;
      const seekRes = player.seekTo?.(0);
      if (seekRes && typeof (seekRes as Promise<void>).then === 'function') {
        const expected = player;
        void (seekRes as Promise<void>).finally(() => {
          if (!this.enabled || this.pool.get(name) !== expected) return;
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
      // Non-fatal audio fallback
    }
  }

  dispose(): void {
    this.lastPlayed.clear();
    for (const p of this.pool.values()) {
      try {
        p.pause?.();
        p.remove?.();
      } catch {
        // Ignore cleanup race
      }
    }
    this.pool.clear();
  }
}

export const guessDrawingAudio = new GuessDrawingAudioController();
