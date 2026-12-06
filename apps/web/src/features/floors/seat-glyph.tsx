import type { Seat } from '@libms/shared';

/**
 * Colour of the desk top. The layout editor shows the furniture (plain, AC, under repair); the live
 * seat map shows who sits there (free, booked, expiring).
 */
export type DeskTone = 'plain' | 'ac' | 'repair' | 'free' | 'booked' | 'expiring';

export function deskTone(seat: Pick<Seat, 'hasAc' | 'status'>): DeskTone {
  if (seat.status === 'UNDER_REPAIR') return 'repair';
  return seat.hasAc ? 'ac' : 'plain';
}

const DESK = {
  plain: 'fill-amber-200 stroke-amber-800 dark:fill-amber-800 dark:stroke-amber-400',
  ac: 'fill-sky-200 stroke-sky-800 dark:fill-sky-800 dark:stroke-sky-300',
  repair: 'stroke-zinc-500',
  free: 'fill-emerald-200 stroke-emerald-800 dark:fill-emerald-800 dark:stroke-emerald-300',
  booked: 'fill-rose-300 stroke-rose-800 dark:fill-rose-800 dark:stroke-rose-300',
  expiring: 'fill-orange-300 stroke-orange-800 dark:fill-orange-700 dark:stroke-orange-300',
} as const;

/** Id of the shared stripe pattern; SeatPatterns must be on the page once. */
export const REPAIR_PATTERN_ID = 'libms-repair-stripes';

/** Defs used by every SeatGlyph on the page. */
export function SeatPatterns() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <pattern
          id={REPAIR_PATTERN_ID}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="8" height="8" className="fill-zinc-200 dark:fill-zinc-700" />
          <rect width="4" height="8" className="fill-amber-300 dark:fill-amber-600" />
        </pattern>
      </defs>
    </svg>
  );
}

/**
 * One seat drawn as it stands in the room, seen from above: a desk with the seat number and the chair
 * pulled up to it. The desk fills the cell's width, so seats side by side join into one long table.
 * A cabin has partition walls on three sides; a locker and an AC mark sit beside the chair.
 * viewBox 64 × 72; the default size draws it at 4 × 4.5 rem.
 */
export function SeatGlyph({
  seat,
  selected = false,
  tone = deskTone(seat),
  className = 'h-[4.5rem] w-16',
}: {
  seat: Pick<Seat, 'label' | 'type' | 'hasAc' | 'hasLocker' | 'status'>;
  selected?: boolean;
  tone?: DeskTone;
  /** Size; keep the 8:9 shape. */
  className?: string;
}) {
  const cabin = seat.type === 'CABIN';
  const deskX = cabin ? 6 : 0.75;
  const deskWidth = cabin ? 52 : 62.5;
  return (
    <svg viewBox="0 0 64 72" className={className} aria-hidden>
      {/* Desk top, with its front edge darker like a table's lip. */}
      <rect
        x={deskX}
        y={cabin ? 8 : 4}
        width={deskWidth}
        height={cabin ? 30 : 34}
        rx="2"
        strokeWidth="1.5"
        className={DESK[tone]}
        fill={tone === 'repair' ? `url(#${REPAIR_PATTERN_ID})` : undefined}
      />
      <rect
        x={deskX}
        y="35"
        width={deskWidth}
        height="3"
        className="fill-black/15 dark:fill-black/40"
      />
      <text
        x="32"
        y={cabin ? 27 : 26}
        textAnchor="middle"
        className={`fill-zinc-900 text-[13px] font-bold dark:fill-white ${tone === 'repair' ? 'line-through' : ''}`}
      >
        {seat.label}
      </text>

      {/* Cabin: back wall and side panels. */}
      {cabin && (
        <path
          d="M2.5 50 V2.5 H61.5 V50"
          className="fill-none stroke-zinc-600 dark:stroke-zinc-300"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      )}

      {/* Chair from above: seat, then the backrest behind it. */}
      <rect
        x="21"
        y="42"
        width="22"
        height="17"
        rx="5"
        className="fill-zinc-500 dark:fill-zinc-400"
      />
      <rect
        x="19"
        y="61"
        width="26"
        height="7"
        rx="3.5"
        className="fill-zinc-700 dark:fill-zinc-300"
      />

      {/* Locker: small cabinet with a keyhole, right of the chair. */}
      {seat.hasLocker && (
        <g>
          <rect
            x="49"
            y="47"
            width="12"
            height="16"
            rx="1.5"
            className="fill-emerald-500 stroke-emerald-800"
            strokeWidth="1"
          />
          <circle cx="55" cy="54" r="1.6" className="fill-emerald-950" />
          <rect x="54.4" y="54" width="1.2" height="4" className="fill-emerald-950" />
        </g>
      )}

      {/* AC: snowflake, left of the chair. */}
      {seat.hasAc && (
        <text x="5" y="60" className="fill-sky-600 text-[13px] dark:fill-sky-300">
          ❄
        </text>
      )}

      {selected && (
        <rect
          x="1.5"
          y="1.5"
          width="61"
          height="69"
          rx="5"
          className="fill-zinc-900/10 stroke-zinc-900 dark:fill-white/10 dark:stroke-white"
          strokeWidth="2.5"
          strokeDasharray="5 3"
        />
      )}
    </svg>
  );
}
