"use client";

// Email + password sign in / sign up for owners (builder). Renders children once signed in.
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export function AuthGate({ children, title = "sendu.menu" }: { children: (s: Session) => React.ReactNode; title?: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!supabase) return <p className="p-8">Supabase isn&apos;t configured.</p>;
  if (!ready) return <main className="min-h-screen bg-neutral-100" />;
  if (!session) return <SignInForm title={title} />;
  return <>{children(session)}</>;
}

function SignInForm({ title }: { title: string }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const fn = mode === "in"
      ? supabase!.auth.signInWithPassword({ email: email.trim(), password })
      : supabase!.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/builder` } });
    const { data, error } = await fn;
    setBusy(false);
    if (error) return setMsg({ ok: false, text: friendly(error.message) });
    if (mode === "up" && !data.session) setMsg({ ok: true, text: "Check your email to confirm your account, then sign in." });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-100 p-6 text-neutral-900">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-neutral-700">
            {mode === "in" ? "Sign in to build and publish your menu." : "Free: build your menu, pick a look, print it."}
          </p>
        </div>
        {msg && <p className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <label className="block">
          <span className="text-sm font-semibold text-neutral-900">Email</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-400 bg-white p-3 text-neutral-900 placeholder:text-neutral-500 focus:border-neutral-900 focus:outline-none focus:ring-2 focus:ring-pink-600/30" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-neutral-900">Password <span className="font-normal text-neutral-600">(8+ characters)</span></span>
          <span className="relative mt-1 block">
            <input type={showPw ? "text" : "password"} required minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"}
              value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-neutral-400 bg-white p-3 pr-20 text-neutral-900 focus:border-neutral-900 focus:outline-none focus:ring-2 focus:ring-pink-600/30" />
            <button type="button" onClick={() => setShowPw((v) => !v)} aria-pressed={showPw}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-1 my-1 rounded-md px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-100">
              {showPw ? "Hide" : "Show"}
            </button>
          </span>
        </label>
        <button disabled={busy} className="w-full rounded-lg bg-pink-600 py-3 font-bold text-white disabled:opacity-50">
          {busy ? "…" : mode === "in" ? "Sign in" : "Create free account"}
        </button>
        <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="w-full text-sm font-medium text-neutral-800 underline underline-offset-4">
          {mode === "in" ? "New here? Create a free account" : "Have an account? Sign in"}
        </button>
      </form>
    </main>
  );
}

/** Supabase's auth errors, in words an owner can act on. */
function friendly(m: string): string {
  const s = m.toLowerCase();
  if (s.includes("invalid login")) return "That email and password don't match. Check them, or create a free account.";
  if (s.includes("already registered")) return "There's already an account with that email. Sign in instead.";
  if (s.includes("email not confirmed")) return "Confirm your email first: open the link we sent you, then sign in.";
  if (s.includes("signups not allowed") || s.includes("signup is disabled")) return "New sign-ups are turned off right now. Contact sendu.menu.";
  if (s.includes("rate limit")) return "Too many tries. Wait a minute and try again.";
  if (s.includes("password")) return m;
  if (s.includes("api key") || s.includes("fetch")) return "We couldn't reach sendu.menu. Try again in a minute.";
  return m;
}
