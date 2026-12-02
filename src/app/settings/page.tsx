import { requireUser } from "@/lib/auth";
import { DeleteAccountForm, PasswordForm, ProfileForm } from "@/components/settings-forms";
import { SubmitButton } from "@/components/forms";
import { updateContentPrefs } from "@/lib/actions/auth";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser("/settings");
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="display text-5xl uppercase">Settings</h1>
      <section className="card p-5">
        <h2 className="mb-4 font-semibold">Profile</h2>
        <ProfileForm user={user} />
      </section>
      <section id="content" className="card scroll-mt-20 p-5">
        <h2 className="mb-1 font-semibold">Content</h2>
        <p className="mb-4 text-sm text-muted">Challenges are family-friendly unless their organizer marks them otherwise.</p>
        <form action={updateContentPrefs} className="space-y-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" name="show_mature" defaultChecked={!!user.show_mature} className="mt-1 accent-[var(--ink)]" />
            <span>
              <span className="block text-sm font-semibold">Show challenges that aren&apos;t family-friendly</span>
              <span className="block text-xs text-muted">
                Turns on challenges with strong language or mature themes (tagged Mature), and lets you create them. Off by default.
              </span>
            </span>
          </label>
          <SubmitButton className="btn-ghost">Save</SubmitButton>
        </form>
      </section>
      <section id="password" className="card scroll-mt-20 p-5">
        <h2 className="mb-4 font-semibold">Password</h2>
        <PasswordForm />
      </section>
      <details className="card border-bad/30 p-5">
        <summary className="cursor-pointer font-semibold text-bad">Delete account</summary>
        <div className="mt-4"><DeleteAccountForm username={user.username} /></div>
      </details>
    </div>
  );
}
