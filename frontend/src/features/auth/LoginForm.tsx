'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, Loader2, Lock, Shield, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/api';
import { useAuth } from './auth.context';

const loginFormSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function LoginForm() {
  const router = useRouter();
  const { login, isAuthenticated } = useAuth();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = loginFormSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid credentials');
      return;
    }

    setSubmitting(true);
    try {
      await login(parsed.data);
      toast.success('Signed in to AegisTrace');
      router.replace('/dashboard');
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Invalid email or password');
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen w-full bg-[#09090B] lg:grid-cols-2">
      {/* Left Brand & Value Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-[#27272A] bg-[#0C0C0E] p-12 lg:flex">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_20%_15%,rgba(16,185,129,0.14),transparent_65%)]" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10">
            <Shield className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-zinc-50">AegisTrace</p>
            <p className="font-mono text-[11px] text-zinc-500">AI Gateway &amp; Guardrails</p>
          </div>
        </div>

        <div className="relative max-w-lg space-y-6">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-50">
            Runtime security and observability for production AI agents.
          </h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Intercept prompt injections, redact PII and leaked API keys, block destructive tool
            calls, and track real-time LLM spend with a single baseURL change.
          </p>

          <div className="grid gap-3 pt-2">
            <div className="flex items-start gap-3 rounded-xl border border-[#27272A] bg-[#111113]/80 p-3.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <p className="text-xs font-semibold text-zinc-100">Deterministic Guardrails</p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Sub-20ms pre-flight protection against jailbreaks, secret leaks, and SQL tool abuse.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-[#27272A] bg-[#111113]/80 p-3.5">
              <Activity className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <div>
                <p className="text-xs font-semibold text-zinc-100">Live Traces &amp; AI Advisor</p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Side-by-side redaction diffs, tool-call inspectors, and instant remediation snippets.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative font-mono text-xs text-zinc-600">
          Powered by Neon Lakebase Postgres
        </p>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex flex-col items-center justify-center px-6 py-12 lg:px-16">
        <div className="w-full max-w-md space-y-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10">
              <Shield className="h-5 w-5 text-emerald-400" />
            </div>
            <span className="text-base font-semibold text-zinc-50">AegisTrace</span>
          </div>

          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
              Welcome back
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              Sign in to access your gateway control plane and live traces.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-medium text-zinc-300">
                Work email
              </label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="text-xs font-medium text-zinc-300">
                Password
              </label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10"
                required
              />
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  Sign in
                </>
              )}
            </Button>
          </form>

          <p className="text-center text-xs text-zinc-400">
            New to AegisTrace?{' '}
            <Link href="/signup" className="font-medium text-emerald-400 hover:underline">
              Create your workspace
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
