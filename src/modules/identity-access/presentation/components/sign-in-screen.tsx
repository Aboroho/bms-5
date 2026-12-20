"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { authClient } from "@/modules/identity-access/infrastructure/auth-client";

export function SignInScreen({ setupIssue }: { setupIssue?: string | null }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (setupIssue || submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        callbackURL: "/",
        rememberMe: true,
      });
      if (result.error) {
        setError(result.error.message || "Email or password was not accepted.");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Sign-in is temporarily unavailable. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-ambient auth-ambient-one" />
      <div className="auth-ambient auth-ambient-two" />
      <div className="auth-shell">
        <header className="auth-brand">
          <div className="brand-mark">
            <span>b</span>
            <i />
          </div>
          <div>
            <strong>boroho</strong>
            <small>BUSINESS SUITE</small>
          </div>
          <span className="auth-brand-divider" />
          <span className="auth-brand-caption">Retail operations, in one place</span>
        </header>

        <section className="auth-card" aria-labelledby="signin-title">
          <div className="auth-card-topline">
            <span>
              <LockKeyhole size={13} /> SECURE WORKSPACE
            </span>
            <i>
              <ShieldCheck size={14} /> Protected access
            </i>
          </div>
          <div className="auth-intro-icon">
            <KeyRound size={21} />
          </div>
          <p className="auth-eyebrow">WELCOME BACK</p>
          <h1 id="signin-title">Sign in to Boroho</h1>
          <p className="auth-description">
            Use the account provisioned for you by your business administrator.
          </p>

          {setupIssue ? (
            <div className="auth-setup-alert" role="status">
              <strong>Authentication setup required</strong>
              <p>
                {setupIssue} Configure the server environment and run the database bootstrap before
                signing in.
              </p>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submit}>
              <label className="auth-field">
                <span>Work email</span>
                <input
                  autoComplete="username"
                  autoCapitalize="none"
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@business.com"
                  required
                  maxLength={254}
                  disabled={submitting}
                />
              </label>
              <label className="auth-field">
                <span>Password</span>
                <div className="auth-password-wrap">
                  <input
                    autoComplete="current-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    required
                    maxLength={128}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((value) => !value)}
                    disabled={submitting}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}
              <button className="auth-submit" type="submit" disabled={submitting}>
                {submitting ? (
                  <span className="auth-spinner" />
                ) : (
                  <>
                    Sign in securely <ArrowRight size={17} />
                  </>
                )}
              </button>
            </form>
          )}

          <div className="auth-footnote">
            <ShieldCheck size={15} />
            <span>
              New accounts and role changes are managed by an administrator. Self-registration is
              disabled.
            </span>
          </div>
        </section>
        <footer className="auth-footer">
          <span>© {new Date().getFullYear()} Boroho Business Suite</span>
          <span>
            <i /> Private business workspace
          </span>
        </footer>
      </div>
    </main>
  );
}
