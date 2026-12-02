import Link from "next/link";
import { notFound } from "next/navigation";
import { getToday, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { challengesForUser, teamsForUser } from "@/lib/queries";
import { timeAgo } from "@/lib/dates";
import { fmtNum, plural } from "@/lib/format";
import { challengeStatus } from "@/lib/stats";
import { AdminReset } from "@/components/admin-reset";
import { AdminUserForm } from "@/components/admin-user-form";
import { Panel, StatusTag } from "@/components/ui";

export const metadata = { title: "Edit person · Admin" };

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const u = db()
    .prepare(
      `SELECT id, username, display_name, bio, color, show_mature, is_admin, created_at,
         (SELECT COUNT(*) FROM entries WHERE user_id = users.id) AS sets,
         (SELECT MAX(created_at) FROM sessions WHERE user_id = users.id) AS last_seen
       FROM users WHERE id = ?`,
    )
    .get(Number(id)) as
    | { id: number; username: string; display_name: string; bio: string; color: string; show_mature: number; is_admin: number; created_at: number; sets: number; last_seen: number | null }
    | undefined;
  if (!u) notFound();
  const today = await getToday();
  const challenges = challengesForUser(u.id);
  const teams = teamsForUser(u.id);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/admin" className="text-sm font-semibold text-muted hover:text-ink">← Admin</Link>
        <h1 className="display mt-3 text-5xl uppercase">{u.display_name}</h1>
        <p className="mt-1 text-sm text-muted">
          <Link href={`/u/${u.username}`} className="hover:text-ink hover:underline">@{u.username}</Link> · joined{" "}
          {new Date(u.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} · {fmtNum(u.sets)} sets · last signed in{" "}
          {u.last_seen ? timeAgo(u.last_seen) : "never"}
          {u.is_admin ? " · Admin" : ""}
        </p>
      </div>

      <Panel title="Profile">
        <AdminUserForm user={u} />
      </Panel>

      <Panel title="Password">
        <p className="mb-3 text-sm text-muted">Set a new password for them. They&apos;re signed out everywhere and asked to pick their own next time.</p>
        <AdminReset userId={u.id} username={u.username} />
      </Panel>

      <Panel flush title="Challenges" actions={<span className="text-xs text-muted">{plural(challenges.length, "challenge")} · {plural(teams.length, "team")}</span>}>
        {challenges.length ? (
          <ul className="divide-y divide-line">
            {challenges.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <Link href={`/c/${c.slug}`} className="min-w-0 truncate font-semibold hover:underline">{c.title}</Link>
                <span className="flex shrink-0 items-center gap-2">
                  {!c.family_friendly && <span className="tag border-bad/40 text-bad">Mature</span>}
                  <StatusTag status={challengeStatus(c, today)} />
                  <Link href={`/c/${c.slug}/edit`} className="btn-ghost h-7 px-2 text-xs">Edit</Link>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-sm text-muted">Not in any challenges.</p>
        )}
      </Panel>
    </div>
  );
}
