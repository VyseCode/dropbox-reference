"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { Button, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/Toasts";
import { LogoMark } from "@/components/icons";

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "register") {
        await api.post("/api/auth/register", { email: email.trim(), name: name.trim(), password });
        toast("Account created — welcome to Boxdrop");
      } else {
        await api.post("/api/auth/login", { email: email.trim(), password });
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally { setBusy(false); }
  };

  const fillDemo = () => {
    setMode("login");
    setEmail("demo@example.test");
    setPassword("Demo1234!");
    setError("");
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg-app px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoMark size={44} />
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-text-primary">Boxdrop</h1>
          <p className="mt-1 text-sm text-text-secondary">Your files, shared simply. (Fictional demo — files are simulated.)</p>
        </div>

        <div className="rounded-lg border border-border-subtle bg-bg-panel p-6 shadow-menu">
          <div className="mb-5 grid grid-cols-2 rounded-md bg-bg-hover p-1" role="tablist" aria-label="Sign in or create account">
            <button role="tab" aria-selected={mode === "login"} onClick={() => { setMode("login"); setError(""); }} className={`rounded px-3 py-2 text-sm font-medium transition-colors ${mode === "login" ? "bg-bg-panel text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"}`}>Log in</button>
            <button role="tab" aria-selected={mode === "register"} onClick={() => { setMode("register"); setError(""); }} className={`rounded px-3 py-2 text-sm font-medium transition-colors ${mode === "register" ? "bg-bg-panel text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"}`}>Create account</button>
          </div>

          <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
            {mode === "register" ? (
              <Input label="Full name" name="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Alex Rivera" required />
            ) : null}
            <Input label="Email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.test" required />
            <Input label="Password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} placeholder={mode === "register" ? "At least 8 characters" : "Your password"} required />
            {error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
            <Button type="submit" loading={busy} className="w-full" size="lg">
              {mode === "register" ? "Create account" : "Log in"}
            </Button>
          </form>

          <div className="mt-4 border-t border-border-subtle pt-4">
            <Button variant="secondary" className="w-full" onClick={fillDemo}>Use demo account</Button>
            <p className="mt-2 text-center text-xs text-text-muted">demo@example.test · Demo1234! — seeded with folders, files, and shares.</p>
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-text-muted">
          Boxdrop is an independent reference implementation inspired by Dropbox, not affiliated with Dropbox, Inc. All data is fictional.
        </p>
      </div>
    </div>
  );
}
