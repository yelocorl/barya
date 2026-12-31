import type { PipitMascotProps, PipitMood } from '@/types/ledger';

const SIZE_MAP: Record<NonNullable<PipitMascotProps['size']>, { width: number; height: number }> = {
  sm: { width: 56, height: 48 },
  md: { width: 88, height: 76 },
  lg: { width: 128, height: 110 },
};

const MOOD_ARIA_LABEL: Record<PipitMood, string> = {
  calm: 'Pipit the Maya bird perched calmly on a bamboo alkansya coin bank.',
  celebrating: 'Pipit the Maya bird raising a wing toward a brass coin above a bamboo alkansya.',
  cautious: 'Pipit the Maya bird watching the bamboo alkansya coin slot with raised brows.',
  cheering: 'Pipit the Maya bird lifting both wings cheerfully on a bamboo alkansya.',
  cozy: 'Pipit the Maya bird resting with closed eyes on a bamboo alkansya.',
};

export function PipitMascot({
  mood,
  size = 'md',
  caption,
  showCoin,
  className = '',
}: PipitMascotProps) {
  const dimensions = SIZE_MAP[size];
  const renderCoin = showCoin ?? (mood === 'celebrating' || mood === 'calm' || mood === 'cautious');
  const birdOffsetY = mood === 'cozy' ? 4 : 0;

  return (
    <figure className={`inline-flex flex-col items-center gap-2 ${className}`.trim()}>
      <svg
        role="img"
        aria-label={MOOD_ARIA_LABEL[mood]}
        width={dimensions.width}
        height={dimensions.height}
        viewBox="0 0 160 138"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        {/* Warm ground shadow */}
        <ellipse cx="80" cy="129" rx="56" ry="6" fill="#292524" opacity="0.12" />

        {/* Subtle bamboo leaves tucked behind right rim */}
        <g aria-hidden="true">
          <path
            d="M126 94C135 84 146 80 153 81C150 89 141 96 128 98Z"
            fill={mood === 'cheering' ? '#0F766E' : '#4D7C5D'}
          />
          <path
            d="M125 97C134 95 144 96 150 101C142 106 133 105 124 100Z"
            fill={mood === 'cheering' ? '#14B8A6' : '#6B9678'}
          />
          {mood === 'cheering' && (
            <path
              d="M123 84C130 70 140 62 148 61C146 71 138 80 126 87Z"
              fill="#0F766E"
            />
          )}
        </g>

        {/* Traditional horizontal bamboo alkansya coin bank */}
        <g aria-hidden="true">
          {/* Main bamboo body */}
          <rect
            x="22"
            y="81"
            width="112"
            height="43"
            rx="16"
            fill="#DFC79C"
            stroke="#8A6938"
            strokeWidth="2"
          />
          {/* Sunlit upper ridge */}
          <rect x="33" y="85" width="90" height="7" rx="3.5" fill="#F1E4C6" />
          {/* Lower curved shading */}
          <path
            d="M25 111C28 119 36 123 44 123H118C126 123 132 118 133 111C128 115 122 117 115 117H42C34 117 28 115 25 111Z"
            fill="#C7A772"
          />
          {/* Bamboo node ridges */}
          <path d="M58 82V123" stroke="#9B7742" strokeWidth="2.2" />
          <path d="M61 83V122" stroke="#F3E8CE" strokeWidth="1.4" />
          <path d="M113 82V123" stroke="#9B7742" strokeWidth="2.2" />
          <path d="M116 83V122" stroke="#F3E8CE" strokeWidth="1.4" />
          {/* Left end cut rim */}
          <ellipse
            cx="28"
            cy="102.5"
            rx="7"
            ry="19"
            fill="#C7A772"
            stroke="#8A6938"
            strokeWidth="2"
          />
          <ellipse cx="28" cy="102.5" rx="3.4" ry="11" fill="#8A6938" />
          {/* Carved coin slot */}
          <rect x="37" y="88" width="26" height="6" rx="3" fill="#3B1D0A" />
          <rect x="39" y="89" width="22" height="1.5" rx="0.75" fill="#78350F" />
        </g>

        {/* Brass barya coin */}
        {renderCoin && (
          <g
            aria-hidden="true"
            transform={
              mood === 'celebrating'
                ? 'translate(50, 44)'
                : mood === 'cautious'
                  ? 'translate(50, 74)'
                  : 'translate(50, 56)'
            }
          >
            <circle cx="0" cy="0" r="11" fill="#F59E0B" stroke="#92400E" strokeWidth="2" />
            <circle cx="0" cy="0" r="7.5" fill="#FBBF24" stroke="#B45309" strokeWidth="1.2" />
            <path d="M0 -4L2.8 0L0 4L-2.8 0Z" fill="#92400E" />
          </g>
        )}

        {/* Pipit the Philippine Maya bird */}
        <g transform={`translate(0, ${birdOffsetY})`} aria-hidden="true">
          {/* Perched feet gripping bamboo */}
          <path
            d="M84 74V82M84 82L79 84M84 82L84 85M84 82L88 84"
            stroke="#78350F"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M99 74V82M99 82L95 84M99 82L99 85M99 82L104 84"
            stroke="#78350F"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Far wing raised when cheering */}
          {mood === 'cheering' && (
            <path
              d="M82 54C72 42 64 33 58 34C56 43 64 56 76 62Z"
              fill="#8A2C0E"
              stroke="#5C1D09"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          )}

          {/* Tail feathers angled by mood */}
          <g
            transform={
              mood === 'celebrating' || mood === 'cheering'
                ? 'rotate(16 72 67)'
                : mood === 'cozy'
                  ? 'rotate(-10 72 67)'
                  : 'rotate(2 72 67)'
            }
          >
            <path
              d="M73 63L47 59L51 67L72 71Z"
              fill="#7C2D12"
              stroke="#5C1D09"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M71 67L52 68L57 73L73 72Z"
              fill="#9A3412"
            />
          </g>

          {/* Plump chestnut Maya body */}
          <path
            d="M68 62C68 45 81 34 97 34C112 34 123 45 123 59C123 72 112 78 96 78C80 78 68 72 68 62Z"
            fill="#C2410C"
            stroke="#7C2D12"
            strokeWidth="2"
          />

          {/* Warm cream belly */}
          <path
            d="M77 65C82 72 91 76 102 75C110 74 116 69 118 63C111 67 103 68 95 68C87 68 82 67 77 65Z"
            fill="#FAF3E7"
          />

          {/* Signature dark Maya head hood */}
          <path
            d="M89 35C95 27 109 27 117 34C123 39 124 47 121 53C116 57 107 58 99 54C91 50 86 42 89 35Z"
            fill="#292524"
          />
          <path
            d="M95 33C101 29 110 30 115 34"
            stroke="#44403C"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Front wing per mood */}
          {mood === 'celebrating' ? (
            <path
              d="M95 57C84 48 72 41 64 43C65 52 75 63 90 66Z"
              fill="#9A3412"
              stroke="#5C1D09"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          ) : mood === 'cheering' ? (
            <path
              d="M99 56C108 42 118 33 127 33C128 43 118 57 104 64Z"
              fill="#9A3412"
              stroke="#5C1D09"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          ) : mood === 'cautious' ? (
            <path
              d="M96 55C84 53 74 58 72 67C80 71 92 69 101 63Z"
              fill="#9A3412"
              stroke="#5C1D09"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          ) : mood === 'cozy' ? (
            <path
              d="M78 58C86 55 98 56 105 63C98 70 84 71 75 66Z"
              fill="#9A3412"
              stroke="#5C1D09"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          ) : (
            <g>
              <path
                d="M77 56C86 52 99 53 105 61C97 68 83 68 74 63Z"
                fill="#9A3412"
                stroke="#5C1D09"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M84 59C89 58 94 59 98 61"
                stroke="#C2410C"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Golden-brass beak */}
          {mood === 'cheering' || mood === 'celebrating' ? (
            <g>
              <path
                d="M119 40L132 37L121 44Z"
                fill="#F59E0B"
                stroke="#92400E"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M120 44L130 47L118 47Z"
                fill="#D97706"
                stroke="#92400E"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path d="M121 43L126 44L120 45.5Z" fill="#7C2D12" />
            </g>
          ) : (
            <path
              d="M119 41L131 44.5L118 48Z"
              fill="#F59E0B"
              stroke="#92400E"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          )}

          {/* Expressive eyes */}
          {mood === 'calm' && (
            <g>
              <circle cx="111" cy="41.5" r="3.4" fill="#FAF7F2" />
              <circle cx="112" cy="41.5" r="1.9" fill="#1C1917" />
              <circle cx="112.7" cy="40.6" r="0.7" fill="#FAF7F2" />
            </g>
          )}

          {mood === 'celebrating' && (
            <g>
              <path
                d="M107.5 42.5C109 39.2 113.2 39.2 114.8 42.5"
                stroke="#FAF7F2"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="109" cy="47.5" r="2.2" fill="#C2410C" opacity="0.85" />
            </g>
          )}

          {mood === 'cheering' && (
            <g>
              <path
                d="M107.2 42.2C109 38.6 113.4 38.6 115.2 42.2"
                stroke="#FAF7F2"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx="109.2" cy="47.5" r="2.3" fill="#C2410C" opacity="0.85" />
              {/* Subtle chirp lines */}
              <path
                d="M135 35L141 32M137 42L144 41"
                stroke="#C2410C"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}

          {mood === 'cautious' && (
            <g>
              <circle cx="110.5" cy="42.2" r="3.6" fill="#FAF7F2" />
              <circle cx="109.4" cy="42.2" r="2" fill="#1C1917" />
              <circle cx="109" cy="41.2" r="0.7" fill="#FAF7F2" />
              <path
                d="M106 37.2L114.5 35.8"
                stroke="#E7E5E4"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}

          {mood === 'cozy' && (
            <g>
              <path
                d="M107.5 42C109.4 44.6 113 44.6 114.8 42"
                stroke="#E7E5E4"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="109" cy="46.8" r="1.8" fill="#C2410C" opacity="0.65" />
            </g>
          )}
        </g>
      </svg>

      {caption ? (
        <figcaption
          className="max-w-xs text-center text-sm leading-snug"
          style={{ color: 'var(--text-secondary)' }}
        >
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

export function PipitWordmarkIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`.trim()}
    >
      <rect width="64" height="64" rx="14" fill="#C2410C" />
      <rect x="14" y="34" width="36" height="20" rx="8" fill="#FAF7F2" />
      <rect x="24" y="39" width="16" height="3.5" rx="1.75" fill="#78350F" />
      <path
        d="M24 34C24 25 30.5 19 38 19C43.5 19 47.5 22.6 47.5 27.5C47.5 31.3 45.3 34 42 34H24Z"
        fill="#9A3412"
      />
      <circle cx="38" cy="24" r="6" fill="#292524" />
      <circle cx="39.8" cy="23.2" r="1.5" fill="#FAF7F2" />
      <path d="M43.5 23.2L49 25L43.5 26.8Z" fill="#F59E0B" />
      <circle cx="21" cy="22" r="5" fill="#F59E0B" />
      <circle cx="21" cy="22" r="2.5" fill="#B45309" />
    </svg>
  );
}
