import React from 'react';
import type { TeamId, TeamVisualMeta } from '../game/types';

export type CrestVisual = Pick<
  TeamVisualMeta,
  'clubId' | 'crestShape' | 'crestPrimary' | 'crestSecondary' | 'crestAccent' | 'crestPattern' | 'crestMonogram'
>;

interface TeamCrestProps {
  team: TeamId;
  visual?: CrestVisual;
  size?: number;
  className?: string;
}

export const TeamCrest: React.FC<TeamCrestProps> = ({
  team,
  visual,
  size = 36,
  className = '',
}) => {
  const clipId = React.useId().replace(/:/g, '');

  // Preserve signature Azure United & Crimson FC emblems verbatim when selected or default
  if ((!visual && team === 'blue') || visual?.clubId === 'azure-united') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <circle cx="24" cy="24" r="22" fill="#0c2d48" stroke="#e2f1fc" strokeWidth="2.5" />
        <circle cx="24" cy="24" r="18" fill="#4aaee8" stroke="#0c2d48" strokeWidth="1.5" />
        <path
          d="M14 17H34V26C34 32.5 29.5 36.5 24 38.5C18.5 36.5 14 32.5 14 26V17Z"
          fill="#f8fafc"
          stroke="#0c2d48"
          strokeWidth="1.8"
        />
        <path d="M14 23L34 23" stroke="#38bdf8" strokeWidth="3.5" />
        <path
          d="M24 12L25.6 15.2L29 15.7L26.5 18L27.1 21.4L24 19.7L20.9 21.4L21.5 18L19 15.7L22.4 15.2L24 12Z"
          fill="#facc15"
          stroke="#0c2d48"
          strokeWidth="1"
        />
        <circle cx="24" cy="30" r="4.2" fill="#0c2d48" />
        <circle cx="24" cy="30" r="2" fill="#38bdf8" />
      </svg>
    );
  }

  if ((!visual && team === 'red') || visual?.clubId === 'crimson-fc') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className={className}
      >
        <path
          d="M8 10L24 5L40 10V25C40 34.5 32.5 40.5 24 44C15.5 40.5 8 34.5 8 25V10Z"
          fill="#991b1b"
          stroke="#fef2f2"
          strokeWidth="2.4"
        />
        <path
          d="M12 13L24 9.2L36 13V24.5C36 31.8 30.4 36.6 24 39.4C17.6 36.6 12 31.8 12 24.5V13Z"
          fill="#dc2626"
        />
        <path d="M15 16L24 13L33 16" stroke="#facc15" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M24 17.5L28.5 24L24 33.5L19.5 24L24 17.5Z"
          fill="#fef2f2"
          stroke="#7f1d1d"
          strokeWidth="1.5"
        />
        <circle cx="24" cy="24" r="2.8" fill="#facc15" />
      </svg>
    );
  }

  const primary = visual?.crestPrimary ?? '#1e293b';
  const secondary = visual?.crestSecondary ?? '#38bdf8';
  const accent = visual?.crestAccent ?? '#facc15';
  const shape = visual?.crestShape ?? 'shield';
  const pattern = visual?.crestPattern;
  const monogram = visual?.crestMonogram;

  // Real European club badge with pattern + monogram rendering
  if (pattern || monogram) {
    const outerPath =
      shape === 'diamond'
        ? 'M24 3.5L43.5 24L24 44.5L4.5 24L24 3.5Z'
        : shape === 'crest'
          ? 'M8.5 8.5H39.5V25C39.5 34.2 32.6 40.8 24 44C15.4 40.8 8.5 34.2 8.5 25V8.5Z'
          : 'M8 9.5L24 4.5L40 9.5V25C40 34.5 32.5 40.8 24 44.2C15.5 40.8 8 34.5 8 25V9.5Z';

    const innerPath =
      shape === 'diamond'
        ? 'M24 7.5L39.5 24L24 40.5L8.5 24L24 7.5Z'
        : shape === 'crest'
          ? 'M12 12H36V24.5C36 31.6 30.6 36.8 24 39.5C17.4 36.8 12 31.6 12 24.5V12Z'
          : 'M11.5 12.2L24 8.2L36.5 12.2V24.5C36.5 31.9 30.6 37 24 39.8C17.4 37 11.5 31.9 11.5 24.5V12.2Z';

    const renderPattern = () => {
      switch (pattern) {
        case 'stripes':
          return (
            <>
              <rect x="6" y="6" width="36" height="36" fill={primary} />
              <rect x="13" y="6" width="5.5" height="36" fill={secondary} />
              <rect x="21.25" y="6" width="5.5" height="36" fill={secondary} />
              <rect x="29.5" y="6" width="5.5" height="36" fill={secondary} />
            </>
          );
        case 'hoops':
          return (
            <>
              <rect x="6" y="6" width="36" height="36" fill={primary} />
              <rect x="6" y="13" width="36" height="5.5" fill={secondary} />
              <rect x="6" y="23.5" width="36" height="5.5" fill={secondary} />
              <rect x="6" y="34" width="36" height="5.5" fill={secondary} />
            </>
          );
        case 'sash':
          return (
            <>
              <rect x="6" y="6" width="36" height="36" fill={primary} />
              <path d="M6 34L34 6H43L15 42H6V34Z" fill={secondary} />
            </>
          );
        case 'halves':
          return (
            <>
              <rect x="6" y="6" width="18" height="36" fill={primary} />
              <rect x="24" y="6" width="18" height="36" fill={secondary} />
            </>
          );
        case 'chevron':
          return (
            <>
              <rect x="6" y="6" width="36" height="36" fill={primary} />
              <path d="M6 17L24 29L42 17V24.5L24 36.5L6 24.5V17Z" fill={secondary} />
            </>
          );
        case 'diamond':
          return (
            <>
              <rect x="6" y="6" width="36" height="36" fill={primary} />
              <polygon points="24,8 34,18 24,28 14,18" fill={secondary} />
              <polygon points="14,18 24,28 14,38 4,28" fill={secondary} />
              <polygon points="34,18 44,28 34,38 24,28" fill={secondary} />
            </>
          );
        case 'solid':
        default:
          return (
            <>
              <rect x="6" y="6" width="36" height="36" fill={primary} />
              <rect x="6" y="6" width="36" height="10" fill={secondary} fillOpacity="0.28" />
            </>
          );
      }
    };

    const label = (monogram ?? '').slice(0, 3).toUpperCase();
    const fontSize = label.length <= 2 ? 12.5 : 10.2;

    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
        <defs>
          <clipPath id={`crest-clip-${clipId}`}>
            {shape === 'circle' ? <circle cx="24" cy="24" r="17.5" /> : <path d={innerPath} />}
          </clipPath>
        </defs>

        {shape === 'circle' ? (
          <circle cx="24" cy="24" r="21.5" fill={primary} stroke="#f8fafc" strokeWidth="2.2" />
        ) : (
          <path d={outerPath} fill={primary} stroke="#f8fafc" strokeWidth="2.2" />
        )}

        <g clipPath={`url(#crest-clip-${clipId})`}>{renderPattern()}</g>

        {shape === 'circle' ? (
          <circle cx="24" cy="24" r="17.5" stroke={accent} strokeWidth="1.6" />
        ) : (
          <path d={innerPath} stroke={accent} strokeWidth="1.5" />
        )}

        {label && (
          <>
            <rect
              x="10.5"
              y="18.2"
              width="27"
              height="13.2"
              rx="3"
              fill="#0b1320"
              fillOpacity="0.86"
              stroke={accent}
              strokeWidth="1.1"
            />
            <text
              x="24"
              y="27.8"
              textAnchor="middle"
              fill="#ffffff"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontSize={fontSize}
              letterSpacing="0.5"
            >
              {label}
            </text>
          </>
        )}
      </svg>
    );
  }

  if (shape === 'diamond') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
        <path
          d="M24 4L43 24L24 44L5 24L24 4Z"
          fill={primary}
          stroke="#f8fafc"
          strokeWidth="2.4"
        />
        <path d="M24 9.5L37.5 24L24 38.5L10.5 24L24 9.5Z" fill={secondary} />
        <circle cx="24" cy="24" r="7.5" fill={primary} stroke={accent} strokeWidth="2" />
        <path
          d="M24 18.5L25.6 22L29.2 22.4L26.5 24.8L27.2 28.4L24 26.6L20.8 28.4L21.5 24.8L18.8 22.4L22.4 22L24 18.5Z"
          fill={accent}
        />
      </svg>
    );
  }

  if (shape === 'circle') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
        <circle cx="24" cy="24" r="21.5" fill={primary} stroke="#f8fafc" strokeWidth="2.4" />
        <circle cx="24" cy="24" r="16.5" fill={secondary} stroke={accent} strokeWidth="1.6" />
        <path d="M12 24H36" stroke={primary} strokeWidth="6" />
        <path d="M12 24H36" stroke={accent} strokeWidth="2.2" />
        <circle cx="24" cy="24" r="6" fill="#f8fafc" stroke={primary} strokeWidth="2" />
        <circle cx="24" cy="24" r="2.6" fill={accent} />
      </svg>
    );
  }

  if (shape === 'crest') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
        <path
          d="M9 9H39V25C39 34 32.2 40.4 24 43.5C15.8 40.4 9 34 9 25V9Z"
          fill={primary}
          stroke="#f8fafc"
          strokeWidth="2.4"
        />
        <path
          d="M13 13H35V24.5C35 31.4 29.8 36.4 24 39C18.2 36.4 13 31.4 13 24.5V13Z"
          fill={secondary}
        />
        <path d="M13 20.5L35 28.5" stroke={accent} strokeWidth="4.2" />
        <path d="M24 14.5L26 19H22L24 14.5Z" fill="#f8fafc" />
        <circle cx="24" cy="24.5" r="4.5" fill={primary} stroke="#f8fafc" strokeWidth="1.6" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
      <path
        d="M8 10L24 5L40 10V25C40 34.5 32.5 40.5 24 44C15.5 40.5 8 34.5 8 25V10Z"
        fill={primary}
        stroke="#f8fafc"
        strokeWidth="2.4"
      />
      <path
        d="M12 13L24 9.2L36 13V24.5C36 31.8 30.4 36.6 24 39.4C17.6 36.6 12 31.8 12 24.5V13Z"
        fill={secondary}
      />
      <path d="M16 14V32M24 11V37M32 14V32" stroke={primary} strokeWidth="2.6" strokeOpacity="0.45" />
      <path
        d="M24 15L29 22L24 31L19 22L24 15Z"
        fill={accent}
        stroke={primary}
        strokeWidth="1.6"
      />
    </svg>
  );
};

export const TrophyIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M7 4H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4Z"
      fill="#facc15"
      stroke="#713f12"
      strokeWidth="1.6"
    />
    <path d="M7 6H4.5C4.5 9.2 5.8 11 7.5 11" stroke="#facc15" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M17 6H19.5C19.5 9.2 18.2 11 16.5 11" stroke="#facc15" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 15V19M8.5 20H15.5" stroke="#facc15" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const StrikerEmblem: React.FC = () => (
  <svg width="340" height="72" viewBox="0 0 340 72" fill="none" aria-label="Football Blitz 2027">
    <path
      d="M14 14L44 6L52 36L28 64L4 36L14 14Z"
      fill="#0f172a"
      stroke="#38bdf8"
      strokeWidth="2.5"
    />
    <circle cx="28" cy="34" r="13" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
    <polygon points="28,25 34,29.5 31.8,36.5 24.2,36.5 22,29.5" fill="#0f172a" />
    <path d="M28 21V25M39 30L34 29.5M35 42L31.8 36.5M21 42L24.2 36.5M17 30L22 29.5" stroke="#0f172a" strokeWidth="1.8" />
    <text
      x="64"
      y="40"
      fill="#ffffff"
      fontFamily="'Barlow Condensed', sans-serif"
      fontWeight="800"
      fontSize="33"
      letterSpacing="1.2"
    >
      FOOTBALL BLITZ 2027
    </text>
    <rect x="65" y="48" width="142" height="3.5" rx="1.75" fill="#38bdf8" />
    <rect x="211" y="48" width="56" height="3.5" rx="1.75" fill="#facc15" />
    <text
      x="65"
      y="64"
      fill="#cbd5e1"
      fontFamily="'Plus Jakarta Sans', sans-serif"
      fontWeight="700"
      fontSize="10.5"
      letterSpacing="2.2"
    >
      11V11 MOBILE FOOTBALL
    </text>
  </svg>
);
