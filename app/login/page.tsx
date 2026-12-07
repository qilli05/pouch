
"use client";

import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";

type AuthMode = "in" | "up";

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [mode, setMode] = useState<AuthMode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const isLogin = mode === "in";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading) return;

    setError(null);
    setNotice(null);
    setLoading(true);

    let shouldRedirect = false;

    try {
      if (isLogin) {
        const { error: authError } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });

        if (authError) {
          setError(authError.message);
          return;
        }

        shouldRedirect = true;
        setRedirecting(true);
        setNotice("Login successful. Taking you to your dashboard...");

        await new Promise((resolve) => window.setTimeout(resolve, 800));

        router.replace("/dashboard");
        return;
      }

      const { data, error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError(authError.message);
        return;
      }

      if (data.session) {
        shouldRedirect = true;
        setRedirecting(true);
        setNotice("Account created. Signing you in...");

        await new Promise((resolve) => window.setTimeout(resolve, 800));

        router.replace("/dashboard");
        return;
      }

      setMode("in");
      setPassword("");
      setNotice(
        "Account created. Check your email to confirm your account before signing in."
      );
    } catch (err) {
      console.error("Authentication failed:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      if (!shouldRedirect) {
        setLoading(false);
        setRedirecting(false);
      }
    }
  }

  function switchMode() {
    if (loading) return;

    setMode((current) => (current === "in" ? "up" : "in"));
    setError(null);
    setNotice(null);
    setPassword("");
  }

  const inputClass =
    "w-full rounded-xl border border-line bg-surface px-4 py-3.5 text-sm text-ink outline-none transition placeholder:text-ink2/50 hover:border-ink2/40 focus:border-sage2 focus:ring-2 focus:ring-sage2/10 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#111713] px-4 py-10 text-ink sm:px-6">
      <div className="w-full max-w-md">
        {/* Brand */}
        <div className="mb-8 flex items-center justify-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-black">
            <span className="text-2xl font-bold text-oat">p</span>
          </div>

          <div>
            <p className="text-xl font-bold tracking-tight text-black">
              pouch
            </p>
            <p className="text-xs font-medium text-black">
              Your money, organised.
            </p>
          </div>
        </div>

        {/* Authentication card */}
        <div className="rounded-3xl border border-line/70 bg-surfaceRaised p-6 shadow-2xl shadow-black/20 sm:p-9">
          {/* Heading */}
          <div className="mb-8">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-ink2">
              {isLogin ? "Welcome back" : "Get started"}
            </p>

            <h1 className="text-3xl font-bold tracking-tight text-ink">
              {isLogin ? "Sign in to Pouch." : "Create your account."}
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-ink2">
              {isLogin
                ? "Your finances are waiting. Sign in to continue."
                : "Start organising your money, one step at a time."}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={submit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-xs font-bold text-ink2"
              >
                Email address
              </label>

              <input
                id="email"
                type="email"
                name="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                disabled={loading}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-xs font-bold text-ink2"
              >
                Password
              </label>

              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete={
                    isLogin ? "current-password" : "new-password"
                  }
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  disabled={loading}
                  className={`${inputClass} pr-20`}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  disabled={loading}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-ink2 transition hover:text-ink disabled:opacity-40"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[#B96C58]/20 bg-[#B96C58]/10 px-4 py-3 text-xs leading-relaxed text-[#B96C58]"
              >
                {error}
              </div>
            )}

            {/* Notice */}
            {notice && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 rounded-xl border border-sage2/20 bg-sage2/10 px-4 py-3 text-xs leading-relaxed text-sage2"
              >
                {redirecting && (
                  <svg
                    className="mt-0.5 shrink-0 animate-spin"
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="9"
                      stroke="currentColor"
                      strokeWidth="3"
                      opacity="0.25"
                    />
                    <path
                      d="M21 12a9 9 0 0 0-9-9"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                )}

                <p>{notice}</p>
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-3.5 text-sm font-bold text-oat transition hover:bg-ink/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage2 focus-visible:ring-offset-2 focus-visible:ring-offset-surfaceRaised disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <svg
                    className="animate-spin"
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      cx="12"
                      cy="12"
                      r="9"
                      stroke="currentColor"
                      strokeWidth="3"
                      opacity="0.25"
                    />
                    <path
                      d="M21 12a9 9 0 0 0-9-9"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>

                  <span>
                    {redirecting
                      ? "Signing you in..."
                      : isLogin
                        ? "Signing in..."
                        : "Creating account..."}
                  </span>
                </>
              ) : (
                <span>
                  {isLogin ? "Sign in" : "Create account"}
                </span>
              )}
            </button>
          </form>

          {/* Switch mode */}
          <div className="mt-7 border-t border-line pt-6 text-center">
            <p className="text-xs text-ink2">
              {isLogin
                ? "Don't have a Pouch account?"
                : "Already have an account?"}
            </p>

            <button
              type="button"
              onClick={switchMode}
              disabled={loading}
              className="mt-2 text-xs font-bold text-ink underline decoration-ink2/40 underline-offset-4 transition hover:text-sage2 disabled:opacity-40"
            >
              {isLogin ? "Create an account" : "Sign in instead"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
