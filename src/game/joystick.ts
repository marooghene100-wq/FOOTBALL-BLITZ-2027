import { mapPointerDeltaToJoystick } from './orientation';

export const JOYSTICK_DEAD_ZONE = 0.08;
export const JOYSTICK_MIN_ACTIVE_MAGNITUDE = 0.22;

export interface JoystickSampleParams {
  clientX: number;
  clientY: number;
  centerX: number;
  centerY: number;
  maxRadiusPx: number;
  knobMaxPx: number;
  rotated: boolean;
  deadZone?: number;
}

export interface JoystickOutput {
  /** Normalized horizontal movement vector in [-1, 1] (unit-circle clamped: hypot(x, y) <= 1). */
  x: number;
  /** Normalized vertical movement vector in [-1, 1] (unit-circle clamped: hypot(x, y) <= 1). */
  y: number;
  /** Visual handle X offset in local CSS pixels (clamped within knobMaxPx circle). */
  knobX: number;
  /** Visual handle Y offset in local CSS pixels (clamped within knobMaxPx circle). */
  knobY: number;
  /** Resulting movement magnitude in [0, 1]. */
  magnitude: number;
  /** True when displacement exceeds the dead zone and emits active movement input. */
  active: boolean;
}

export const ZERO_JOYSTICK_OUTPUT: JoystickOutput = {
  x: 0,
  y: 0,
  knobX: 0,
  knobY: 0,
  magnitude: 0,
  active: false,
};

/**
 * Computes normalized analog movement vector and visual handle offset from a
 * pointer/touch position relative to the joystick base's own center.
 *
 * Guarantees:
 * - Accurate local-axis mapping in both landscape and 90deg auto-rotated portrait layouts.
 * - Strict circular normalization: diagonal movement magnitude NEVER exceeds straight movement.
 * - Single authoritative dead zone with immediate, smooth response past threshold.
 * - Safe clamping when the finger drags outside the joystick ring.
 */
export function computeJoystickOutput(params: JoystickSampleParams): JoystickOutput {
  const {
    clientX,
    clientY,
    centerX,
    centerY,
    maxRadiusPx,
    knobMaxPx,
    rotated,
    deadZone = JOYSTICK_DEAD_ZONE,
  } = params;

  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    !Number.isFinite(centerX) ||
    !Number.isFinite(centerY)
  ) {
    return ZERO_JOYSTICK_OUTPUT;
  }

  const safeMaxR = Math.max(1, Number.isFinite(maxRadiusPx) ? maxRadiusPx : 1);
  const safeKnobMax = Math.max(1, Number.isFinite(knobMaxPx) ? knobMaxPx : safeMaxR);
  const safeDeadZone = Math.min(0.45, Math.max(0, deadZone));

  const localDelta = mapPointerDeltaToJoystick(clientX - centerX, clientY - centerY, rotated);
  const dist = Math.hypot(localDelta.x, localDelta.y);

  if (dist <= 1e-6) {
    return ZERO_JOYSTICK_OUTPUT;
  }

  const ux = localDelta.x / dist;
  const uy = localDelta.y / dist;
  const rawNorm = dist / safeMaxR;
  const clampedNorm = Math.min(1, rawNorm);

  const knobDist = clampedNorm * safeKnobMax;
  const knobX = ux * knobDist;
  const knobY = uy * knobDist;

  if (rawNorm < safeDeadZone) {
    return {
      x: 0,
      y: 0,
      knobX,
      knobY,
      magnitude: 0,
      active: false,
    };
  }

  // Smoothly rescale deflection beyond deadZone into [JOYSTICK_MIN_ACTIVE_MAGNITUDE, 1.0]
  // so small drags feel immediately responsive while full deflection reaches exact 1.0 in every direction.
  const t = Math.min(1, Math.max(0, (clampedNorm - safeDeadZone) / (1 - safeDeadZone)));
  const magnitude = Math.min(
    1,
    JOYSTICK_MIN_ACTIVE_MAGNITUDE + (1 - JOYSTICK_MIN_ACTIVE_MAGNITUDE) * t
  );

  return {
    x: ux * magnitude,
    y: uy * magnitude,
    knobX,
    knobY,
    magnitude,
    active: true,
  };
}

/**
 * Merges analog joystick input with desktop keyboard (WASD / Arrow) input cleanly:
 * - Active joystick takes priority with zero secondary dead-zone loss.
 * - Idle joystick (0, 0) seamlessly yields to keyboard without interference.
 * - Always guarantees hypot(moveX, moveY) <= 1.
 */
export function mergeMovementInput(
  joyX: number,
  joyY: number,
  keyX: number,
  keyY: number
): { moveX: number; moveY: number } {
  const jMag = Math.hypot(joyX, joyY);
  if (jMag > 0.01) {
    if (jMag > 1) {
      return { moveX: joyX / jMag, moveY: joyY / jMag };
    }
    return { moveX: joyX, moveY: joyY };
  }

  const kMag = Math.hypot(keyX, keyY);
  if (kMag > 0.01) {
    if (kMag > 1) {
      return { moveX: keyX / kMag, moveY: keyY / kMag };
    }
    return { moveX: keyX, moveY: keyY };
  }

  return { moveX: 0, moveY: 0 };
}
