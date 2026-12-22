'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Shield, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#09090B] px-4 py-12">
      <div className="mb-8 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#27272A] bg-[#111113]">
          <Shield className="h-5 w-5 text-emerald-400" />
        </div>
        <div>
          <p className="text-base font-semibold tracking-tight text-zinc-50">AegisTrace</p>
          <p className="font-mono text-[11px] text-zinc-500">AI Gateway & Guardrails</p>
        </div>
      </div>

      <Card className="w-full max-w-md border-[#27272A] bg-[#111113]">
        <CardHeader className="space-y-1">
          <CardTitle className="text-lg">Create your AegisTrace workspace</CardTitle>
          <CardDescription>
            Automatically provisions a dedicated Gateway URL, API key, and guardrail policy.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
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
                required
              />
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Provisioning workspace...
                </>
              ) : (
                'Create workspace'
              )}
            </Button>

            <p className="text-center text-xs text-zinc-400">
              Already have an account?{' '}
              <Link href="/login" className="font-medium text-zinc-100 hover:underline">
                Sign in
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
