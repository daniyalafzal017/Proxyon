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
    <div className="grid min-h-screen w-full bg-[#09090B] lg:grid-cols-2">
      {/* Left Brand & Onboarding Panel */}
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
            Provision your dedicated AI Gateway in seconds.
          </h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Creating a workspace automatically generates a unique gateway endpoint, a SHA-256
            hashed proxy API key, and active PII/injection guardrails.
          </p>

          <div className="rounded-xl border border-[#27272A] bg-[#111113]/90 p-4 font-mono text-xs text-zinc-300">
            <p className="mb-2 text-[10px] uppercase tracking-wider text-zinc-500">
              1-line SDK integration
            </p>
            <pre className="overflow-x-auto leading-relaxed text-emerald-300">
{`const openai = new OpenAI({
  baseURL: "https://api.aegistrace/v1/gateway/ag_...",
});`}
            </pre>
          </div>
        </div>

        <div className="relative flex items-center gap-2 font-mono text-xs text-zinc-500">
          <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
          Zero plaintext API keys stored at rest
        </div>
      </div>

      {/* Right Signup Form */}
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
              Create your workspace
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              Get your live Gateway URL, API key, and guardrail policy immediately.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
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

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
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

          <p className="text-center text-xs text-zinc-400">
            Already have a workspace?{' '}
            <Link href="/login" className="font-medium text-emerald-400 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
