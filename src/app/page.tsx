import Link from "next/link";
import { getCurrentUser, getTimeZone, getToday, type User } from "@/lib/auth";
import {
  challengeSquads,
  challengesForUser,
  familyFilter,
  crewIds,
  streaksFor,
  usersByIds,
  entriesForChallenges,
  friendsFeed,
  publicChallenges,
  siteStats,
  teamsForUser,
} from "@/lib/queries";
import { db } from "@/lib/db";
import { challengeStatus, computeStats } from "@/lib/stats";
import { addDays, diffDays, fmtDay, timeAgo } from "@/lib/dates";
import { cx, fmtCompact, fmtNum, fmtPct, plural } from "@/lib/format";
import { APP_NAME } from "@/lib/config";
import { ChallengeCardView } from "@/components/challenge-card";
import { Avatar } from "@/components/avatar";
import { FlameGlyph, StreakFlame } from "@/components/streak";
import { nextTier, tierFor } from "@/lib/streaks";
import { JoinByCode } from "@/components/join-code";
import { TeamRow } from "@/components/team-row";
import { QuickLog } from "@/components/quick-log";
import { LiveUpdates } from "@/components/live-updates";
import { Empty, PaceNote, Panel, ProgressBar, SectionHead, SquadDot } from "@/components/ui";

export default async function Home() {
  const user = await getCurrentUser();
  return user ? <Dashboard user={user} /> : <Landing />;
}

const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

async function Dashboard({ user }: { user: User }) {
  const today = await getToday();
  const tz = await getTimeZone();
  const mine = familyFilter(challengesForUser(user.id), user.id);
  const active = mine.filter((c) => challengeStatus(c, today) === "active");
  const upcoming = mine.filter((c) => challengeStatus(c, today) === "upcoming");
  const finished = mine.filter((c) => challengeStatus(c, today) === "finished");
  const all = entriesForChallenges(active.map((c) => c.id));
  const teams = teamsForUser(user.id);
  const feed = friendsFeed(user.id, 8);
  // This-week summary for the header strip
  const recentDays = db()
    .prepare("SELECT day, COUNT(*) AS sets FROM entries WHERE user_id = ? AND day >= ? GROUP BY day")
    .all(user.id, addDays(today, -400)) as { day: string; sets: number }[];
  const daySet = new Set(recentDays.map((d) => d.day));
  const weekSets = recentDays.filter((d) => d.day > addDays(today, -7)).reduce((a, d) => a + d.sets, 0);
  const weekDays = recentDays.filter((d) => d.day > addDays(today, -7)).length;
  // Live day streaks for me and everyone I share a challenge with
  const crew = crewIds(user.id);
  const crewStreaks = streaksFor([user.id, ...crew], today);
  const myStreak = crewStreaks.get(user.id)!;
  const streak = myStreak.current;
  const myTier = tierFor(streak);
  const nextUp = nextTier(streak);
  const hotAll = usersByIds([...crewStreaks].filter(([, st]) => st.current >= 2).map(([id]) => id))
    .map((u) => ({ user: u, st: crewStreaks.get(u.id)! }))
    .sort((a, b) => b.st.current - a.st.current || Number(a.st.atRisk) - Number(b.st.atRisk));
  const hot = hotAll.slice(0, 8);
  const myRank = hotAll.findIndex((h) => h.user.id === user.id);
  // Always show where you stand, even if you're outside the top 8
  const meRow = myRank >= 8 ? { ...hotAll[myRank], rank: myRank + 1 } : null;
  void daySet;
  const others = [...upcoming, ...finished].slice(0, 7);
  const dateLine = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: tz }).format(new Date());

  return (
    <div className="space-y-10">
      <LiveUpdates ids={[...active, ...upcoming].map((c) => c.id)} renderedAt={Date.now()} />
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <div className="eyebrow">{dateLine}</div>
          <h1 className="display mt-1 text-5xl uppercase sm:text-6xl">Today</h1>
        </div>
        <dl className="grid grid-cols-3 divide-x divide-line border-y border-line sm:border-y-0">
          {([
            [weekSets, "sets this week"],
            [`${weekDays}/7`, "days active"],
          ] as const).map(([n, label]) => (
            <div key={label} className="px-4 py-2 first:pl-0 sm:px-6">
              <dd className="display text-4xl">{n}</dd>
              <dt className="eyebrow mt-0.5 whitespace-nowrap">{label}</dt>
            </div>
          ))}
          <Link href={`/u/${user.username}`} className="group px-4 py-2 sm:px-6" title={myTier ? `${myTier.name}` : "Log 3 days in a row to light your flame"}>
            <dd className="display flex items-center gap-1.5 text-4xl">
              <span className={myTier ? cx("streak-flicker", myTier.glow && "streak-glow") : undefined} style={{ ["--tier" as string]: myTier?.color }}>
                <FlameGlyph color={myTier?.color ?? (streak ? "#f5a524" : "var(--line-strong)")} size={30} />
              </span>
              <span className={cx(myTier?.shimmer && "streak-shimmer")}>
                <span className="streak-num">{streak}</span>
              </span>
            </dd>
            <dt className="eyebrow mt-0.5 whitespace-nowrap group-hover:text-ink">{myTier ? myTier.name : "day streak"}</dt>
          </Link>
        </dl>
      </header>

      {myStreak.atRisk && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 px-4 py-3" style={{ borderColor: myTier?.color ?? "#f5a524" }}>
          <div className="flex items-center gap-3">
            <FlameGlyph color={myTier?.color ?? "#f5a524"} size={28} />
            <div>
              <div className="font-bold">Your {streak}-day streak ends at midnight</div>
              <div className="text-sm text-muted">
                Log anything in any challenge today to keep it{myTier ? ` and hold onto ${myTier.name}` : ""}.
                {nextUp && streak + 1 >= nextUp.min && <b className="text-ink"> Today&apos;s log unlocks {nextUp.name}!</b>}
              </div>
            </div>
          </div>
        </div>
      )}

      {active.length > 0 ? (
        <section className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,21rem),1fr))]">
          {active.map((c) => {
            const battle = c.kind === "battle" || c.kind === "teams";
            const shared = c.goal_type === "shared" && !battle;
            const ce = all.filter((e) => e.challenge_id === c.id);
            const myEntries = ce.filter((e) => e.user_id === user.id);
            const stats = shared ? computeStats(ce, c, c.target, today) : computeStats(myEntries, c, battle ? null : c.target, today);
            const myToday = myEntries.filter((e) => e.day === today).reduce((s, e) => s + e.amount, 0);
            const left = shared ? stats.todayLeft : stats.todayLeft;

            // Battle: where does my squad stand?
            let squadLine: React.ReactNode = null;
            if (battle) {
              const squads = challengeSquads(c.id);
              const assign = db().prepare("SELECT user_id, squad_id FROM challenge_members WHERE challenge_id = ?").all(c.id) as { user_id: number; squad_id: number | null }[];
              const sq = new Map(assign.map((a) => [a.user_id, a.squad_id]));
              const scores = squads
                .map((s) => {
                  const n = assign.filter((a) => a.squad_id === s.id).length;
                  const t = ce.filter((e) => sq.get(e.user_id) === s.id).reduce((a, e) => a + e.amount, 0);
                  return { ...s, score: c.scoring === "average" ? t / Math.max(1, n) : t };
                })
                .sort((a, b) => b.score - a.score);
              const mySquadId = sq.get(user.id);
              const rank = scores.findIndex((s) => s.id === mySquadId);
              squadLine =
                rank >= 0 ? (
                  <span>
                    {scores.length <= 8 && (
                      <span className="mr-1.5 inline-block align-middle">
                        <SquadDot slot={scores[rank].slot} />
                      </span>
                    )}
                    <b>{scores[rank].name}</b> is {ordinal(rank + 1)} of {scores.length}
                    {rank > 0 && (
                      <span className="text-muted">
                        {`, ${fmtNum(scores[rank - 1].score - scores[rank].score, 0)} behind ${scores[rank - 1].name}`}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-bad">{c.kind === "teams" ? "Join with your team to start logging" : "Pick a squad to start logging"}</span>
                );
            }

            return (
              <article key={c.id} className="card flex flex-col">
                <div className="flex items-start justify-between gap-4 p-4 pb-3">
                  <div className="min-w-0">
                    <Link href={`/c/${c.slug}`} className="block truncate text-lg font-bold hover:underline">{c.title}</Link>
                    <div className="truncate text-xs text-muted">
                      {c.exercise} · {c.kind === "teams" ? "Team vs team" : battle ? "Squad battle" : shared ? "Team goal" : "Your goal"}
                      {c.end_date && <> · {plural(diffDays(today, c.end_date) + 1, "day")} left</>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="display text-4xl">{fmtNum(myToday)}</div>
                    <div className="eyebrow">today</div>
                  </div>
                </div>
                <div className="px-4 pb-4 text-sm">
                  {battle ? (
                    squadLine
                  ) : stats.target ? (
                    <>
                      <div className="mb-1.5 flex justify-between text-xs text-muted">
                        <span className="tnum">
                          <b className="text-ink">{fmtNum(stats.total)}</b> / {fmtCompact(stats.target)} {c.unit}
                          {shared && " (team)"}
                        </span>
                        <span className="tnum font-semibold text-ink">{fmtPct(stats.pct ?? 0)}</span>
                      </div>
                      <ProgressBar value={stats.pct ?? 0} />
                      <div className="mt-2 text-xs">
                        {stats.reached ? (
                          <span className="font-semibold text-good">Goal hit. Keep stacking.</span>
                        ) : left != null && left > 0 ? (
                          <span className="text-muted">
                            <b className="tnum text-ink">{fmtNum(Math.ceil(left))}</b> more today to stay on track
                            {stats.aheadBy != null && <> · <PaceNote aheadBy={stats.aheadBy} unit="" perDay={stats.basePace} /></>}
                          </span>
                        ) : (
                          <span className="font-semibold text-good">Today&apos;s share done</span>
                        )}
                      </div>
                    </>
                  ) : (
                    <span className="text-muted">
                      <b className="tnum text-ink">{fmtNum(stats.total)}</b> {c.unit} so far
                    </span>
                  )}
                </div>
                <div className="mt-auto border-t border-line bg-surface-2/40 p-3">
                  <QuickLog compact challengeId={c.id} unit={c.unit} quickAdds={c.quick_adds.split(",").map(Number).filter((n) => n > 0)} minDay={c.start_date} maxDay={c.end_date} />
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <Empty title="Nothing live right now" action={{ href: "/challenges/new", label: "Start a challenge" }}>
          Make one and send your friends the link, or <Link href="/explore" className="link">join a public one</Link>.
        </Empty>
      )}

      <div className="grid items-start gap-6 md:grid-cols-2 2xl:grid-cols-4">
        <Panel flush title="Hot streaks" actions={<span className="text-xs text-muted">Your crew, days in a row</span>}>
          {hot.length ? (
            <ol className="divide-y divide-line">
              {hot.map(({ user: u, st }, i) => (
                <li key={u.id}>
                  <Link href={`/u/${u.username}`} className={cx("flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2/60", u.id === user.id && "bg-surface-2/50")}>
                    <span className="display w-5 text-center text-lg text-faint">{i + 1}</span>
                    <Avatar user={u} size={28} streak={st.current} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {u.id === user.id ? "You" : u.display_name}
                      {st.atRisk && <span className="ml-1.5 text-[11px] font-normal text-faint">not yet today</span>}
                    </span>
                    {tierFor(st.current) ? <StreakFlame days={st.current} size="md" /> : <span className="tnum text-sm font-semibold text-muted">{st.current}d</span>}
                  </Link>
                </li>
              ))}
              {meRow && (
                <li className="border-t-2 border-line">
                  <Link href={`/u/${user.username}`} className="flex items-center gap-3 bg-surface-2/50 px-4 py-2.5 hover:bg-surface-2/60">
                    <span className="display w-5 text-center text-lg text-faint">{meRow.rank}</span>
                    <Avatar user={meRow.user} size={28} streak={meRow.st.current} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">You</span>
                    {tierFor(meRow.st.current) ? <StreakFlame days={meRow.st.current} size="md" /> : <span className="tnum text-sm font-semibold text-muted">{meRow.st.current}d</span>}
                  </Link>
                </li>
              )}
            </ol>
          ) : (
            <p className="p-4 text-sm text-muted">Nobody&apos;s on a streak yet. Log two days in a row to show up here.</p>
          )}
        </Panel>
        <Panel flush title="Your challenges" actions={<Link href="/explore" className="text-xs font-semibold text-muted hover:text-ink">Find more →</Link>}>
          {others.length ? (
            <ul className="divide-y divide-line">
              {others.map((c) => {
                const st = challengeStatus(c, today);
                return (
                  <li key={c.id}>
                    <Link href={`/c/${c.slug}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2/60">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{c.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {c.exercise} · {plural(c.member_count, "member")}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-muted">
                        {st === "upcoming" ? `Starts in ${plural(diffDays(today, c.start_date), "day")}` : <>Ended {fmtDay(c.end_date!)}</>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted">Upcoming and finished challenges show up here.</p>
          )}
        </Panel>

        <Panel flush title="Teams" actions={<Link href="/teams/new" className="text-xs font-semibold text-muted hover:text-ink">+ New team</Link>}>
          <div className="divide-y divide-line">
            {teams.map((t) => (
              <TeamRow key={t.id} t={t} compact />
            ))}
            <div className="p-4">
              <div className="mb-2 text-xs font-semibold text-muted">{teams.length ? "Join another team" : "Join a team with an invite code"}</div>
              <JoinByCode compact />
            </div>
          </div>
        </Panel>

        <Panel flush title="Recent activity">
          {feed.length ? (
            <ul className="divide-y divide-line">
              {feed.map((it) => (
                <li key={it.id} className="flex items-center gap-2.5 px-4 py-2.5 text-sm">
                  <Avatar user={it.user} size={24} />
                  <span className="min-w-0 flex-1 truncate">
                    <b>{it.user.id === user.id ? "You" : it.user.display_name.split(" ")[0]}</b>{" "}
                    <span className="tnum font-semibold">+{fmtNum(it.amount)}</span> <span className="text-muted">{it.unit}</span>
                    <span className="text-muted"> · </span>
                    <Link href={`/c/${it.challenge_slug}`} className="text-muted hover:text-ink hover:underline">{it.challenge_title}</Link>
                  </span>
                  <span className="shrink-0 text-xs text-faint">{timeAgo(it.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-muted">When you or your crew log, it shows up here.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

async function Landing() {
  const today = await getToday();
  const stats = siteStats();
  const order = { active: 0, upcoming: 1, finished: 2 } as const;
  const pub = familyFilter(publicChallenges(30), undefined)
    .filter((c) => challengeStatus(c, today) !== "finished")
    .sort((a, b) => order[challengeStatus(a, today)] - order[challengeStatus(b, today)] || b.member_count - a.member_count)
    .slice(0, 6);
  return (
    <div className="space-y-16 sm:space-y-20">
      <section className="pt-4 sm:pt-12">
        <h1 className="display max-w-4xl text-[64px] uppercase sm:text-[104px]">
          Count every rep.
          <br />
          <span className="text-muted">Together.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted">
          Set a goal, send your friends a link, and log as you go. {APP_NAME} keeps the score: what&apos;s left, what you need each day, and who&apos;s carrying the team.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/signup" className="btn-primary h-12 px-6 text-base">Start a challenge</Link>
          <Link href="/explore" className="btn-ghost h-12 px-6 text-base">See what&apos;s live</Link>
        </div>
      </section>

      <section className="grid grid-cols-3 divide-x divide-line border-y border-line">
        {[
          [stats.users, "athletes"],
          [stats.sets, "sets logged"],
          [stats.challenges, "public challenges"],
        ].map(([n, label]) => (
          <div key={label} className="px-2 py-5 text-center sm:px-6">
            <div className="display text-4xl sm:text-5xl">{fmtCompact(n as number)}</div>
            <div className="eyebrow mt-1">{label}</div>
          </div>
        ))}
      </section>

      <section className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
        {[
          ["01", "Make a challenge", "One exercise, a goal, and dates. 5,000 pushups in November. 100 miles by spring. Or no end at all."],
          ["02", "Send the link", "Friends sign up with a username and password and they're in. Public, or private with an invite link."],
          ["03", "Log and compete", "Tap +25 after every set. Standings, pace, streaks and charts update for everyone."],
        ].map(([n, title, body]) => (
          <div key={n} className="bg-surface p-6">
            <div className="display text-3xl text-faint">{n}</div>
            <div className="mt-3 font-bold">{title}</div>
            <p className="mt-1 text-sm text-muted">{body}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-6 rounded-lg bg-primary p-6 text-primary-ink sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="max-w-xl">
          <div className="display text-4xl uppercase">Squad battles</div>
          <p className="mt-2 opacity-75">
            Running a unit, a gym or an office? Split everyone into squads and let them fight it out for a month. Score by total, or by average per member so uneven squads stay fair.
          </p>
        </div>
        <Link href="/signup?next=/challenges/new" className="btn h-12 shrink-0 bg-primary-ink px-6 text-base text-primary hover:opacity-90">Set one up</Link>
      </section>

      {pub.length > 0 && (
        <section>
          <SectionHead title="Live now">
            <Link href="/explore" className="text-sm font-semibold text-muted hover:text-ink">See all →</Link>
          </SectionHead>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">{pub.map((c) => <ChallengeCardView key={c.id} c={c} today={today} />)}</div>
        </section>
      )}
    </div>
  );
}
