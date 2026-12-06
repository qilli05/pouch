"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setLoading(false);
      if (error) return setError(error.message);
      router.push("/dashboard");
      router.refresh();
    } else {
      const { error } = await supabase.auth.signUp({ email, password });
      setLoading(false);
      if (error) return setError(error.message);
      setNotice("Check your email to confirm the account, then sign in.");
      setMode("in");
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <p className="font-display text-sm text-ink2 mb-1">Ledger</p>
        <h1 className="font-display text-3xl mb-8">
          {mode === "in" ? "Welcome back" : "Start a ledger"}
        </h1>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm text-ink2 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-transparent border-b border-line pb-2 outline-none focus:border-sage2"
            />
          </div>
          <div>
            <label className="block text-sm text-ink2 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-transparent border-b border-line pb-2 outline-none focus:border-sage2"
            />
          </div>

          {error && <p className="text-sm text-rust">{error}</p>}
          {notice && <p className="text-sm text-sage2">{notice}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-ink text-oat rounded-sm py-3 mt-2 disabled:opacity-50"
          >
            {mode === "in" ? "Sign in" : "Create account"}
          </button>
        </form>

        <button
          onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); setNotice(null); }}
          className="text-sm text-ink2 mt-6 underline"
        >
          {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </div>
    </main>
  );
}
