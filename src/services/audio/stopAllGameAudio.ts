import { guessDrawingAudio } from '@/services/guessDrawing/guessDrawingAudio';
import { hideAndSeekAudio } from '@/services/hideAndSeek/hideAndSeekAudio';
import { trickstersAudio } from '@/services/tricksters/trickstersAudio';

/**
 * Guaranteed cross-game audio teardown so switching modes or signing out
 * never leaves stale BGM loops or active SFX players hanging in the background.
 */
export function stopAllGameAudio(): void {
  try {
    trickstersAudio.dispose();
  } catch {
    // Non-fatal cleanup
  }
  try {
    hideAndSeekAudio.dispose();
  } catch {
    // Non-fatal cleanup
  }
  try {
    guessDrawingAudio.dispose();
  } catch {
    // Non-fatal cleanup
  }
}
