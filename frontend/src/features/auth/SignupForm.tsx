'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, Shield, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getApiErrorMessage } from '@/lib/api';
import { useAuth } from './auth.context';

const signupFormSchema = z.object({
  workspaceName: z.string().trim().min(1, 'Workspace name is required').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export function SignupForm() {
  const router = useRouter();
  const { signup, isAuthenticated } = useAuth();
  const [workspaceName, setWorkspaceName] = React.useState('Production Gateway');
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

    const parsed = signupFormSchema.safeParse({ workspaceName, email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check your input');
      return;
    }

    setSubmitting(true);
    try {
      await signup(parsed.data);
      toast.success('Workspace provisioned with a unique Gateway ID & API key');
      router.replace('/dashboard/connect');
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Unable to create account');
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#09090B] px-6 py-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(16,185,129,0.12),transparent_65%)]" />

      <div className="relative grid w-full max-w-5xl items-center gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Left Brand & Onboarding Summary */}
        <div className="hidden space-y-6 lg:col-span-6 lg:block">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 shadow-[0_0_24px_-6px_rgba(16,185,129,0.5)]">
              <Shield className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight text-zinc-50">Proxyon</p>
              <p className="font-mono text-[11px] text-zinc-500">AI Gateway &amp; Guardrails</p>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-zinc-50">
              Provision your dedicated AI Gateway in seconds.
            </h1>
            <p className="text-sm leading-relaxed text-zinc-400">
              Creating a workspace automatically generates a unique gateway endpoint, a SHA-256
              hashed proxy API key, and active PII &amp; injection guardrails.
            </p>
          </div>

          <div className="rounded-xl border border-[#27272A] bg-[#111113]/90 p-4 font-mono text-xs text-zinc-300">
            <p className="mb-2 text-[10px] uppercase tracking-wider text-zinc-500">
              1-line SDK integration
            </p>
            <pre className="overflow-x-auto leading-relaxed text-emerald-300">
{`const openai = new OpenAI({
  baseURL: "https://proxyon.up.railway.app/api/v1/gateway/px_.../v1",
});`}
            </pre>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs text-zinc-500">
            <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
            Zero plaintext API keys stored at rest
          </div>
        </div>

        {/* Right Signup Card */}
        <div className="lg:col-span-6">
          <div className="mx-auto w-full max-w-md rounded-2xl border border-[#27272A] bg-[#111113]/95 p-7 shadow-[0_1px_0_0_rgba(255,255,255,0.03)_inset,0_20px_50px_-15px_rgba(0,0,0,0.8)] sm:p-8">
            <div className="mb-6 flex items-center gap-2.5 lg:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                <Shield className="h-5 w-5 text-emerald-400" />
              </div>
              <span className="text-base font-semibold text-zinc-50">Proxyon</span>
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
                Create your workspace
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Get your live Proxyon Gateway URL, API key, and guardrail policy immediately.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="workspaceName" className="text-xs font-medium text-zinc-300">
                  Workspace name
                </label>
                <Input
                  id="workspaceName"
                  type="text"
                  placeholder="Production Gateway"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  className="h-10"
                  required
                />
              </div>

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
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10"
                  required
                />
              </div>

              <Button type="submit" size="lg" className="mt-2 w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Provisioning workspace...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Create workspace
                  </>
                )}
              </Button>
            </form>

            <p className="mt-6 text-center text-xs text-zinc-400">
              Already have a workspace?{' '}
              <Link href="/login" className="font-medium text-emerald-400 hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
