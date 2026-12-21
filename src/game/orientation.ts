import type { AppScreen, DribbleSkillType, SwipeDirection } from './types';

export const SPRINT_SWIPE_THRESHOLD_PX = 28;

export interface StageDimensions {
  width: number;
  height: number;
}

/**
 * Determines whether the game stage should automatically rotate 90deg clockwise
 * into landscape layout while in-game on a portrait viewport.
 */
export function shouldAutoRotateInGame(
  screen: AppScreen,
  viewportWidth: number,
  viewportHeight: number,
  autoRotateEnabled = true
): boolean {
  if (!autoRotateEnabled) return false;
  if (screen !== 'playing' && screen !== 'paused' && screen !== 'gameover') {
    return false;
  }
  return viewportHeight > viewportWidth;
}

/**
 * Returns the logical CSS dimensions of the game stage.
 * When rotated 90deg clockwise on a portrait viewport, stage width = viewportHeight
 * and stage height = viewportWidth so the full phone screen becomes landscape.
 */
export function getStageDimensions(
  viewportWidth: number,
  viewportHeight: number,
  rotated: boolean
): StageDimensions {
  if (rotated) {
    return { width: viewportHeight, height: viewportWidth };
  }
  return { width: viewportWidth, height: viewportHeight };
}

/**
 * Maps screen-space pointer offset (clientX - centerX, clientY - centerY)
 * into the joystick's local axis space.
 *
 * When the stage is rotated +90deg clockwise:
 *   local (lx, ly) -> screen (-ly, +lx)
 *   inverse: lx = +dyScreen, ly = -dxScreen
 */
export function mapPointerDeltaToJoystick(
  dxScreen: number,
  dyScreen: number,
  rotated: boolean
): { x: number; y: number } {
  if (!rotated) {
    return { x: dxScreen, y: dyScreen };
  }
  return {
    x: dyScreen || 0,
    y: -dxScreen || 0,
  };
}

/**
 * Classifies a pointer drag starting on the Sprint button into a cardinal
 * swipe direction ('up' | 'down' | 'left' | 'right'), respecting 90deg auto-rotation
 * and filtering out accidental small touches below thresholdPx.
 */
export function classifySprintSwipe(
  dxScreen: number,
  dyScreen: number,
  rotated: boolean,
  thresholdPx = SPRINT_SWIPE_THRESHOLD_PX
): SwipeDirection | null {
  const local = mapPointerDeltaToJoystick(dxScreen, dyScreen, rotated);
  const dist = Math.hypot(local.x, local.y);
  if (dist < thresholdPx) return null;
  if (Math.abs(local.x) >= Math.abs(local.y)) {
    return local.x >= 0 ? 'right' : 'left';
  }
  return local.y >= 0 ? 'down' : 'up';
}

/**
 * Maps the four cardinal Sprint-button swipe directions to their dribbling skills.
 */
export function mapSwipeToSkill(dir: SwipeDirection): DribbleSkillType {
  switch (dir) {
    case 'up':
      return 'flip';
    case 'left':
      return 'lift';
    case 'right':
      return 'stepover';
    case 'down':
      return 'elastico';
  }
}

/**
 * Best-effort native Android/mobile landscape orientation lock on user gesture.
 * Gracefully no-ops in unsupported browsers or restricted iframes.
 */
export async function tryLockLandscapeOrientation(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
      | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
      return true;
    }
  } catch {
    // Expected on desktop browsers or without fullscreen permission; CSS auto-rotate handles it seamlessly.
  }
  return false;
}

export function tryUnlockOrientation(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.screen?.orientation && typeof window.screen.orientation.unlock === 'function') {
      window.screen.orientation.unlock();
    }
  } catch {
    // Ignore unsupported unlock
  }
}
