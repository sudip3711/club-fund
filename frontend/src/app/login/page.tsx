"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Brand } from "@/components/Brand";
import { Feedback } from "@/components/Feedback";
import { GoogleMark } from "@/components/GoogleMark";
import { Icon } from "@/components/Icon";
import { api, ApiError } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";

type LoginResponse = { mustChangePassword: boolean };
type GoogleStatus = { enabled: boolean; linkedEmail: string | null };

export default function LoginPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [googleError, setGoogleError] = useState("");

  useEffect(() => {
    let active = true;
    const reason = new URLSearchParams(window.location.search).get("google");
    if (reason === "not-linked") setGoogleError(t("This Google account is not linked to a club account."));
    else if (reason === "already-linked") setGoogleError(t("This Google account already has a club account. Sign in instead."));
    else if (reason === "unverified") setGoogleError(t("Use a Google account with a verified email address."));
    else if (reason === "failed") setGoogleError(t("Google sign-in could not be completed. Try again."));
    api<GoogleStatus>("/auth/google/status").then((status) => {
      if (active) setGoogleEnabled(status.enabled);
    }).catch((cause) => {
      if (active) setGoogleError(cause instanceof ApiError ? cause.message : t("Google sign-in could not be checked."));
    });
    return () => { active = false; };
  }, [t]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await api<LoginResponse>("/auth/login", { method: "POST", body: JSON.stringify({ phone: form.get("phone"), password: form.get("password") }) });
      router.replace(result.mustChangePassword ? "/password" : "/");
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not sign in. Check your connection and try again.");
    } finally { setPending(false); }
  }

  return <main className="auth-screen auth-screen-login">
    <section className="auth-story">
      <div className="auth-story-top"><Brand /><span>{t("CLUB FUND WORKSPACE")}</span></div>
      <div className="auth-story-copy">
        <p className="auth-story-kicker">{t("MADE FOR YOUR COMMUNITY")}</p>
        <h2>{t("Every festival fund, in one calm workspace.")}</h2>
        <p>{t("Bring collections, approvals, and club finances together — with a clear view for every member.")}</p>
        <div className="auth-art" aria-hidden="true">
          <div className="auth-art-orbit auth-art-orbit-one" />
          <div className="auth-art-orbit auth-art-orbit-two" />
          <div className="auth-art-panel">
            <div className="auth-art-heading">
              <span className="auth-art-mark"><Icon name="flower" size={21} /></span>
              <span><strong>Festival workspace</strong><small>Everything in its place</small></span>
              <span className="auth-art-live"><i />Live</span>
            </div>
            <div className="auth-art-chart">
              <div className="auth-art-chart-head"><span>Collections</span><span>Approvals</span><span>Reports</span></div>
              <div className="auth-art-bars"><i /><i /><i /><i /><i /><i /><i /></div>
            </div>
            <div className="auth-art-footer"><span><i />Clear records</span><span><i />Secure access</span></div>
          </div>
        </div>
      </div>
      <p className="auth-story-footer">{t("A shared place to keep the festival moving.")}</p>
    </section>
    <section className="auth-card auth-card-login">
      <div className="auth-brand"><Brand /></div>
      <p className="auth-form-kicker">{t("MEMBER SIGN IN")}</p>
      <h1>{t("Welcome back")}</h1><p className="subtitle">{t("Sign in to your club fund workspace.")}</p>
      {error && <div className="auth-error"><Feedback tone="error">{error}</Feedback></div>}
      {googleError && <div className="auth-error"><Feedback tone="error">{googleError}</Feedback></div>}
      <form className="auth-form" onSubmit={submit}>
        <div className="field"><label htmlFor="phone">{t("Mobile number")}</label><input id="phone" name="phone" type="tel" autoComplete="username" inputMode="tel" placeholder="+91 98765 43210" required /></div>
        <div className="field"><label htmlFor="password">{t("Password")}</label><input id="password" name="password" type="password" autoComplete="current-password" minLength={8} required /></div>
        <button className="button button-full" disabled={pending}>{t(pending ? "Signing in…" : "Sign in")}</button>
      </form>
      <div className="auth-divider"><span>{t("or")}</span></div>
      <button className="google-signin-button" type="button" disabled={!googleEnabled} onClick={() => window.location.assign("/api/v1/oauth2/authorization/google")}>
          <GoogleMark />
          {t("Continue with Google")}
      </button>
      {!googleEnabled && <p className="auth-provider-note">{t("Google sign-in is not configured yet.")}</p>}
      <p className="auth-footer">{t("New to the club?")} <Link className="text-link" href="/register">{t("Request membership")}</Link></p>
      <p className="auth-security-note"><Icon name="lock" size={15} />{t("Your club account is protected.")}</p>
    </section>
  </main>;
}
