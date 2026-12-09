import React, { useId } from 'react';

export interface LearnovaMarkProps {
  variant?: 'dark' | 'light' | 'auto';
  className?: string;
}

/**
 * Pure geometric vector icon for Learnova (open book nested inside an infinity cognitive orbit).
 * Zero embedded wordmark text; adapts cleanly across light and dark surfaces.
 */
export const LearnovaMark: React.FC<LearnovaMarkProps> = ({
  variant = 'auto',
  className = 'w-8 h-8',
}) => {
  const uid = useId().replace(/:/g, '');
  const ribbonGradId = `learnova-ribbon-${uid}`;
  const accentGradId = `learnova-accent-${uid}`;

  const bookColorClass =
    variant === 'dark'
      ? 'text-white'
      : variant === 'light'
      ? 'text-slate-900'
      : 'text-slate-900 dark:text-white';

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${bookColorClass} ${className}`}
      role="img"
      aria-label="Learnova emblem"
    >
      <defs>
        <linearGradient id={ribbonGradId} x1="4" y1="40" x2="44" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#06B6D4" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <linearGradient id={accentGradId} x1="12" y1="12" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>

      {/* Upper-right and lower-left infinity cognitive orbit */}
      <path
        d="M23.5 14.5L28.8 9.2C32.4 5.6 38.3 5.9 41.3 9.9C44.1 13.7 43.2 19.3 39.2 22.1L24 32.2L15.4 38.1C11.5 40.7 6.3 39.3 4.5 35.1C2.9 31.3 4.5 26.9 8.1 24.9L11.2 23.2"
        stroke={`url(#${ribbonGradId})`}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Crisp Open Book Centerpiece */}
      <path
        d="M24 19.5C21.2 16.8 17 15.6 12.5 16.2V31.5C16.8 30.8 21 31.8 24 34.4C27 31.8 31.2 30.8 35.5 31.5V16.2C31 15.6 26.8 16.8 24 19.5Z"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 19.5V34.2"
        stroke={`url(#${ribbonGradId})`}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M15.8 20.6C17.8 20.4 19.7 20.9 21.2 21.8M15.8 25.2C17.8 25 19.7 25.5 21.2 26.4M32.2 20.6C30.2 20.4 28.3 20.9 26.8 21.8M32.2 25.2C30.2 25 28.3 25.5 26.8 26.4"
        stroke="currentColor"
        strokeOpacity="0.65"
        strokeWidth="1.7"
        strokeLinecap="round"
      />

      {/* Subtle Neural Arcs & Luminous Knowledge Nodes */}
      <path
        d="M28.6 12.4C31.7 10.6 35.7 11.4 37.8 14.3"
        stroke={`url(#${accentGradId})`}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="37.8" cy="14.3" r="2.5" fill="#34D399" />
      <circle cx="37.8" cy="14.3" r="1" fill="#FFFFFF" />

      <circle cx="9.6" cy="34.2" r="2.3" fill="#22D3EE" />
      <circle cx="9.6" cy="34.2" r="0.9" fill="#FFFFFF" />
    </svg>
  );
};

export interface LearnovaLogoProps {
  variant?: 'dark' | 'light' | 'auto';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { mark: string; text: string; gap: string }> = {
  sm: { mark: 'w-7 h-7', text: 'text-sm tracking-[0.18em]', gap: 'gap-2' },
  md: { mark: 'w-9 h-9', text: 'text-base sm:text-lg tracking-[0.22em]', gap: 'gap-2.5' },
  lg: { mark: 'w-11 h-11', text: 'text-xl sm:text-2xl tracking-[0.22em]', gap: 'gap-3' },
};

/**
 * Complete Learnova brand lockup combining the crisp SVG mark with a single,
 * high-contrast typographic wordmark.
 */
export const LearnovaLogo: React.FC<LearnovaLogoProps> = ({
  variant = 'auto',
  size = 'md',
  showWordmark = true,
  subtitle,
  className = '',
}) => {
  const dims = SIZE_CLASSES[size];

  const learColorClass =
    variant === 'dark'
      ? 'text-white'
      : variant === 'light'
      ? 'text-slate-900'
      : 'text-slate-900 dark:text-white';

  const novaGradientClass =
    variant === 'dark'
      ? 'bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 bg-clip-text text-transparent'
      : variant === 'light'
      ? 'bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 bg-clip-text text-transparent'
      : 'bg-gradient-to-r from-indigo-600 to-cyan-500 dark:from-cyan-300 dark:to-indigo-400 bg-clip-text text-transparent';

  return (
    <div className={`inline-flex items-center ${dims.gap} shrink-0 ${className}`}>
      <LearnovaMark
        variant={variant}
        className={`${dims.mark} shrink-0 drop-shadow-[0_0_10px_rgba(34,211,238,0.28)]`}
      />
      {showWordmark && (
        <div className="min-w-0 leading-none">
          <span className={`font-sans font-extrabold uppercase ${dims.text} inline-flex items-center`}>
            <span className={learColorClass}>Lear</span>
            <span className={novaGradientClass}>nova</span>
          </span>
          {subtitle && (
            <span className="block mt-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
