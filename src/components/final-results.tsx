import Link from "next/link";
import { cx, fmtNum } from "@/lib/format";
import type { PublicUser } from "@/lib/queries";
import { Avatar } from "./avatar";
import { SquadDot, TeamMark } from "./ui";

export type Place = {
  key: string | number;
  name: string;
  href?: string;
  user?: PublicUser;
  /** Squad colour slot, for squad battles. */
  slot?: number;
  /** Team-vs-team entries show a monogram. */
  team?: boolean;
  score: number;
  sub?: string;
};

export type Highlight = { label: string; value: string; who: string };

const MEDALS = [
  { label: "1st", color: "#d4a72c", height: "h-28" },
  { label: "2nd", color: "#a3a7ad", height: "h-20" },
  { label: "3rd", color: "#b8763e", height: "h-14" },
];

/** Shown in place of the live progress card once a challenge is over. */
export function FinalResults({
  verdict,
  detail,
  podiumTitle,
  places,
  unit,
  decimals = 0,
  you,
  highlights,
  ended,
}: {
  verdict: string;
  detail?: React.ReactNode;
  podiumTitle: string;
  places: Place[];
  unit: string;
  decimals?: number;
  you?: string | null;
  highlights: Highlight[];
  ended: string;
}) {
  const top = places.slice(0, 3);
  // Classic podium order: 2nd, 1st, 3rd
  const order = [top[1], top[0], top[2]].map((p, i) => (p ? { p, rank: [1, 0, 2][i] } : null));

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-line bg-primary px-5 py-4 text-primary-ink">
        <div className="eyebrow text-primary-ink/60">Final results · ended {ended}</div>
        <div className="display mt-1 text-4xl uppercase sm:text-5xl">{verdict}</div>
        {detail && <div className="mt-1 text-sm opacity-75">{detail}</div>}
      </div>

      {top.length > 0 && (
        <div className="px-5 pt-5">
          <div className="eyebrow mb-4 text-center">{podiumTitle}</div>
          <div className="mx-auto grid max-w-xl grid-cols-3 items-end gap-2 sm:gap-4">
            {order.map((o, i) =>
              o ? (
                <div key={o.p.key} className="flex min-w-0 flex-col items-center text-center">
                  <PlaceMark place={o.p} rank={o.rank} />
                  <div className="mt-2 w-full truncate text-sm font-semibold">
                    {o.p.href ? (
                      <Link href={o.p.href} className="hover:underline">
                        {o.p.name}
                      </Link>
                    ) : (
                      o.p.name
                    )}
                  </div>
                  <div className="display text-2xl">{fmtNum(o.p.score, decimals)}</div>
                  {o.p.sub && <div className="truncate text-[11px] text-muted">{o.p.sub}</div>}
                  <div
                    className={cx("mt-2 flex w-full items-start justify-center rounded-t-md pt-2", MEDALS[o.rank].height)}
                    style={{ background: `color-mix(in srgb, ${MEDALS[o.rank].color} 22%, var(--surface-2))`, borderTop: `3px solid ${MEDALS[o.rank].color}` }}
                  >
                    <span className="display text-2xl" style={{ color: MEDALS[o.rank].color }}>
                      {MEDALS[o.rank].label}
                    </span>
                  </div>
                </div>
              ) : (
                <div key={`empty-${i}`} />
              ),
            )}
          </div>
        </div>
      )}

      <div className="border-t border-line">
        {you && <div className="border-b border-line bg-surface-2/50 px-5 py-3 text-sm">{you}</div>}
        {highlights.length > 0 && (
          <dl className="-mb-px -mr-px grid grid-cols-2 sm:grid-cols-4 [&>*]:border-b [&>*]:border-r [&>*]:border-line">
            {highlights.map((h) => (
              <div key={h.label} className="min-w-0 px-5 py-3">
                <dt className="eyebrow">{h.label}</dt>
                <dd className="display mt-1 text-2xl">{h.value}</dd>
                <dd className="truncate text-xs text-muted">{h.who}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="px-5 py-2.5 text-xs text-muted">Totals are in {unit}. Full standings are below.</div>
      </div>
    </section>
  );
}

function PlaceMark({ place, rank }: { place: Place; rank: number }) {
  const size = rank === 0 ? 64 : 52;
  const ring = { boxShadow: `0 0 0 3px var(--surface), 0 0 0 6px ${MEDALS[rank].color}`, borderRadius: 9999 };
  if (place.user)
    return (
      <span style={ring} className="rounded-full">
        <Avatar user={place.user} size={size} />
      </span>
    );
  if (place.team)
    return (
      <span style={{ ...ring, borderRadius: 8 }}>
        <TeamMark name={place.name} size={size} />
      </span>
    );
  return (
    <span className="flex items-center justify-center rounded-full bg-surface-2" style={{ ...ring, width: size, height: size }}>
      <SquadDot slot={place.slot ?? 0} size={size * 0.4} />
    </span>
  );
}
