import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { OFFICIAL_INTRO_VIDEO_PATH } from '../game/introVideo';

interface IntroVideoOverlayProps {
  onComplete: () => void;
}

type IntroPlaybackPhase = 'initializing' | 'playing' | 'needs_gesture' | 'exiting';

// Module-level active video guard: guarantees only a single intro instance can play at any time.
let activeIntroVideoEl: HTMLVideoElement | null = null;

function stopAndReleaseVideoElement(video: HTMLVideoElement | null): void {
  if (!video) return;
  try {
    video.pause();
    video.muted = true;
    video.volume = 0;
    video.currentTime = 0;
    video.removeAttribute('src');
    video.load();
  } catch {
    // Ignore cleanup errors on already-detached elements
  }
  if (activeIntroVideoEl === video) {
    activeIntroVideoEl = null;
  }
}

/**
 * Official Football Blitz 2027 opening cinematic player.
 * - Streams the uploaded MP4 directly via native hardware-accelerated <video preload="metadata">.
 * - Preserves original 16:9 aspect ratio, resolution, and soundtrack on a pure black background.
 * - Handles Android / browser unmuted autoplay limits with a clean "Tap to Start" overlay (never permanently mutes).
 * - Provides a subtle, professional top-right "SKIP INTRO" button that immediately stops audio & playback.
 * - Releases all decoder and audio resources cleanly on skip, natural end, error, or unmount.
 */
export const IntroVideoOverlay: React.FC<IntroVideoOverlayProps> = ({ onComplete }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef<boolean>(false);
  const fadeTimerRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<IntroPlaybackPhase>('initializing');

  const cleanupNow = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    stopAndReleaseVideoElement(videoRef.current);
  }, []);

  const finishIntro = useCallback(
    (immediate: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;

      if (immediate) {
        cleanupNow();
        onComplete();
        return;
      }

      // Natural end: halt audio immediately, fade smoothly into main menu, then release resources
      const video = videoRef.current;
      if (video) {
        try {
          video.pause();
          video.muted = true;
          video.volume = 0;
        } catch {
          // Ignore
        }
      }
      setPhase('exiting');
      fadeTimerRef.current = window.setTimeout(() => {
        cleanupNow();
        onComplete();
      }, 220);
    },
    [cleanupNow, onComplete]
  );

  // Start streaming & unmuted playback on mount with strict single-instance protection
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    finishedRef.current = false;

    // Ensure no duplicate intro instance can ever play simultaneously
    if (activeIntroVideoEl && activeIntroVideoEl !== video) {
      stopAndReleaseVideoElement(activeIntroVideoEl);
    }
    activeIntroVideoEl = video;

    let cancelled = false;

    const startWithSound = async () => {
      try {
        video.muted = false;
        video.volume = 1;
        video.currentTime = 0;
        await video.play();
        if (!cancelled && !finishedRef.current) {
          setPhase('playing');
        }
      } catch (err) {
        if (cancelled || finishedRef.current) return;
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'AbortError') {
          // Android / browser policy requires user gesture for playback with audio:
          // show clean "Tap to Start" overlay rather than permanently muting.
          try {
            video.pause();
            video.currentTime = 0;
          } catch {
            // Ignore
          }
          setPhase('needs_gesture');
        } else {
          // Missing file or unsupported playback error -> recover gracefully to main menu
          finishIntro(true);
        }
      }
    };

    void startWithSound();

    return () => {
      cancelled = true;
      cleanupNow();
    };
  }, [cleanupNow, finishIntro]);

  // Pause cleanly if Android app / browser tab is backgrounded and resume on return
  useEffect(() => {
    const onVisibilityChange = () => {
      const video = videoRef.current;
      if (!video || finishedRef.current) return;
      if (document.hidden) {
        try {
          video.pause();
        } catch {
          // Ignore
        }
      } else if (phase === 'playing') {
        void video.play().catch(() => {
          if (!finishedRef.current) setPhase('needs_gesture');
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [phase]);

  // Keyboard support (Escape skips immediately; Space/Enter activates Tap to Start)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finishedRef.current) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        finishIntro(true);
      } else if (phase === 'needs_gesture' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        const video = videoRef.current;
        if (video) {
          video.muted = false;
          video.volume = 1;
          video.currentTime = 0;
          void video
            .play()
            .then(() => {
              if (!finishedRef.current) setPhase('playing');
            })
            .catch(() => {
              finishIntro(true);
            });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finishIntro, phase]);

  const handleTapToStart = useCallback(() => {
    if (finishedRef.current) return;
    const video = videoRef.current;
    if (!video) {
      finishIntro(true);
      return;
    }
    video.muted = false;
    video.volume = 1;
    video.currentTime = 0;
    void video
      .play()
      .then(() => {
        if (!finishedRef.current) {
          setPhase('playing');
        }
      })
      .catch(() => {
        finishIntro(true);
      });
  }, [finishIntro]);

  const handleSkipClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      finishIntro(true);
    },
    [finishIntro]
  );

  return (
    <div
      data-testid="intro-video-overlay"
      data-phase={phase}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black select-none transition-opacity duration-200 ${
        phase === 'exiting' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        data-testid="intro-video-element"
        src={OFFICIAL_INTRO_VIDEO_PATH}
        playsInline
        preload="metadata"
        disablePictureInPicture
        controlsList="nodownload noplaybackrate noremoteplayback"
        onEnded={() => finishIntro(false)}
        onError={() => finishIntro(true)}
        className="h-full w-full bg-black object-contain"
      />

      {/* Top-right SKIP INTRO button — subtle, crisp, safe-area aware */}
      {phase !== 'exiting' && (
        <button
          type="button"
          data-testid="intro-skip-btn"
          onClick={handleSkipClick}
          style={{
            top: 'max(14px, env(safe-area-inset-top, 14px))',
            right: 'max(14px, env(safe-area-inset-right, 14px))',
          }}
          className="fixed z-20 inline-flex min-h-[40px] items-center justify-center rounded-lg border border-white/25 bg-black/55 px-3.5 py-2 font-display text-xs sm:text-sm font-bold tracking-[0.12em] text-white/90 backdrop-blur-sm transition-colors hover:border-white/55 hover:bg-black/75 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer whitespace-nowrap"
        >
          SKIP INTRO
        </button>
      )}

      {/* Clean Android / browser autoplay-with-sound fallback overlay */}
      {phase === 'needs_gesture' && (
        <button
          type="button"
          data-testid="intro-tap-to-start"
          onClick={handleTapToStart}
          className="fixed inset-0 z-10 flex flex-col items-center justify-center bg-black/60 px-6 text-center cursor-pointer focus-visible:outline-none"
        >
          <span className="inline-flex min-h-[52px] items-center gap-2.5 rounded-xl border border-white/30 bg-black/75 px-6 py-3 font-display text-lg sm:text-xl font-extrabold tracking-[0.12em] text-white shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-sm transition-transform active:scale-95">
            <Volume2 className="h-5 w-5 text-emerald-400 shrink-0" />
            <span>TAP TO START</span>
          </span>
        </button>
      )}
    </div>
  );
};
