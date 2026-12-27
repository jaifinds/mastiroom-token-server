/**
 * Pure audio mixing discipline helpers:
 * - Per-cue anti-stacking gate (prevents harsh distortion on rapid taps/footsteps).
 * - Smooth BGM ducking multiplier during high-impact SFX (`explosion`, `eliminate`, `alert`, `question`).
 * - Clean mute/background silence guarantees.
 */

export const SFX_MIN_INTERVAL_MS: Record<string, number> = {
  click: 55,
  button: 55,
  footstep: 190,
  tick: 240,
  deal: 90,
  flip: 90,
  play: 110,
  question: 260,
  wire_cut: 160,
  explosion: 350,
  transform: 280,
  xray: 300,
  counter: 260,
  alert: 320,
  eliminate: 320,
};

export const HIGH_IMPACT_SFX = new Set<string>([
  'explosion',
  'eliminate',
  'alert',
  'question',
]);

export function shouldAllowSfxRetrigger(
  cueName: string,
  lastPlayedMs: number | undefined,
  nowMs: number,
): boolean {
  if (lastPlayedMs === undefined) return true;
  const minGap = SFX_MIN_INTERVAL_MS[cueName] ?? 80;
  return nowMs - lastPlayedMs >= minGap;
}

export function computeDuckedBgmGain(
  baseVolume01: number,
  maxGain: number,
  options: {
    muted: boolean;
    pausedForBackground: boolean;
    duckActive: boolean;
  },
): number {
  if (options.muted || options.pausedForBackground) return 0;
  const clamped = Math.max(0, Math.min(1, baseVolume01));
  const duckMultiplier = options.duckActive ? 0.36 : 1.0;
  return clamped * maxGain * duckMultiplier;
}
