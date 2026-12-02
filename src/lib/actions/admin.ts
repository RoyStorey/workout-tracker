"use server";

import { revalidatePath } from "next/cache";
import { db, now } from "../db";
import { hashPassword, rateLimit, requireAdmin, type User } from "../auth";
import { deleteUserCascade, temporaryPassword } from "../accounts";
import { AVATAR_COLORS } from "../colors";
import { notifyChallenge } from "../live";
import { z } from "zod";

type Target = { id: number; username: string; is_admin: number };

function target(userId: number) {
  const t = db().prepare("SELECT id, username, is_admin FROM users WHERE id = ?").get(userId) as Target | undefined;
  if (!t) throw new Error("That account no longer exists");
  return t;
}

function log(admin: User, action: string, targetName?: string) {
  db()
    .prepare("INSERT INTO admin_log (admin_id, admin_name, action, target_name, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(admin.id, admin.username, action, targetName ?? null, now());
}

const adminCount = () => (db().prepare("SELECT COUNT(*) AS n FROM users WHERE is_admin = 1").get() as { n: number }).n;

export type ResetResult = { ok: true; password: string; username: string } | { ok: false; error: string };

/**
 * Set a new password for someone. Leave `password` blank to generate an easy-to-read one.
 * They're signed out everywhere and asked to choose their own password next time.
 */
export async function adminResetPassword(userId: number, password: string): Promise<ResetResult> {
  const admin = await requireAdmin();
  if (!(await rateLimit(`admin-reset:${admin.id}`, 30, 60_000))) return { ok: false, error: "Too many resets. Wait a minute." };
  const t = target(userId);
  const chosen = password.trim();
  if (chosen && chosen.length < 6) return { ok: false, error: "Passwords need at least 6 characters" };
  const pw = chosen || temporaryPassword();
  const d = db();
  d.transaction(() => {
    d.prepare("UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?").run(hashPassword(pw), t.id);
    d.prepare("DELETE FROM sessions WHERE user_id = ?").run(t.id);
  })();
  log(admin, "reset password", t.username);
  revalidatePath("/admin");
  return { ok: true, password: pw, username: t.username };
}

export async function adminSignOutEverywhere(userId: number) {
  const admin = await requireAdmin();
  const t = target(userId);
  db().prepare("DELETE FROM sessions WHERE user_id = ?").run(t.id);
  log(admin, "signed out everywhere", t.username);
  revalidatePath("/admin");
}

export async function adminSetAdmin(userId: number, makeAdmin: boolean) {
  const admin = await requireAdmin();
  const t = target(userId);
  if (!makeAdmin && t.is_admin && adminCount() <= 1) throw new Error("You can't remove the last admin");
  db().prepare("UPDATE users SET is_admin = ? WHERE id = ?").run(makeAdmin ? 1 : 0, t.id);
  log(admin, makeAdmin ? "made admin" : "removed admin", t.username);
  revalidatePath("/admin");
}

export async function adminDeleteUser(userId: number) {
  const admin = await requireAdmin();
  const t = target(userId);
  if (t.id === admin.id) throw new Error("Delete your own account from Settings instead");
  if (t.is_admin && adminCount() <= 1) throw new Error("You can't delete the last admin");
  deleteUserCascade(t.id);
  log(admin, "deleted account", t.username);
  revalidatePath("/admin");
}

// ---------- editing people ----------

export type AdminFormState = { error?: string; ok?: string } | undefined;

const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(24, "Username must be at most 24 characters")
    .regex(/^[a-zA-Z0-9_]+$/, "Usernames use only letters, numbers and underscores"),
  display_name: z.string().trim().min(1, "Display name can't be empty").max(40, "Display name is too long"),
  bio: z.string().trim().max(160, "Bio is limited to 160 characters"),
  color: z.enum(AVATAR_COLORS),
  show_mature: z.boolean(),
});

/** Edit someone's profile: name, username, bio, avatar colour and content setting. */
export async function adminUpdateUser(userId: number, _: AdminFormState, form: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const t = target(userId);
  const parsed = profileSchema.safeParse({
    username: form.get("username") ?? "",
    display_name: form.get("display_name") ?? "",
    bio: form.get("bio") ?? "",
    color: form.get("color"),
    show_mature: form.get("show_mature") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const clash = db().prepare("SELECT 1 FROM users WHERE username = ? AND id != ?").get(v.username, t.id);
  if (clash) return { error: `@${v.username} is already taken` };
  db()
    .prepare("UPDATE users SET username = ?, display_name = ?, bio = ?, color = ?, show_mature = ? WHERE id = ?")
    .run(v.username, v.display_name, v.bio, v.color, v.show_mature ? 1 : 0, t.id);
  log(admin, t.username.toLowerCase() === v.username.toLowerCase() ? "edited profile of" : `renamed @${t.username} to`, v.username);
  revalidatePath("/", "layout");
  return { ok: "Saved" };
}

// ---------- managing challenges ----------

type ChallengeTarget = { id: number; slug: string; title: string };
function challengeTarget(id: number) {
  const c = db().prepare("SELECT id, slug, title FROM challenges WHERE id = ?").get(id) as ChallengeTarget | undefined;
  if (!c) throw new Error("That challenge no longer exists");
  return c;
}

export async function adminSetFamilyFriendly(challengeId: number, familyFriendly: boolean) {
  const admin = await requireAdmin();
  const c = challengeTarget(challengeId);
  db().prepare("UPDATE challenges SET family_friendly = ? WHERE id = ?").run(familyFriendly ? 1 : 0, c.id);
  log(admin, familyFriendly ? "marked family-friendly" : "marked not family-friendly", `“${c.title}”`);
  notifyChallenge(c.id);
  revalidatePath("/admin");
}

/** Hand a challenge to someone else (they're added as a member if needed). */
export async function adminTransferChallenge(challengeId: number, form: FormData) {
  const admin = await requireAdmin();
  const c = challengeTarget(challengeId);
  const username = String(form.get("username") ?? "").trim().replace(/^@/, "");
  const u = db().prepare("SELECT id, username FROM users WHERE username = ?").get(username) as { id: number; username: string } | undefined;
  if (!u) throw new Error(`No account named @${username}`);
  const d = db();
  d.transaction(() => {
    d.prepare("UPDATE challenges SET owner_id = ? WHERE id = ?").run(u.id, c.id);
    d.prepare("INSERT OR IGNORE INTO challenge_members (challenge_id, user_id, joined_at) VALUES (?, ?, ?)").run(c.id, u.id, now());
  })();
  log(admin, `made @${u.username} organizer of`, `“${c.title}”`);
  notifyChallenge(c.id);
  revalidatePath("/admin");
}

export async function adminDeleteChallenge(challengeId: number) {
  const admin = await requireAdmin();
  const c = challengeTarget(challengeId);
  db().prepare("DELETE FROM challenges WHERE id = ?").run(c.id);
  log(admin, "deleted challenge", `“${c.title}”`);
  notifyChallenge(c.id);
  revalidatePath("/admin");
}
