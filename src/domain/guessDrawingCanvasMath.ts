import { GD_CONSTANTS } from '@/domain/guessDrawing';
import type { DrawingStroke, StrokePoint } from '@/types/guessDrawing';

/**
 * Pure normalized-coordinate stroke math for crisp freehand rendering and
 * Spark-plan-safe Firestore streaming.
 */

export function simplifyStrokePoints(
  points: readonly StrokePoint[],
  minDist = 0.0085,
  maxPoints: number = GD_CONSTANTS.canvasMaxPointsPerStroke,
): StrokePoint[] {
  if (points.length <= 2) return points.map((p) => ({ x: p.x, y: p.y }));
  const out: StrokePoint[] = [{ x: points[0].x, y: points[0].y }];
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = out[out.length - 1];
    const curr = points[i];
    if (Math.hypot(curr.x - prev.x, curr.y - prev.y) >= minDist) {
      out.push({ x: curr.x, y: curr.y });
      if (out.length >= maxPoints - 1) break;
    }
  }
  const last = points[points.length - 1];
  out.push({ x: last.x, y: last.y });
  return out.slice(0, maxPoints);
}

/**
 * Fills gaps on fast diagonal/curved drags using midpoint linear subdivision so
 * adjacent rotated capsule segments join seamlessly with zero gaps.
 */
export function interpolateStrokePoints(
  points: readonly StrokePoint[],
  maxStepNormalized = 0.028,
  maxOutputPoints = 140,
): StrokePoint[] {
  if (points.length <= 1) return points.map((p) => ({ x: p.x, y: p.y }));
  const out: StrokePoint[] = [{ x: points[0].x, y: points[0].y }];
  for (let i = 1; i < points.length && out.length < maxOutputPoints; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist > maxStepNormalized) {
      const steps = Math.min(8, Math.ceil(dist / maxStepNormalized));
      for (let s = 1; s < steps && out.length < maxOutputPoints; s += 1) {
        const t = s / steps;
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        });
      }
    }
    if (out.length < maxOutputPoints) {
      out.push({ x: b.x, y: b.y });
    }
  }
  return out;
}

export function shouldFlushStrokeBatch(
  lastFlushMs: number,
  nowMs: number,
  pendingCount: number,
  minIntervalMs = 260,
  forceFlushCount = 4,
): boolean {
  if (pendingCount <= 0) return false;
  if (pendingCount >= forceFlushCount) return true;
  return nowMs - lastFlushMs >= minIntervalMs;
}

export interface ClearUndoState {
  strokes: DrawingStroke[];
  expiresAtMs: number;
}

export function canRestoreClearedCanvas(
  backup: ClearUndoState | null,
  nowMs: number,
): boolean {
  return Boolean(backup && backup.strokes.length > 0 && nowMs <= backup.expiresAtMs);
}
