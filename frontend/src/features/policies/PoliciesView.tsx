'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Sliders,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { getApiErrorMessage } from '@/lib/api';
import { fetchWorkspacePolicy, updateWorkspacePolicy } from './policies.api';

function ToolTagEditor({
  label,
  description,
  tags,
  presets,
  badgeVariant,
  placeholder,
  onChange,
}: {
  label: string;
  description: string;
  tags: string[];
  presets: readonly string[];
  badgeVariant: 'block' | 'redact';
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = React.useState('');

  function addTag(raw: string) {
    const cleaned = raw.trim();
    if (!cleaned) return;
    if (tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...tags, cleaned]);
    setDraft('');
  }

  function removeTag(target: string) {
    onChange(tags.filter((t) => t !== target));
  }

  return (
    <div className="space-y-3 rounded-lg border border-[#27272A] bg-[#09090B] p-4">
      <div>
        <p className="text-sm font-medium text-zinc-100">{label}</p>
        <p className="mt-0.5 text-xs text-zinc-400">{description}</p>
      </div>

      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag(draft);
            }
          }}
          placeholder={placeholder}
          className="font-mono text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => addTag(draft)}
          className="shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>

      {/* Active Tags */}
      <div className="flex flex-wrap gap-1.5">
        {tags.length === 0 ? (
          <span className="text-xs text-zinc-500">No tools configured yet.</span>
        ) : (
          tags.map((tag) => (
            <Badge
              key={tag}
              variant={badgeVariant}
              className="gap-1.5 py-1 pl-2.5 pr-1.5 font-mono text-[11px]"
            >
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove ${tag}`}
                className="rounded hover:bg-black/20"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))
        )}
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="text-[11px] text-zinc-500">Quick add:</span>
        {presets.map((preset) => {
          const exists = tags.some((t) => t.toLowerCase() === preset.toLowerCase());
          return (
            <button
              key={preset}
              type="button"
              disabled={exists}
              onClick={() => addTag(preset)}
              className="rounded border border-[#27272A] bg-[#111113] px-2 py-0.5 font-mono text-[11px] text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              + {preset}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PoliciesView() {
  const queryClient = useQueryClient();

  const policyQuery = useQuery({
    queryKey: ['workspace-policy'],
    queryFn: fetchWorkspacePolicy,
  });

  const [piiRedactionEnabled, setPiiRedactionEnabled] = React.useState(true);
  const [blockPromptInjection, setBlockPromptInjection] = React.useState(true);
  const [loopDetectionLimit, setLoopDetectionLimit] = React.useState(5);
  const [maxTokensPerRequest, setMaxTokensPerRequest] = React.useState(4096);
  const [blockedTools, setBlockedTools] = React.useState<string[]>([]);
  const [hitlTools, setHitlTools] = React.useState<string[]>([]);
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    if (policyQuery.data?.policy) {
      const p = policyQuery.data.policy;
      setPiiRedactionEnabled(p.piiRedactionEnabled);
      setBlockPromptInjection(p.blockPromptInjection);
      setLoopDetectionLimit(p.loopDetectionLimit);
      setMaxTokensPerRequest(p.maxTokensPerRequest);
      setBlockedTools(p.blockedTools ?? []);
      setHitlTools(p.hitlTools ?? []);
      setHydrated(true);
    }
  }, [policyQuery.data]);

  const updateMutation = useMutation({
    mutationFn: updateWorkspacePolicy,
    onSuccess: async (res) => {
      toast.success('Guardrail policies saved and enforced immediately');
      queryClient.setQueryData(['workspace-policy'], res);
      await queryClient.invalidateQueries({ queryKey: ['workspace-policy'] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to update guardrail policy'));
    },
  });

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    updateMutation.mutate({
      piiRedactionEnabled,
      blockPromptInjection,
      loopDetectionLimit: Math.min(10, Math.max(2, loopDetectionLimit)),
      maxTokensPerRequest: Math.min(200000, Math.max(128, maxTokensPerRequest)),
      blockedTools,
      hitlTools,
    });
  }

  if (policyQuery.isLoading || !hydrated) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-7 w-52" />
          <Skeleton className="mt-2 h-4 w-80" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Policies & Guardrails
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Configure deterministic pre-flight security rules, loop ceilings, and tool firewalls.
          </p>
        </div>

        <Button
          type="submit"
          disabled={updateMutation.isPending}
          className="w-full sm:w-auto"
        >
          {updateMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving policies...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save Changes
            </>
          )}
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Core Protection Toggles */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Core Runtime Protections
            </CardTitle>
            <CardDescription>
              Evaluated synchronously before prompts reach upstream LLM providers.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-[#27272A] bg-[#09090B] p-4">
              <div>
                <p className="text-sm font-medium text-zinc-100">
                  Auto-Redact PII & Secrets
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Masks emails, credit cards, OpenAI keys (sk-...), and GitHub tokens (ghp_...)
                  before forwarding.
                </p>
              </div>
              <Switch
                checked={piiRedactionEnabled}
                onCheckedChange={setPiiRedactionEnabled}
                aria-label="Auto-Redact PII & Secrets"
              />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-[#27272A] bg-[#09090B] p-4">
              <div>
                <p className="text-sm font-medium text-zinc-100">
                  Block Prompt Injection
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Rejects jailbreaks and system-prompt overrides (risk score ≥ 0.80) with HTTP
                  403.
                </p>
              </div>
              <Switch
                checked={blockPromptInjection}
                onCheckedChange={setBlockPromptInjection}
                aria-label="Block Prompt Injection"
              />
            </div>
          </CardContent>
        </Card>

        {/* Thresholds & FinOps Limits */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-violet-400" />
              Loop & Budget Ceilings
            </CardTitle>
            <CardDescription>
              Prevent runaway autonomous agent loops and oversized token requests.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2 rounded-lg border border-[#27272A] bg-[#09090B] p-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="loopDetectionLimit"
                  className="text-sm font-medium text-zinc-100"
                >
                  Infinite Loop Detection Threshold
                </label>
                <span className="rounded border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 font-mono text-xs text-violet-300">
                  {loopDetectionLimit} identical calls
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Blocks repeated identical tool calls within the same session (2–10).
              </p>
              <div className="flex items-center gap-3 pt-1">
                <input
                  type="range"
                  min={2}
                  max={10}
                  step={1}
                  value={loopDetectionLimit}
                  onChange={(e) => setLoopDetectionLimit(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-violet-500"
                />
                <Input
                  id="loopDetectionLimit"
                  type="number"
                  min={2}
                  max={10}
                  value={loopDetectionLimit}
                  onChange={(e) => setLoopDetectionLimit(Number(e.target.value))}
                  className="w-20 font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-[#27272A] bg-[#09090B] p-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="maxTokensPerRequest"
                  className="text-sm font-medium text-zinc-100"
                >
                  Max Tokens per Request
                </label>
                <span className="font-mono text-xs text-zinc-300">
                  {maxTokensPerRequest.toLocaleString()} tokens
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Caps <code className="font-mono text-zinc-300">max_tokens</code> on outgoing
                completions to prevent spend spikes.
              </p>
              <div className="flex items-center gap-3 pt-1">
                <input
                  type="range"
                  min={256}
                  max={32768}
                  step={256}
                  value={Math.min(32768, maxTokensPerRequest)}
                  onChange={(e) => setMaxTokensPerRequest(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-emerald-500"
                />
                <Input
                  id="maxTokensPerRequest"
                  type="number"
                  min={128}
                  max={200000}
                  value={maxTokensPerRequest}
                  onChange={(e) => setMaxTokensPerRequest(Number(e.target.value))}
                  className="w-28 font-mono text-xs"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tool-Call Firewall Tag Inputs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-amber-400" />
            Tool-Call Firewall
          </CardTitle>
          <CardDescription>
            Control which agent function calls are blocked outright or paused for Human-in-the-Loop
            approval.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-2">
          <ToolTagEditor
            label="Blocked Tools"
            description="Tool names immediately rejected with HTTP 403."
            tags={blockedTools}
            presets={['delete_user', 'drop_table', 'exec_shell', 'wipe_database']}
            badgeVariant="block"
            placeholder="e.g. delete_user"
            onChange={setBlockedTools}
          />

          <ToolTagEditor
            label="Human-in-the-Loop (HITL) Tools"
            description="Sensitive tools paused with HTTP 202 until an operator approves."
            tags={hitlTools}
            presets={['issue_refund', 'send_email', 'wire_transfer', 'rotate_secret']}
            badgeVariant="redact"
            placeholder="e.g. issue_refund"
            onChange={setHitlTools}
          />
        </CardContent>
      </Card>
    </form>
  );
}
