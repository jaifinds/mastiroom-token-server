import { useEffect, useState } from 'react';

/**
 * Leak-free countdown hook synced to a target epoch timestamp (ms).
 * Cleans up its interval automatically on unmount or when deadline changes.
 */
export function useCountdown(deadlineMs: number | null): number {
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (!deadlineMs) return 0;
    return Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
  });

  useEffect(() => {
    if (!deadlineMs) {
      setSecondsLeft(0);
      return;
    }

    const computeRemaining = () => Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
    setSecondsLeft(computeRemaining());

    const timer = setInterval(() => {
      const next = computeRemaining();
      setSecondsLeft(next);
      if (next <= 0) {
        clearInterval(timer);
      }
    }, 250);

    return () => {
      clearInterval(timer);
    };
  }, [deadlineMs]);

  return secondsLeft;
}
