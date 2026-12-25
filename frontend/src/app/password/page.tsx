"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/Brand";
import { Feedback } from "@/components/Feedback";
import { api, ApiError } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";

export default function PasswordPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError("");
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword") ?? "");
    if (newPassword !== String(form.get("confirmPassword") ?? "")) { setError("The new passwords do not match."); setPending(false); return; }
    try {
      await api("/auth/password", { method: "POST", body: JSON.stringify({ currentPassword: form.get("currentPassword"), newPassword }) });
      router.replace("/login");
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Could not change the password."); }
    finally { setPending(false); }
  }
  return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><Brand /></div><h1>{t("Set a new password")}</h1><p className="subtitle">{t("Change the temporary password before opening your workspace.")}</p>
    {error && <div style={{ marginTop: 15 }}><Feedback tone="error">{error}</Feedback></div>}
    <form className="auth-form" onSubmit={submit}>
      <div className="field"><label htmlFor="currentPassword">{t("Current password")}</label><input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required /></div>
      <div className="field"><label htmlFor="newPassword">{t("New password")}</label><input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={64} required /></div>
      <div className="field"><label htmlFor="confirmPassword">{t("Confirm new password")}</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={64} required /></div>
      <button className="button button-full" disabled={pending}>{t(pending ? "Saving…" : "Change password")}</button>
    </form>
  </section></main>;
}
