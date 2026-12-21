import { PITCH_H, PITCH_W } from './constants';
import type { Ball, CameraState, Player } from './types';

export interface ViewportSize {
  width: number;
  height: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  scale: number;
}

export interface CameraFocusPoint {
  x: number;
  y: number;
}

/**
 * Computes the desired world-space camera focus point without EVER mutating
 * ball or player world coordinates.
 *
 * - When the controlled player is close to the ball, gently blends both for readable framing.
 * - As distance between ball and selected player grows (long passes, clearances, loose ball
 *   in empty half, or manual GK selection), smoothly decays player pull to 0 so the camera
 *   independently follows the ball's true world coordinates across the full pitch.
 */
export function computeCameraFocus(
  ball: Pick<Ball, 'x' | 'y' | 'vx' | 'vy'> & { z?: number },
  controlled?: Pick<Player, 'x' | 'y'> | null,
  playerLocked = false
): CameraFocusPoint {
  const leadX = Math.max(-85, Math.min(85, ball.vx * 0.08));
  const leadY = Math.max(-45, Math.min(45, ball.vy * 0.05));
  // Gentle vertical headroom when the ball arcs high so both the airborne ball and its ground shadow stay in view
  const heightHeadroomY = ball.z && ball.z > 24 ? -Math.min(115, (ball.z - 24) * 0.85) : 0;

  if (!controlled) {
    return {
      x: ball.x + leadX,
      y: ball.y + leadY + heightHeadroomY,
    };
  }

  // Player Career locked camera: always keep the created footballer clearly framed while leaning
  // toward the ball so teammates, runs, and incoming passes stay readable on screen.
  if (playerLocked) {
    const offsetX = Math.max(-210, Math.min(210, (ball.x - controlled.x) * 0.34 + leadX * 0.45));
    const offsetY = Math.max(
      -115,
      Math.min(115, (ball.y - controlled.y) * 0.28 + leadY * 0.35 + heightHeadroomY * 0.45)
    );
    return {
      x: controlled.x + offsetX,
      y: controlled.y + offsetY,
    };
  }

  const d = Math.hypot(ball.x - controlled.x, ball.y - controlled.y);
  // Smoothly reduce controlled-player influence from 0.18 (close) -> 0.0 (far >= 360 world units)
  const proximity = d <= 200 ? 1 : d >= 360 ? 0 : (360 - d) / 160;
  const playerWeightX = 0.18 * proximity;
  const playerWeightY = 0.16 * proximity;

  return {
    x: ball.x * (1 - playerWeightX) + controlled.x * playerWeightX + leadX,
    y: ball.y * (1 - playerWeightY) + controlled.y * playerWeightY + leadY + heightHeadroomY,
  };
}

/**
 * Angled top-down 2.5D broadcast projection matching the visual reference:
 * - Stadium stands and LED ad boards occupy the top ~13% of the viewport.
 * - The pitch fills the screen in trapezoidal perspective:
 *   narrower near the far (top) touchline, wider near the near (bottom) touchline.
 * - Camera pans smoothly horizontally (and gently vertically) to follow the action.
 */
export function getCameraBounds(
  viewport: ViewportSize,
  zoom = 1
): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  viewSpanX: number;
  visiblePitchH: number;
} {
  const aspect = viewport.width / Math.max(1, viewport.height);
  const isPortraitMobile = aspect < 0.9;
  const isCompactLandscapeMobile = !isPortraitMobile && (viewport.height <= 520 || viewport.width <= 960);
  const safeZoom = Math.max(1, Math.min(1.35, Number.isFinite(zoom) ? zoom : 1));

  // Broadcast-proportioned framing: keeps players, goals, and penalty boxes full & authentic
  // without making the pitch feel oversized or empty on mobile or desktop.
  const baseViewSpanX = isPortraitMobile
    ? 860
    : isCompactLandscapeMobile
      ? Math.max(960, Math.min(1150, 690 * Math.max(1.35, Math.min(1.75, aspect))))
      : Math.max(960, Math.min(1210, 770 * Math.max(1.15, Math.min(1.62, aspect))));
  const viewSpanX = safeZoom > 1 ? baseViewSpanX / safeZoom : baseViewSpanX;
  const halfSpanX = viewSpanX * 0.5;
  const marginX = 195; // allow framing goals, behind-goal stands, corner arcs, and byline play cleanly
  const minClampX = safeZoom > 1 ? 225 : 310;
  const minX = Math.min(PITCH_W * 0.5, Math.max(halfSpanX - marginX, minClampX));
  const maxX = Math.max(PITCH_W * 0.5, PITCH_W - minX);

  // Compact vertical tactical corridor (~840 on mobile landscape, ~940-980 portrait/desktop)
  // that pans cleanly to both touchlines and all 4 corners while giving players authentic screen presence!
  const baseVisiblePitchH = Math.min(PITCH_H, isPortraitMobile ? 930 : isCompactLandscapeMobile ? 840 : 980);
  const visiblePitchH = safeZoom > 1 ? baseVisiblePitchH / safeZoom : baseVisiblePitchH;
  const halfSpanY = visiblePitchH * 0.5;
  const marginY = 125;
  const minClampY = safeZoom > 1 ? 210 : 310;
  const minY = Math.min(PITCH_H * 0.5, Math.max(halfSpanY - marginY, minClampY));
  const maxY = Math.max(PITCH_H * 0.5, PITCH_H - minY);

  return {
    minX,
    maxX,
    minY,
    maxY,
    viewSpanX,
    visiblePitchH,
  };
}

export function clampCamera(cam: CameraState, viewport: ViewportSize): void {
  const bounds = getCameraBounds(viewport, cam.zoom ?? 1);
  cam.x = Math.max(bounds.minX, Math.min(bounds.maxX, cam.x));
  cam.y = Math.max(bounds.minY, Math.min(bounds.maxY, cam.y));
}

/**
 * Pure read-only world-to-screen projection used strictly at render time.
 * Never modifies world coordinates and smoothly extrapolates off-screen objects
 * without pinning or teleporting them back into view.
 */
export function worldToScreen(
  wx: number,
  wy: number,
  wz: number,
  cam: CameraState,
  viewport: ViewportSize
): ProjectedPoint {
  const { width, height } = viewport;
  const { viewSpanX, visiblePitchH } = getCameraBounds(viewport, cam.zoom ?? 1);

  // Pitch top & bottom screen bands (top ~16% gives upper stands & roof authentic broadcast presence)
  const topTouchlineY = height * 0.16;
  const bottomTouchlineY = height * 0.968;

  // Vertical normalized depth t centered around cam.y across the pitch
  const viewTopWorldY = cam.y - visiblePitchH * 0.5;
  const tRaw = (wy - viewTopWorldY) / visiblePitchH;

  // Non-linear perspective depth mapping inside/near view, smooth linear extrapolation far off-screen
  const perspPow = 1.06;
  let tPersp: number;
  if (tRaw >= -0.35 && tRaw <= 1.35) {
    tPersp = tRaw >= 0 ? Math.pow(tRaw, perspPow) : -Math.pow(-tRaw, perspPow);
  } else if (tRaw < -0.35) {
    const edgeVal = -Math.pow(0.35, perspPow);
    const slope = perspPow * Math.pow(0.35, perspPow - 1);
    tPersp = edgeVal + (tRaw + 0.35) * slope;
  } else {
    const edgeVal = Math.pow(1.35, perspPow);
    const slope = perspPow * Math.pow(1.35, perspPow - 1);
    tPersp = edgeVal + (tRaw - 1.35) * slope;
  }

  const screenY = topTouchlineY + tPersp * (bottomTouchlineY - topTouchlineY);

  // Horizontal perspective scale: narrower near top of frame (0.83), wider near bottom (1.17)
  const perspScale = Math.max(0.68, Math.min(1.34, 0.83 + tRaw * 0.34));

  // Base pixels per world unit horizontally
  const basePxPerUnitX = width / viewSpanX;
  const dx = wx - cam.x;
  const screenX = width * 0.5 + dx * basePxPerUnitX * perspScale + cam.shakeX;

  // Visual entity scale proportional to viewport & depth (authentic player-to-pitch ratio on mobile & desktop)
  const verticalPxPerUnit = (bottomTouchlineY - topTouchlineY) / visiblePitchH;
  const baseScale = Math.min(basePxPerUnitX * 1.24, verticalPxPerUnit * 1.28);
  const scale = baseScale * perspScale;

  // Loft/height z moves upward on screen
  const liftedY = screenY - wz * scale * 0.92 + cam.shakeY;

  return {
    x: screenX,
    y: liftedY,
    scale,
  };
}

export interface BallShadowProjection {
  shadow: ProjectedPoint;
  ball: ProjectedPoint;
  heightNorm: number;
  shadowRadiusScale: number;
  shadowOpacity: number;
}

/**
 * Projects the physical ball and its ground shadow from the EXACT same world (x, y) coordinates:
 * - Shadow is always projected onto the ground plane (z = 0) at (ball.x, ball.y).
 * - Ball is projected vertically upward from the same (ball.x, ball.y) by its actual simulated height z.
 * - Neither ever uses predicted landing coordinates.
 */
export function projectBallAndShadow(
  ball: Pick<Ball, 'x' | 'y' | 'z'>,
  cam: CameraState,
  viewport: ViewportSize
): BallShadowProjection {
  const safeZ = Math.max(0, ball.z);
  const shadow = worldToScreen(ball.x, ball.y, 0, cam, viewport);
  const ballPt = worldToScreen(ball.x, ball.y, safeZ, cam, viewport);
  const heightNorm = Math.max(0, Math.min(1, safeZ / 145));
  const shadowRadiusScale = 1.06 - heightNorm * 0.46;
  const shadowOpacity = 0.46 - heightNorm * 0.26;

  return {
    shadow,
    ball: ballPt,
    heightNorm,
    shadowRadiusScale,
    shadowOpacity,
  };
}
