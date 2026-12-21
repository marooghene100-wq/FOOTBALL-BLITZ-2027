import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  classifyTackleTouchGesture,
  useControlLayoutSettings,
} from '../game/controlSettings';
import { computeJoystickOutput } from '../game/joystick';
import { classifySprintSwipe } from '../game/orientation';
import type { ChargeAction, HudSnapshot, SwipeDirection } from '../game/types';

export type MobileActionButton =
  | 'pass'
  | 'shoot'
  | 'through'
  | 'cross'
  | 'sprint'
  | 'press'
  | 'tackle'
  | 'standing_tackle'
  | 'slide_tackle'
  | 'teammate_press'
  | 'switch'
  | 'shootout_dive_left'
  | 'shootout_dive_center'
  | 'shootout_dive_right'
  | 'gk_pass'
  | 'gk_lob'
  | 'gk_clear'
  | 'gk_throw'
  | 'gk_kick'
  | 'gk_release'
  | 'gk_dive_left'
  | 'gk_dive_right'
  | 'gk_rush'
  | 'gk_position';

export interface TouchControlCallbacks {
  onJoystickMove: (x: number, y: number) => void;
  onButtonChange: (button: MobileActionButton, pressed: boolean) => void;
  onSkillSwipe: (direction: SwipeDirection) => void;
}

interface MobileControlsProps {
  hud: HudSnapshot;
  callbacks: TouchControlCallbacks;
  rotated?: boolean;
  compact?: boolean;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  callbacks,
  rotated = false,
  compact = false,
}) => {
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const rotatedRef = useRef<boolean>(rotated);
  const callbacksRef = useRef<TouchControlCallbacks>(callbacks);
  rotatedRef.current = rotated;
  callbacksRef.current = callbacks;

  const { settings: layout } = useControlLayoutSettings();
  const buttonPointersRef = useRef<Partial<Record<MobileActionButton, number | null>>>({});
  const sprintSwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    swiped: boolean;
  } | null>(null);
  const tackleSwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    triggeredSlide: boolean;
  } | null>(null);
  const [tackleSwipingUp, setTackleSwipingUp] = useState<boolean>(false);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeButtons, setActiveButtons] = useState<Partial<Record<MobileActionButton, boolean>>>({});

  const mode = hud.controlMode;
  const isPenaltyShootout = hud.phase === 'PENALTY_SHOOTOUT' && Boolean(hud.penaltyShootout);
  const defending = mode === 'defending';
  const goalkeeper = mode === 'goalkeeper';
  const gkDefend = mode === 'goalkeeper_defend';
  const isPlayerCareer = Boolean(hud.playerCareer);
  const careerOffBall = isPlayerCareer && !hud.playerCareer?.userHasBall;
  const isUserSetPiece = mode === 'set_piece' && Boolean(hud.setPiece?.isUserTaking);
  const spType = hud.setPiece?.type ?? null;
  const spStage = hud.setPiece?.stage ?? null;
  const spReady = !spStage || spStage === 'aiming';
  const spPrepStyle = spReady ? '' : 'opacity-60';
  const canSwipeSkill =
    mode === 'attacking' &&
    hud.controlledPlayer.role !== 'GK';
  const chargePct = hud.chargeValue;

  const sampleJoystickAt = useCallback((clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadiusPx = Math.max(20, Math.min(rect.width, rect.height) * 0.38);
    const knobMaxPx = Math.max(20, (el.clientWidth || rect.width) * 0.38);

    const out = computeJoystickOutput({
      clientX,
      clientY,
      centerX,
      centerY,
      maxRadiusPx,
      knobMaxPx,
      rotated: rotatedRef.current,
    });

    setKnobOffset({ x: out.knobX, y: out.knobY });
    callbacksRef.current.onJoystickMove(out.x, out.y);
  }, []);

  const resetJoystick = useCallback(() => {
    joyPointerIdRef.current = null;
    joyTouchIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    callbacksRef.current.onJoystickMove(0, 0);
  }, []);

  const releaseAllButtons = useCallback(() => {
    const pointers = buttonPointersRef.current;
    (Object.keys(pointers) as MobileActionButton[]).forEach((key) => {
      if (pointers[key] != null) {
        pointers[key] = null;
        callbacksRef.current.onButtonChange(key, false);
      }
    });
    sprintSwipeRef.current = null;
    tackleSwipeRef.current = null;
    setTackleSwipingUp(false);
    setActiveButtons({});
  }, []);

  // Release stale mode-specific buttons immediately when switching modes so inputs never stick.
  // Intentionally NEVER resets the active joystick drag so movement stays seamless across possession changes.
  useEffect(() => {
    const modeSpecific: MobileActionButton[] = [
      'pass',
      'shoot',
      'through',
      'cross',
      'press',
      'tackle',
      'standing_tackle',
      'slide_tackle',
      'teammate_press',
      'switch',
      'shootout_dive_left',
      'shootout_dive_center',
      'shootout_dive_right',
      'gk_pass',
      'gk_lob',
      'gk_clear',
      'gk_throw',
      'gk_kick',
      'gk_release',
      'gk_dive_left',
      'gk_dive_right',
      'gk_rush',
      'gk_position',
    ];
    for (const key of modeSpecific) {
      if (buttonPointersRef.current[key] != null) {
        buttonPointersRef.current[key] = null;
        callbacksRef.current.onButtonChange(key, false);
      }
    }
    tackleSwipeRef.current = null;
    setTackleSwipingUp(false);
    if (mode !== 'attacking' && buttonPointersRef.current.sprint != null) {
      buttonPointersRef.current.sprint = null;
      sprintSwipeRef.current = null;
      callbacksRef.current.onButtonChange('sprint', false);
      setActiveButtons({});
    } else {
      setActiveButtons((prev) => ({
        sprint: mode === 'attacking' ? prev.sprint : false,
      }));
    }
  }, [mode, spType, hud.phase]);

  // Global window pointer tracking so drags continue smoothly even outside the joystick ring,
  // never deadlock if setPointerCapture is dropped, and reset reliably on release/cancel/blur.
  useEffect(() => {
    const onWindowPointerMove = (ev: PointerEvent) => {
      if (joyPointerIdRef.current === null || ev.pointerId !== joyPointerIdRef.current) return;
      if (ev.cancelable) ev.preventDefault();
      sampleJoystickAt(ev.clientX, ev.clientY);
    };

    const onWindowPointerEnd = (ev: PointerEvent) => {
      if (joyPointerIdRef.current === null || ev.pointerId !== joyPointerIdRef.current) return;
      resetJoystick();
    };

    const onWindowBlur = () => {
      resetJoystick();
      releaseAllButtons();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        resetJoystick();
        releaseAllButtons();
      }
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: false });
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      // Ensure movement & buttons reset cleanly if MobileControls unmounts (e.g. pause / halftime)
      joyPointerIdRef.current = null;
      joyTouchIdRef.current = null;
      callbacksRef.current.onJoystickMove(0, 0);
    };
  }, [releaseAllButtons, resetJoystick, sampleJoystickAt]);

  // Non-passive native touch listeners on the joystick base:
  // - On modern PointerEvent browsers: solely prevents native scroll/rubber-band gestures without duplicating input.
  // - On legacy touch-only browsers without PointerEvent: provides full fallback tracking by touch identifier.
  useEffect(() => {
    const el = joyBaseRef.current;
    if (!el) return;

    const hasPointerEvents = typeof window !== 'undefined' && 'PointerEvent' in window;

    const findTrackedTouch = (touches: TouchList, id: number): Touch | null => {
      for (let i = 0; i < touches.length; i++) {
        if (touches[i].identifier === id) return touches[i];
      }
      return null;
    };

    const onTouchStart = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
      if (hasPointerEvents) return;
      const touch = ev.changedTouches[0];
      if (!touch) return;
      joyTouchIdRef.current = touch.identifier;
      sampleJoystickAt(touch.clientX, touch.clientY);
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
      if (hasPointerEvents || joyTouchIdRef.current === null) return;
      const touch = findTrackedTouch(ev.touches, joyTouchIdRef.current);
      if (touch) {
        sampleJoystickAt(touch.clientX, touch.clientY);
      }
    };

    const onTouchEndOrCancel = (ev: TouchEvent) => {
      if (hasPointerEvents || joyTouchIdRef.current === null) return;
      const ended = findTrackedTouch(ev.changedTouches, joyTouchIdRef.current);
      if (ended) {
        resetJoystick();
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    if (!hasPointerEvents) {
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEndOrCancel);
      window.addEventListener('touchcancel', onTouchEndOrCancel);
    }

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      if (!hasPointerEvents) {
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEndOrCancel);
        window.removeEventListener('touchcancel', onTouchEndOrCancel);
      }
    };
  }, [resetJoystick, sampleJoystickAt]);

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore secondary mouse buttons (right-click)
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    // Cleanly adopt this pointer so a missed pointerup on an old pointer can never deadlock the joystick.
    // Action buttons are sibling elements and never trigger handleJoyDown, keeping multi-touch isolated.
    joyPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events or restricted iframes may not support pointer capture;
      // window-level pointermove/pointerup listeners handle tracking seamlessly either way.
    }
    sampleJoystickAt(e.clientX, e.clientY);
  };

  const handleJoyLostCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current === e.pointerId) {
      resetJoystick();
    }
  };

  const preventContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const bindAction = (key: MobileActionButton) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      buttonPointersRef.current[key] = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events in tests may not support capture
      }
      e.currentTarget.blur();
      setActiveButtons((prev) => ({ ...prev, [key]: true }));
      callbacksRef.current.onButtonChange(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (buttonPointersRef.current[key] !== e.pointerId && buttonPointersRef.current[key] != null) {
        return;
      }
      buttonPointersRef.current[key] = null;
      setActiveButtons((prev) => ({ ...prev, [key]: false }));
      callbacksRef.current.onButtonChange(key, false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (buttonPointersRef.current[key] !== e.pointerId && buttonPointersRef.current[key] != null) {
        return;
      }
      buttonPointersRef.current[key] = null;
      setActiveButtons((prev) => ({ ...prev, [key]: false }));
      callbacksRef.current.onButtonChange(key, false);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (buttonPointersRef.current[key] !== e.pointerId) return;
      buttonPointersRef.current[key] = null;
      setActiveButtons((prev) => ({ ...prev, [key]: false }));
      callbacksRef.current.onButtonChange(key, false);
    },
  });

  // Sprint button preserves exact tap/hold sprinting AND silently listens for directional
  // swipe gestures when the controlled outfield player has possession (no arrows, no visual change).
  const bindSprintWithSwipe = () => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      buttonPointersRef.current.sprint = e.pointerId;
      sprintSwipeRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        swiped: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events in tests may not support capture
      }
      e.currentTarget.blur();
      setActiveButtons((prev) => ({ ...prev, sprint: true }));
      callbacksRef.current.onButtonChange('sprint', true);
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const gesture = sprintSwipeRef.current;
      if (!gesture || gesture.pointerId !== e.pointerId || gesture.swiped) return;
      if (!canSwipeSkill) return;

      const dir = classifySprintSwipe(
        e.clientX - gesture.startX,
        e.clientY - gesture.startY,
        rotatedRef.current
      );
      if (dir) {
        gesture.swiped = true;
        setActiveButtons((prev) => ({ ...prev, sprint: false }));
        callbacksRef.current.onButtonChange('sprint', false);
        callbacksRef.current.onSkillSwipe(dir);
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (buttonPointersRef.current.sprint !== e.pointerId && buttonPointersRef.current.sprint != null) {
        return;
      }
      const gesture = sprintSwipeRef.current;
      let wasSwiped = gesture?.swiped ?? false;
      if (gesture && !wasSwiped && canSwipeSkill) {
        const dir = classifySprintSwipe(
          e.clientX - gesture.startX,
          e.clientY - gesture.startY,
          rotatedRef.current
        );
        if (dir) {
          wasSwiped = true;
          callbacksRef.current.onButtonChange('sprint', false);
          callbacksRef.current.onSkillSwipe(dir);
        }
      }
      buttonPointersRef.current.sprint = null;
      sprintSwipeRef.current = null;
      setActiveButtons((prev) => ({ ...prev, sprint: false }));
      if (!wasSwiped) {
        callbacksRef.current.onButtonChange('sprint', false);
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (buttonPointersRef.current.sprint !== e.pointerId && buttonPointersRef.current.sprint != null) {
        return;
      }
      buttonPointersRef.current.sprint = null;
      sprintSwipeRef.current = null;
      setActiveButtons((prev) => ({ ...prev, sprint: false }));
      callbacksRef.current.onButtonChange('sprint', false);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (buttonPointersRef.current.sprint !== e.pointerId) return;
      buttonPointersRef.current.sprint = null;
      sprintSwipeRef.current = null;
      setActiveButtons((prev) => ({ ...prev, sprint: false }));
      callbacksRef.current.onButtonChange('sprint', false);
    },
  });

  // Defensive Tackle button:
  // - Tap -> Standing Tackle
  // - Swipe Up -> Slide Tackle
  const bindTackleWithSwipeUp = () => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      buttonPointersRef.current.standing_tackle = e.pointerId;
      tackleSwipeRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        triggeredSlide: false,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events may not support capture
      }
      e.currentTarget.blur();
      setTackleSwipingUp(false);
      setActiveButtons((prev) => ({ ...prev, standing_tackle: true, slide_tackle: false }));
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const gesture = tackleSwipeRef.current;
      if (!gesture || gesture.pointerId !== e.pointerId || gesture.triggeredSlide) return;
      const action = classifyTackleTouchGesture(
        e.clientX - gesture.startX,
        e.clientY - gesture.startY,
        rotatedRef.current
      );
      if (action === 'slide') {
        gesture.triggeredSlide = true;
        setTackleSwipingUp(true);
        setActiveButtons((prev) => ({ ...prev, standing_tackle: false, slide_tackle: true }));
        callbacksRef.current.onButtonChange('slide_tackle', true);
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (
        buttonPointersRef.current.standing_tackle !== e.pointerId &&
        buttonPointersRef.current.standing_tackle != null
      ) {
        return;
      }
      const gesture = tackleSwipeRef.current;
      if (gesture && !gesture.triggeredSlide) {
        const finalAction = classifyTackleTouchGesture(
          e.clientX - gesture.startX,
          e.clientY - gesture.startY,
          rotatedRef.current
        );
        if (finalAction === 'slide') {
          callbacksRef.current.onButtonChange('slide_tackle', true);
          callbacksRef.current.onButtonChange('slide_tackle', false);
        } else {
          callbacksRef.current.onButtonChange('standing_tackle', true);
          callbacksRef.current.onButtonChange('standing_tackle', false);
        }
      } else if (gesture?.triggeredSlide) {
        callbacksRef.current.onButtonChange('slide_tackle', false);
      }
      buttonPointersRef.current.standing_tackle = null;
      tackleSwipeRef.current = null;
      setTackleSwipingUp(false);
      setActiveButtons((prev) => ({ ...prev, standing_tackle: false, slide_tackle: false }));
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (
        buttonPointersRef.current.standing_tackle !== e.pointerId &&
        buttonPointersRef.current.standing_tackle != null
      ) {
        return;
      }
      buttonPointersRef.current.standing_tackle = null;
      tackleSwipeRef.current = null;
      setTackleSwipingUp(false);
      setActiveButtons((prev) => ({ ...prev, standing_tackle: false, slide_tackle: false }));
      callbacksRef.current.onButtonChange('standing_tackle', false);
      callbacksRef.current.onButtonChange('slide_tackle', false);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (buttonPointersRef.current.standing_tackle !== e.pointerId) return;
      buttonPointersRef.current.standing_tackle = null;
      tackleSwipeRef.current = null;
      setTackleSwipingUp(false);
      setActiveButtons((prev) => ({ ...prev, standing_tackle: false, slide_tackle: false }));
      callbacksRef.current.onButtonChange('standing_tackle', false);
      callbacksRef.current.onButtonChange('slide_tackle', false);
    },
  });

  const renderChargeArc = (action: ChargeAction, color: string) => {
    if (defending || gkDefend || hud.chargeAction !== action || chargePct <= 0.02) return null;
    const r = 45;
    const circ = 2 * Math.PI * r;
    const dashOffset = circ * (1 - chargePct);
    const strokeColor =
      (action === 'shoot' || action === 'gk_clear' || action === 'sp_shoot' || action === 'sp_long') &&
      chargePct > 0.85
        ? '#f97316'
        : color;
    return (
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)] -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
        />
      </svg>
    );
  };

  // Shared slot size helpers (preserves exact visual style & proportions)
  const topRightSize = compact
    ? 'h-[56px] w-[56px] text-xs'
    : 'h-[62px] w-[62px] sm:h-[82px] sm:w-[82px] text-[13px] sm:text-lg';
  const upperLeftPos = compact
    ? 'left-[14px] top-[14px] h-[52px] w-[52px] text-[11px]'
    : 'left-[16px] top-[16px] sm:left-[22px] sm:top-[22px] h-[58px] w-[58px] sm:h-[76px] sm:w-[76px] text-[13px] sm:text-base';
  const lowerLeftSize = compact
    ? 'h-[54px] w-[54px] text-sm'
    : 'h-[60px] w-[60px] sm:h-[78px] sm:w-[78px] text-base sm:text-xl';
  const bottomRightLargeSize = compact
    ? 'h-[64px] w-[64px] text-base'
    : 'h-[72px] w-[72px] sm:h-[94px] sm:w-[94px] text-lg sm:text-2xl';
  const sideContextPos = compact
    ? 'left-[-48px] top-[28px] h-[48px] w-[48px] text-xs'
    : 'left-[-52px] top-[34px] sm:left-[-66px] sm:top-[48px] h-[54px] w-[54px] sm:h-[70px] sm:w-[70px] text-sm sm:text-lg';

  return (
    <div className="pointer-events-none absolute inset-0 z-20 touch-none select-none">
      {/* BOTTOM-LEFT VIRTUAL JOYSTICK */}
      <div
        className={`pointer-events-auto absolute touch-none select-none ${
          compact ? 'left-4 bottom-11' : 'left-3 bottom-12 sm:left-8 sm:bottom-16'
        }`}
        style={{
          transform: `scale(${layout.joystickScale})`,
          transformOrigin: 'bottom left',
          marginLeft: `${layout.sideOffsetPx}px`,
          marginBottom: `${layout.bottomOffsetPx}px`,
        }}
        data-testid="virtual-joystick"
        onContextMenu={preventContextMenu}
      >
        <div
          ref={joyBaseRef}
          role="application"
          aria-label="Virtual movement joystick"
          onPointerDown={handleJoyDown}
          onLostPointerCapture={handleJoyLostCapture}
          onContextMenu={preventContextMenu}
          className={`relative flex items-center justify-center rounded-full border-2 border-white/35 bg-white/12 shadow-[inset_0_0_20px_rgba(255,255,255,0.08)] touch-none select-none cursor-pointer ${
            compact ? 'h-[96px] w-[96px]' : 'h-[106px] w-[106px] sm:h-[138px] sm:w-[138px]'
          }`}
        >
          <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 border-x-[5px] border-b-[8px] border-x-transparent border-b-white/38" />
          <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 border-x-[5px] border-t-[8px] border-x-transparent border-t-white/38" />
          <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 border-y-[5px] border-r-[8px] border-y-transparent border-r-white/38" />
          <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 border-y-[5px] border-l-[8px] border-y-transparent border-l-white/38" />

          <div
            data-testid="joystick-knob"
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
            className={`pointer-events-none rounded-full border-2 border-white/55 bg-white/32 shadow-[0_4px_14px_rgba(0,0,0,0.35)] ${
              compact ? 'h-[40px] w-[40px]' : 'h-[44px] w-[44px] sm:h-[58px] sm:w-[58px]'
            }`}
          />
        </div>
      </div>

      {/* BOTTOM-RIGHT ACTION BUTTON CLUSTER (Attacking, Defending, GK Possession, GK Defend, Set Pieces, Shootout) */}
      <div
        className={`pointer-events-auto absolute touch-none select-none ${
          compact
            ? 'right-4 bottom-11 h-[146px] w-[166px]'
            : 'right-2.5 bottom-12 sm:right-7 sm:bottom-16 h-[164px] w-[184px] sm:h-[214px] sm:w-[238px]'
        }`}
        style={{
          transform: `scale(${layout.buttonScale})`,
          transformOrigin: 'bottom right',
          marginRight: `${layout.sideOffsetPx}px`,
          marginBottom: `${layout.bottomOffsetPx}px`,
        }}
        data-testid="action-buttons"
        data-control-mode={isPenaltyShootout ? 'penalty_shootout' : hud.controlMode}
        data-active-skill={hud.activeSkill ?? ''}
        onContextMenu={preventContextMenu}
      >
        {/* ================================================================ */}
        {/* 0. PLAYABLE PENALTY SHOOTOUT CONTROLS                            */}
        {/* ================================================================ */}
        {isPenaltyShootout && hud.penaltyShootout && (
          hud.penaltyShootout.isUserKicking ? (
            <button
              key="btn-shootout-kick"
              type="button"
              tabIndex={-1}
              data-testid="btn-shootout-kick"
              aria-label="Shoot Penalty"
              {...bindAction('shoot')}
              className={`absolute right-[2px] bottom-0 flex items-center justify-center rounded-full border-[4px] border-[#eab308] bg-[#141920]/82 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_20px_rgba(0,0,0,0.55)] transition-transform touch-none select-none cursor-pointer ${bottomRightLargeSize} ${
                activeButtons.shoot ? 'scale-92 bg-[#eab308]/35' : ''
              }`}
            >
              {hud.penaltyShootout.power > 0.02 && (() => {
                const r = 45;
                const circ = 2 * Math.PI * r;
                const p = Math.min(1, hud.penaltyShootout.power);
                return (
                  <svg
                    viewBox="0 0 100 100"
                    className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)] -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r={r}
                      fill="none"
                      stroke={p > 0.85 ? '#f97316' : '#fde047'}
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={circ}
                      strokeDashoffset={circ * (1 - p)}
                    />
                  </svg>
                );
              })()}
              <span>
                Shoot
                <span className="block text-[9px] font-sans font-bold tracking-wider text-amber-200/85 uppercase">
                  Hold
                </span>
              </span>
            </button>
          ) : (
            <>
              <button
                key="btn-shootout-dive-left"
                type="button"
                tabIndex={-1}
                data-testid="btn-shootout-dive-left"
                aria-label="Dive Left"
                {...bindAction('shootout_dive_left')}
                className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#38bdf8] bg-[#141920]/82 text-white font-display font-bold leading-[1.05] text-center shadow-[0_6px_18px_rgba(0,0,0,0.48)] transition-transform touch-none select-none cursor-pointer ${upperLeftPos} ${
                  activeButtons.shootout_dive_left || hud.penaltyShootout.userDiveChoice === 'left'
                    ? 'scale-94 bg-sky-400/40 ring-2 ring-sky-300'
                    : ''
                }`}
              >
                <span>
                  Dive
                  <br />
                  Left
                </span>
              </button>
              <button
                key="btn-shootout-dive-center"
                type="button"
                tabIndex={-1}
                data-testid="btn-shootout-dive-center"
                aria-label="Stay Center"
                {...bindAction('shootout_dive_center')}
                className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] border-[#34d399] bg-[#141920]/82 text-white font-display font-bold leading-[1.05] text-center shadow-[0_6px_18px_rgba(0,0,0,0.48)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${
                  activeButtons.shootout_dive_center || hud.penaltyShootout.userDiveChoice === 'center'
                    ? 'scale-94 bg-emerald-400/40 ring-2 ring-emerald-300'
                    : ''
                }`}
              >
                Stay
              </button>
              <button
                key="btn-shootout-dive-right"
                type="button"
                tabIndex={-1}
                data-testid="btn-shootout-dive-right"
                aria-label="Dive Right"
                {...bindAction('shootout_dive_right')}
                className={`absolute right-0 top-0 flex items-center justify-center rounded-full border-[3.5px] border-[#38bdf8] bg-[#141920]/82 text-white font-display font-bold leading-[1.05] text-center shadow-[0_6px_18px_rgba(0,0,0,0.48)] transition-transform touch-none select-none cursor-pointer ${topRightSize} ${
                  activeButtons.shootout_dive_right || hud.penaltyShootout.userDiveChoice === 'right'
                    ? 'scale-94 bg-sky-400/40 ring-2 ring-sky-300'
                    : ''
                }`}
              >
                <span>
                  Dive
                  <br />
                  Right
                </span>
              </button>
            </>
          )
        )}

        {/* ================================================================ */}
        {/* 1. USER SET-PIECE RESTART CONTROLS                               */}
        {/* ================================================================ */}
        {!isPenaltyShootout && isUserSetPiece && spType === 'THROW_IN' && (
          <button
            key="btn-sp-throw"
            type="button"
            tabIndex={-1}
            aria-label="Throw"
            {...bindAction('pass')}
            className={`absolute right-[2px] bottom-0 flex items-center justify-center rounded-full border-[4px] border-[#22c55e] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition-transform touch-none select-none cursor-pointer ${bottomRightLargeSize} ${spPrepStyle} ${
              activeButtons.pass ? 'scale-92 bg-[#22c55e]/35' : ''
            }`}
          >
            {renderChargeArc('sp_short', '#4ade80')}
            Throw
          </button>
        )}

        {!isPenaltyShootout && isUserSetPiece && spType === 'GOAL_KICK' && (
          <>
            <button
              key="btn-sp-gk-lob"
              type="button"
              tabIndex={-1}
              aria-label="Lob"
              {...bindAction('cross')}
              className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#14b8a6] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${upperLeftPos} ${spPrepStyle} ${
                activeButtons.cross ? 'scale-92 bg-[#14b8a6]/35' : ''
              }`}
            >
              {renderChargeArc('sp_high', '#2dd4bf')}
              Lob
            </button>
            <button
              key="btn-sp-gk-short"
              type="button"
              tabIndex={-1}
              aria-label="Short Pass"
              {...bindAction('pass')}
              className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] border-[#0ea5e9] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${spPrepStyle} ${
                activeButtons.pass ? 'scale-92 bg-[#0ea5e9]/35' : ''
              }`}
            >
              {renderChargeArc('sp_short', '#38bdf8')}
              <span>
                Short
                <br />
                Pass
              </span>
            </button>
            <button
              key="btn-sp-gk-clear"
              type="button"
              tabIndex={-1}
              aria-label="Clear"
              {...bindAction('shoot')}
              className={`absolute right-[2px] bottom-0 flex items-center justify-center rounded-full border-[4px] border-[#eab308] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition-transform touch-none select-none cursor-pointer ${bottomRightLargeSize} ${spPrepStyle} ${
                activeButtons.shoot ? 'scale-92 bg-[#eab308]/35' : ''
              }`}
            >
              {renderChargeArc('sp_long', '#fde047')}
              Clear
            </button>
          </>
        )}

        {!isPenaltyShootout && isUserSetPiece && spType === 'CORNER_KICK' && (
          <>
            <button
              key="btn-sp-corner-low"
              type="button"
              tabIndex={-1}
              aria-label="Driven Cross"
              {...bindAction('shoot')}
              className={`absolute right-0 top-0 flex items-center justify-center rounded-full border-[3.5px] border-[#eab308] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${topRightSize} ${spPrepStyle} ${
                activeButtons.shoot ? 'scale-92 bg-[#eab308]/35' : ''
              }`}
            >
              {renderChargeArc('sp_low', '#fde047')}
              <span>
                Driven
                <br />
                Cross
              </span>
            </button>
            <button
              key="btn-sp-corner-high"
              type="button"
              tabIndex={-1}
              aria-label="High Cross"
              {...bindAction('cross')}
              className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#14b8a6] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${upperLeftPos} ${spPrepStyle} ${
                activeButtons.cross ? 'scale-92 bg-[#14b8a6]/35' : ''
              }`}
            >
              {renderChargeArc('sp_high', '#2dd4bf')}
              <span>
                High
                <br />
                Cross
              </span>
            </button>
            <button
              key="btn-sp-corner-short"
              type="button"
              tabIndex={-1}
              aria-label="Short Corner"
              {...bindAction('pass')}
              className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] border-[#0ea5e9] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${spPrepStyle} ${
                activeButtons.pass ? 'scale-92 bg-[#0ea5e9]/35' : ''
              }`}
            >
              {renderChargeArc('sp_short', '#38bdf8')}
              <span>
                Short
                <br />
                Corner
              </span>
            </button>
          </>
        )}

        {!isPenaltyShootout && isUserSetPiece && spType === 'FREE_KICK' && (
          <>
            {hud.setPiece?.canDirectShoot && (
              <button
                key="btn-sp-fk-shoot"
                type="button"
                tabIndex={-1}
                aria-label="Direct Shot"
                {...bindAction('shoot')}
                className={`absolute right-0 top-0 flex items-center justify-center rounded-full border-[3.5px] border-[#eab308] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${topRightSize} ${spPrepStyle} ${
                  activeButtons.shoot ? 'scale-92 bg-[#eab308]/35' : ''
                }`}
              >
                {renderChargeArc('sp_shoot', '#fde047')}
                <span>
                  Direct
                  <br />
                  Shot
                </span>
              </button>
            )}
            <button
              key="btn-sp-fk-cross"
              type="button"
              tabIndex={-1}
              aria-label="Cross"
              {...bindAction('cross')}
              className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#14b8a6] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${sideContextPos} ${spPrepStyle} ${
                activeButtons.cross ? 'scale-92 bg-[#14b8a6]/35' : ''
              }`}
            >
              {renderChargeArc('sp_high', '#2dd4bf')}
              Cross
            </button>
            <button
              key="btn-sp-fk-long"
              type="button"
              tabIndex={-1}
              aria-label="Long Pass"
              {...bindAction('through')}
              className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#cbd5e1] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${upperLeftPos} ${spPrepStyle} ${
                activeButtons.through ? 'scale-92 bg-white/30' : ''
              }`}
            >
              {renderChargeArc('sp_long', '#e2e8f0')}
              <span>
                Long
                <br />
                Pass
              </span>
            </button>
            <button
              key="btn-sp-fk-pass"
              type="button"
              tabIndex={-1}
              aria-label="Short Pass"
              {...bindAction('pass')}
              className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] border-[#0ea5e9] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${spPrepStyle} ${
                activeButtons.pass ? 'scale-92 bg-[#0ea5e9]/35' : ''
              }`}
            >
              {renderChargeArc('sp_short', '#38bdf8')}
              <span>
                Short
                <br />
                Pass
              </span>
            </button>
          </>
        )}

        {!isPenaltyShootout && isUserSetPiece && spType === 'PENALTY_KICK' && (
          <>
            <button
              key="btn-sp-pen-placed"
              type="button"
              tabIndex={-1}
              aria-label="Placed Shot"
              {...bindAction('pass')}
              className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] border-[#0ea5e9] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${spPrepStyle} ${
                activeButtons.pass ? 'scale-92 bg-[#0ea5e9]/35' : ''
              }`}
            >
              {renderChargeArc('sp_placed', '#38bdf8')}
              <span>
                Placed
                <br />
                Shot
              </span>
            </button>
            <button
              key="btn-sp-pen-shoot"
              type="button"
              tabIndex={-1}
              aria-label="Normal Shot"
              {...bindAction('shoot')}
              className={`absolute right-[2px] bottom-0 flex items-center justify-center rounded-full border-[4px] border-[#eab308] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition-transform touch-none select-none cursor-pointer ${bottomRightLargeSize} ${spPrepStyle} ${
                activeButtons.shoot ? 'scale-92 bg-[#eab308]/35' : ''
              }`}
            >
              {renderChargeArc('sp_shoot', '#fde047')}
              <span>
                Normal
                <br />
                Shot
              </span>
            </button>
          </>
        )}

        {/* ================================================================ */}
        {/* 2. GOALKEEPER DEFENSIVE CONTROLS (without possession)            */}
        {/* ================================================================ */}
        {!isPenaltyShootout && !isUserSetPiece && gkDefend && (
          <>
            {!isPlayerCareer && (
              <button
                key="btn-gk-switch"
                type="button"
                tabIndex={-1}
                aria-label="Switch Player"
                {...bindAction('switch')}
                className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#94a3b8] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${sideContextPos} ${
                  activeButtons.switch ? 'scale-92 bg-slate-400/35' : ''
                }`}
              >
                Switch
              </button>
            )}
            <button
              key="btn-gk-dive-right"
              type="button"
              tabIndex={-1}
              aria-label="Dive Right"
              {...bindAction('gk_dive_right')}
              className={`absolute right-0 top-0 flex items-center justify-center rounded-full border-[3.5px] border-[#38bdf8] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${topRightSize} ${
                activeButtons.gk_dive_right ? 'scale-92 bg-sky-400/35' : ''
              }`}
            >
              <span>
                Dive
                <br />
                Right
              </span>
            </button>
            <button
              key="btn-gk-dive-left"
              type="button"
              tabIndex={-1}
              aria-label="Dive Left"
              {...bindAction('gk_dive_left')}
              className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#38bdf8] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${upperLeftPos} ${
                activeButtons.gk_dive_left ? 'scale-92 bg-sky-400/35' : ''
              }`}
            >
              <span>
                Dive
                <br />
                Left
              </span>
            </button>
            <button
              key="btn-gk-position"
              type="button"
              tabIndex={-1}
              aria-label="Position"
              {...bindAction('gk_position')}
              className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] border-[#34d399] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${
                activeButtons.gk_position || hud.gkPositioning ? 'scale-92 bg-emerald-400/35' : ''
              }`}
            >
              Position
            </button>
            <button
              key="btn-gk-rush"
              type="button"
              tabIndex={-1}
              aria-label="Rush Out"
              {...bindAction('gk_rush')}
              className={`absolute right-[2px] bottom-0 flex items-center justify-center rounded-full border-[4px] border-[#f97316] bg-[#141920]/78 text-white font-display font-bold leading-[1.06] text-center shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition-transform touch-none select-none cursor-pointer ${bottomRightLargeSize} ${
                activeButtons.gk_rush || hud.gkRushing ? 'scale-92 bg-orange-500/35' : ''
              }`}
            >
              <span>
                Rush
                <br />
                Out
              </span>
            </button>
          </>
        )}

        {/* ================================================================ */}
        {/* 3. GOALKEEPER POSSESSION CONTROLS (Pass / Lob / Clear / Throw)   */}
        {/* ================================================================ */}
        {!isPenaltyShootout && !isUserSetPiece && goalkeeper && (
          <>
            <button
              key="btn-gk-lob"
              type="button"
              tabIndex={-1}
              aria-label="Lob"
              {...bindAction('gk_lob')}
              className={`absolute right-0 top-0 flex items-center justify-center rounded-full border-[3.5px] border-[#14b8a6] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${topRightSize} ${
                activeButtons.gk_lob ? 'scale-92 bg-teal-400/35' : ''
              }`}
            >
              {renderChargeArc('gk_lob', '#2dd4bf')}
              Lob
            </button>
            <button
              key="btn-gk-throw"
              type="button"
              tabIndex={-1}
              aria-label="Throw"
              {...bindAction('gk_throw')}
              className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#cbd5e1]/85 bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${upperLeftPos} ${
                activeButtons.gk_throw ? 'scale-92 bg-white/25' : ''
              }`}
            >
              {renderChargeArc('gk_throw', '#bae6fd')}
              Throw
            </button>
            <button
              key="btn-gk-pass"
              type="button"
              tabIndex={-1}
              aria-label="Pass"
              {...bindAction('gk_pass')}
              className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] border-[#0ea5e9] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${
                activeButtons.gk_pass ? 'scale-92 bg-[#0ea5e9]/35' : ''
              }`}
            >
              {renderChargeArc('gk_pass', '#38bdf8')}
              Pass
            </button>
            <button
              key="btn-gk-clear"
              type="button"
              tabIndex={-1}
              aria-label="Clear"
              {...bindAction('gk_clear')}
              className={`absolute right-[2px] bottom-0 flex items-center justify-center rounded-full border-[4px] border-[#eab308] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition-transform touch-none select-none cursor-pointer ${bottomRightLargeSize} ${
                activeButtons.gk_clear ? 'scale-92 bg-[#eab308]/35' : ''
              }`}
            >
              {renderChargeArc('gk_clear', '#fde047')}
              Clear
            </button>
          </>
        )}

        {/* ================================================================ */}
        {/* 4. ADVANCED DEFENDING CONTROLS:                                  */}
        {/*    - Tackle (Tap = Standing Tackle, Swipe Up = Slide Tackle)     */}
        {/*    - Team Press (AI Teammate Pressure)                           */}
        {/*    - Switch + Press                                              */}
        {/* ================================================================ */}
        {!isPenaltyShootout && !isUserSetPiece && defending && (
          <>
            <button
              key="btn-tackle"
              type="button"
              tabIndex={-1}
              data-testid="btn-tackle"
              aria-label="Tackle (Tap Standing, Swipe Up Slide)"
              {...bindTackleWithSwipeUp()}
              className={`absolute right-0 top-0 flex flex-col items-center justify-center rounded-full border-[3.5px] ${
                tackleSwipingUp || activeButtons.slide_tackle
                  ? 'border-[#fb923c] bg-[#ea580c]/45 scale-95'
                  : activeButtons.standing_tackle
                    ? 'border-[#ef4444] bg-[#ef4444]/40 scale-92'
                    : 'border-[#ef4444] bg-[#141920]/78'
              } text-white font-display font-bold leading-none text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${topRightSize}`}
            >
              <span>{tackleSwipingUp ? 'Slide!' : 'Tackle'}</span>
              <span className="mt-0.5 font-sans text-[8px] sm:text-[9px] font-extrabold tracking-wider text-red-200/85 uppercase">
                ↑ Slide
              </span>
            </button>
            <button
              key="btn-team-press"
              type="button"
              tabIndex={-1}
              data-testid="btn-team-press"
              aria-label="Teammate Press"
              {...bindAction('teammate_press')}
              className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#f59e0b] bg-[#141920]/78 text-white font-display font-bold leading-[1.05] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${upperLeftPos} ${
                activeButtons.teammate_press || hud.teammatePressing
                  ? 'scale-92 bg-[#f59e0b]/40 ring-2 ring-amber-300/70'
                  : ''
              }`}
            >
              <span>
                Team
                <br />
                Press
              </span>
            </button>
            {!isPlayerCareer && (
              <button
                key="btn-switch"
                type="button"
                tabIndex={-1}
                aria-label="Switch Player"
                {...bindAction('switch')}
                className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] border-[#94a3b8] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${
                  activeButtons.switch ? 'scale-92 bg-slate-400/35' : ''
                }`}
              >
                Switch
              </button>
            )}
            {/* PRESS occupies exact same bottom-right slot & green circular style previously used by SPRINT */}
            <button
              key="btn-press-main"
              type="button"
              tabIndex={-1}
              aria-label="Press"
              {...bindAction('press')}
              className={`absolute right-[2px] bottom-0 flex items-center justify-center rounded-full border-[4px] border-[#22c55e] bg-[#141920]/75 text-white font-display font-bold tracking-wide shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition-transform touch-none select-none cursor-pointer ${bottomRightLargeSize} ${
                activeButtons.press || hud.pressing ? 'scale-92 bg-[#22c55e]/35' : ''
              }`}
            >
              Press
            </button>
          </>
        )}

        {/* ================================================================ */}
        {/* 5. ATTACKING CONTROLS (existing Sprint with swipe skills intact) */}
        {/* ================================================================ */}
        {!isPenaltyShootout && !isUserSetPiece && !goalkeeper && !gkDefend && !defending && (
          <>
            {hud.canCross && (
              <button
                key="btn-cross"
                type="button"
                tabIndex={-1}
                aria-label="Cross"
                {...bindAction('cross')}
                className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#14b8a6] bg-[#141920]/78 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${sideContextPos} ${
                  activeButtons.cross ? 'scale-92 bg-[#14b8a6]/35' : ''
                }`}
              >
                {renderChargeArc('cross', '#2dd4bf')}
                Cross
              </button>
            )}
            <button
              key="btn-shoot"
              type="button"
              tabIndex={-1}
              aria-label="Shoot"
              {...bindAction('shoot')}
              className={`absolute right-0 top-0 flex items-center justify-center rounded-full border-[3.5px] border-[#eab308] bg-[#141920]/75 text-white font-display font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${
                compact ? 'h-[56px] w-[56px] text-sm' : 'h-[62px] w-[62px] sm:h-[82px] sm:w-[82px] text-base sm:text-xl'
              } ${activeButtons.shoot ? 'scale-92 bg-[#eab308]/35' : ''}`}
            >
              {renderChargeArc('shoot', '#fde047')}
              Shoot
            </button>
            <button
              key="btn-through"
              type="button"
              tabIndex={-1}
              aria-label={careerOffBall ? 'Call Run' : 'Through Ball'}
              {...bindAction('through')}
              className={`absolute flex items-center justify-center rounded-full border-[3.5px] border-[#cbd5e1]/80 bg-[#141920]/75 text-white font-display font-bold leading-[1.08] text-center shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${upperLeftPos} ${
                activeButtons.through || (careerOffBall && hud.playerCareer?.callingForPass)
                  ? 'scale-92 bg-white/25'
                  : ''
              }`}
            >
              {renderChargeArc('through', '#bae6fd')}
              {careerOffBall ? (
                <span>
                  Call
                  <br />
                  Run
                </span>
              ) : (
                <span>
                  Through
                  <br />
                  Ball
                </span>
              )}
            </button>
            <button
              key="btn-pass"
              type="button"
              tabIndex={-1}
              aria-label={careerOffBall ? 'Call Pass' : 'Pass'}
              {...bindAction('pass')}
              className={`absolute left-0 bottom-[6px] flex items-center justify-center rounded-full border-[3.5px] ${
                careerOffBall && hud.playerCareer?.callingForPass
                  ? 'border-amber-300 bg-amber-400/30'
                  : 'border-[#0ea5e9] bg-[#141920]/75'
              } text-white font-display font-bold leading-[1.05] text-center tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform touch-none select-none cursor-pointer ${lowerLeftSize} ${
                activeButtons.pass ? 'scale-92 bg-[#0ea5e9]/35' : ''
              }`}
            >
              {renderChargeArc('pass', '#38bdf8')}
              {careerOffBall ? (
                <span>
                  Call
                  <br />
                  Pass
                </span>
              ) : (
                'Pass'
              )}
            </button>
            {/* Visually unchanged Sprint button preserving directional swipe skills */}
            <button
              type="button"
              tabIndex={-1}
              aria-label="Sprint"
              {...bindSprintWithSwipe()}
              className={`absolute right-[2px] bottom-0 flex items-center justify-center rounded-full border-[4px] border-[#22c55e] bg-[#141920]/75 text-white font-display font-bold tracking-wide shadow-[0_6px_20px_rgba(0,0,0,0.5)] transition-transform touch-none select-none cursor-pointer ${bottomRightLargeSize} ${
                activeButtons.sprint ? 'scale-92 bg-[#22c55e]/35' : ''
              }`}
            >
              Sprint
            </button>
          </>
        )}
      </div>
    </div>
  );
};
