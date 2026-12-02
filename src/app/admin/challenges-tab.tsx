import Link from "next/link";
import { db } from "@/lib/db";
import { fmtRange } from "@/lib/dates";
import { cx, fmtNum } from "@/lib/format";
import { challengeStatus } from "@/lib/stats";
import { adminDeleteChallenge, adminSetFamilyFriendly, adminTransferChallenge } from "@/lib/actions/admin";
import { ConfirmButton, SubmitButton } from "@/components/forms";
import { Panel, StatusTag } from "@/components/ui";

const PAGE = 40;

type Row = {
  id: number;
  slug: string;
  title: string;
  exercise: string;
  kind: string;
  goal_type: string;
  target: number | null;
  start_date: string;
  end_date: string | null;
  visibility: "public" | "private";
  family_friendly: number;
  owner_username: string | null;
  owner_name: string | null;
  members: number;
  sets: number;
};

const FILTERS = [
  [undefined, "All"],
  ["live", "Live"],
  ["upcoming", "Upcoming"],
  ["finished", "Finished"],
  ["private", "Private"],
  ["mature", "Mature"],
] as const;

/** Every challenge on the site, including private and mature ones, with admin controls. */
export function ChallengesTab({ q, filter, pageNo, today, href }: { q: string; filter?: string; pageNo: number; today: string; href: (extra: Record<string, string | undefined>) => string }) {
  const like = `%${q.trim()}%`;
  const cond =
    filter === "live"
      ? "AND c.start_date <= ?4 AND (c.end_date IS NULL OR c.end_date >= ?4)"
      : filter === "upcoming"
        ? "AND c.start_date > ?4"
        : filter === "finished"
          ? "AND c.end_date < ?4"
          : filter === "private"
            ? "AND c.visibility = 'private'"
            : filter === "mature"
              ? "AND c.family_friendly = 0"
              : "";
  const where = `(?1 = '' OR c.title LIKE ?2 OR c.exercise LIKE ?2 OR u.username LIKE ?2) ${cond} AND ?4 IS NOT NULL`;
  const d = db();
  const total = (d.prepare(`SELECT COUNT(*) AS n FROM challenges c LEFT JOIN users u ON u.id = c.owner_id WHERE ${where}`).get(q.trim(), like, null, today) as { n: number }).n;
  const rows = d
    .prepare(
      `SELECT c.id, c.slug, c.title, c.exercise, c.kind, c.goal_type, c.target, c.start_date, c.end_date, c.visibility, c.family_friendly,
         u.username AS owner_username, u.display_name AS owner_name,
         (SELECT COUNT(*) FROM challenge_members m WHERE m.challenge_id = c.id) AS members,
         (SELECT COUNT(*) FROM entries e WHERE e.challenge_id = c.id) AS sets
       FROM challenges c LEFT JOIN users u ON u.id = c.owner_id
       WHERE ${where} ORDER BY c.created_at DESC LIMIT ?5 OFFSET ?6`,
    )
    .all(q.trim(), like, null, today, PAGE, (pageNo - 1) * PAGE) as Row[];
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const kindLabel = (r: Row) => (r.kind === "battle" ? "Squad battle" : r.kind === "teams" ? "Team vs team" : r.goal_type === "shared" ? "Group goal" : "Personal goal");

  return (
    <Panel
      flush
      title="Challenges"
      actions={
        <div className="flex flex-wrap text-xs font-semibold">
          {FILTERS.map(([f, label]) => (
            <Link key={label} href={href({ filter: f, page: undefined })} className={cx("border-b-2 px-2 py-1", filter === f ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
              {label}
            </Link>
          ))}
        </div>
      }
    >
      <form className="flex gap-2 border-b border-line p-3">
        <input type="hidden" name="tab" value="challenges" />
        {filter && <input type="hidden" name="filter" value={filter} />}
        <input name="q" defaultValue={q} className="input h-10 text-sm" placeholder="Search by title, exercise or organizer" aria-label="Search challenges" />
        <button className="btn-ghost h-10">Search</button>
        {q && (
          <Link href={href({ q: undefined, page: undefined })} className="btn-ghost h-10">
            Clear
          </Link>
        )}
      </form>
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-muted">No challenges match that.</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-3">
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/c/${r.slug}`} className="truncate font-semibold hover:underline">
                    {r.title}
                  </Link>
                  <StatusTag status={challengeStatus(r, today)} />
                  {r.visibility === "private" && <span className="tag">Private</span>}
                  {!r.family_friendly && <span className="tag border-bad/40 text-bad">Mature</span>}
                </div>
                <div className="truncate text-xs text-muted">
                  {r.exercise} · {kindLabel(r)} · {fmtRange(r.start_date, r.end_date)} · organized by{" "}
                  {r.owner_username ? (
                    <Link href={`/u/${r.owner_username}`} className="hover:text-ink hover:underline">
                      @{r.owner_username}
                    </Link>
                  ) : (
                    "nobody"
                  )}
                </div>
              </div>
              <dl className="grid shrink-0 grid-cols-2 gap-4 text-xs sm:w-40">
                <div>
                  <dt className="text-faint">People</dt>
                  <dd className="tnum font-medium">{fmtNum(r.members)}</dd>
                </div>
                <div>
                  <dt className="text-faint">Sets</dt>
                  <dd className="tnum font-medium">{fmtNum(r.sets)}</dd>
                </div>
              </dl>
              <div className="flex w-full shrink-0 flex-wrap justify-end gap-2 sm:w-auto">
                <Link href={`/c/${r.slug}/edit`} className="btn-ghost h-8 px-3 text-xs">
                  Edit
                </Link>
                <details className="relative">
                  <summary className="btn-ghost h-8 cursor-pointer list-none px-2.5 text-xs [&::-webkit-details-marker]:hidden" aria-label={`More actions for ${r.title}`}>
                    More
                  </summary>
                  <div className="card absolute right-0 z-10 mt-1 w-64 space-y-1 p-2 text-sm shadow-lg">
                    <form action={adminTransferChallenge.bind(null, r.id)} className="space-y-1.5 border-b border-line pb-2">
                      <label className="block text-xs font-semibold" htmlFor={`own-${r.id}`}>
                        Change organizer
                      </label>
                      <div className="flex gap-1.5">
                        <input id={`own-${r.id}`} name="username" required placeholder="username" className="input h-8 px-2 text-xs" autoCapitalize="none" />
                        <SubmitButton className="btn-ghost h-8 shrink-0 px-2 text-xs" pendingText="…">
                          Set
                        </SubmitButton>
                      </div>
                    </form>
                    <ConfirmButton
                      action={adminSetFamilyFriendly.bind(null, r.id, !r.family_friendly)}
                      message={r.family_friendly ? `Mark "${r.title}" as not family-friendly? Only people who opted in will see it.` : `Mark "${r.title}" as family-friendly? Everyone will be able to see it.`}
                      className="w-full rounded px-2 py-1.5 text-left hover:bg-surface-2"
                    >
                      {r.family_friendly ? "Mark not family-friendly" : "Mark family-friendly"}
                    </ConfirmButton>
                    <ConfirmButton
                      action={adminDeleteChallenge.bind(null, r.id)}
                      message={`Permanently delete "${r.title}" with all ${r.sets} sets and its chat? This can't be undone.`}
                      className="w-full rounded px-2 py-1.5 text-left text-bad hover:bg-surface-2"
                    >
                      Delete challenge
                    </ConfirmButton>
                  </div>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-xs text-muted">
        <span>
          {fmtNum(total)} challenge{total === 1 ? "" : "s"}
          {pages > 1 && ` · page ${pageNo} of ${pages}`}
        </span>
        {pages > 1 && (
          <span className="flex gap-2">
            {pageNo > 1 && <Link href={href({ page: String(pageNo - 1) })} className="font-semibold hover:text-ink">← Newer</Link>}
            {pageNo < pages && <Link href={href({ page: String(pageNo + 1) })} className="font-semibold hover:text-ink">Older →</Link>}
          </span>
        )}
      </div>
    </Panel>
  );
}
