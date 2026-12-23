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
    if (error) return setMsg({ ok: false, text: error.message });
    if (mode === "up" && !data.session) setMsg({ ok: true, text: "Check your email to confirm your account, then sign in." });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-100 p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-sm text-neutral-500">
            {mode === "in" ? "Sign in to build and publish your menu." : "Free: build your menu, pick a look, print it."}
          </p>
        </div>
        {msg && <p className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <input type="email" required autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-neutral-200 p-3" />
        <input type="password" required minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"}
          placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border border-neutral-200 p-3" />
        <button disabled={busy} className="w-full rounded-lg bg-pink-600 py-3 font-bold text-white disabled:opacity-50">
          {busy ? "…" : mode === "in" ? "Sign in" : "Create free account"}
        </button>
        <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="w-full text-sm text-neutral-600">
          {mode === "in" ? "New here? Create a free account" : "Have an account? Sign in"}
        </button>
      </form>
    </main>
  );
}
