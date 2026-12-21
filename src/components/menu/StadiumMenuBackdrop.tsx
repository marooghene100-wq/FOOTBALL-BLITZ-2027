import React, { useState } from 'react';
import stadiumHeroBg from '../../assets/images/menu_stadium_hero_bg_1797798064849.jpg';

interface StadiumMenuBackdropProps {
  /** Slightly dims stadium behind sub-screens such as Exhibition Match Setup */
  dimmed?: boolean;
}

/**
 * Editorial twilight European stadium backdrop used across Main Menu and setup flows.
 * Uses real documentary sports photography with measured contrast scrims and a
 * seamless CSS radial gradient fallback.
 */
export const StadiumMenuBackdrop: React.FC<StadiumMenuBackdropProps> = ({ dimmed = false }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none bg-[#0b1117]"
      aria-hidden="true"
    >
      {/* Fallback architectural twilight gradient if image fails to load */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 55% at 50% 28%, #1e2d3b 0%, #0e161f 58%, #070b0f 100%)',
        }}
      />

      {!imgFailed && (
        <img
          src={stadiumHeroBg}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover object-center transition-opacity duration-300 ${
            dimmed ? 'opacity-48 blur-[1px] scale-[1.03]' : 'opacity-90 scale-[1.01]'
          }`}
        />
      )}

      {/* Measured cinematic color grading & contrast scrim */}
      <div
        className="absolute inset-0"
        style={{
          background: dimmed
            ? 'linear-gradient(180deg, rgba(7, 11, 16, 0.82) 0%, rgba(10, 15, 22, 0.72) 50%, rgba(7, 11, 16, 0.90) 100%)'
            : 'linear-gradient(180deg, rgba(6, 10, 15, 0.76) 0%, rgba(9, 14, 20, 0.38) 42%, rgba(7, 11, 16, 0.68) 76%, rgba(6, 9, 13, 0.92) 100%)',
        }}
      />

      {/* Subtle horizontal edge vignette for crisp card framing */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 92% 76% at 50% 48%, rgba(0, 0, 0, 0) 42%, rgba(5, 8, 12, 0.62) 100%)',
        }}
      />
    </div>
  );
};
