"use client";

import { useActionState, useState } from "react";
import { adminUpdateUser, type AdminFormState } from "@/lib/actions/admin";
import { AVATAR_COLORS } from "@/lib/colors";
import { cx } from "@/lib/format";
import { Avatar } from "./avatar";
import { FormMessage, SubmitButton } from "./forms";

type U = { id: number; username: string; display_name: string; bio: string; color: string; show_mature: number };

export function AdminUserForm({ user }: { user: U }) {
  const [state, action] = useActionState<AdminFormState, FormData>(adminUpdateUser.bind(null, user.id), undefined);
  const [color, setColor] = useState(user.color);
  const [name, setName] = useState(user.display_name);
  return (
    <form action={action} className="space-y-4">
      <div className="flex items-center gap-4">
        <Avatar user={{ ...user, display_name: name || user.username, color }} size={56} />
        <div className="flex flex-wrap gap-2">
          {AVATAR_COLORS.map((c) => (
            <label key={c} className={cx("h-7 w-7 cursor-pointer rounded-full ring-offset-2 ring-offset-[var(--surface)]", color === c && "ring-2 ring-[var(--ink)]")} style={{ background: c }}>
              <input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} className="sr-only" aria-label={`Color ${c}`} />
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="username">Username</label>
          <input id="username" name="username" className="input" defaultValue={user.username} required minLength={3} maxLength={24} autoCapitalize="none" />
          <p className="hint">They log in with this. Changing it changes their profile link.</p>
        </div>
        <div>
          <label className="label" htmlFor="display_name">Display name</label>
          <input id="display_name" name="display_name" className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="bio">Bio</label>
        <input id="bio" name="bio" className="input" defaultValue={user.bio} maxLength={160} />
      </div>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" name="show_mature" defaultChecked={!!user.show_mature} className="mt-1 accent-[var(--ink)]" />
        <span>
          <span className="block text-sm font-semibold">Can see challenges that aren&apos;t family-friendly</span>
          <span className="block text-xs text-muted">Same as the setting in their own Settings page.</span>
        </span>
      </label>
      <FormMessage state={state} />
      <SubmitButton>Save changes</SubmitButton>
    </form>
  );
}
