'use client';

import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  Terminal,
  Zap,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  regenerateApiKeyRequest,
  updateWorkspaceRequest,
} from '@/features/auth/auth.api';
import { useAuth } from '@/features/auth/auth.context';
import { api, API_BASE_URL, getApiErrorMessage } from '@/lib/api';
import { matchProviderPreset, PROVIDER_PRESETS } from './providers';

interface PingResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  traceId: string | null;
  verdict: string | null;
  message: string;
}

function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = React.useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success('Copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Clipboard access denied');
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          {label}
        </>
      )}
    </Button>
  );
}

export function ConnectGatewayView() {
  const queryClient = useQueryClient();
  const { activeWorkspace, lastCreatedApiKey, refreshMe } = useAuth();

  const [revealedKey, setRevealedKey] = React.useState<string | null>(lastCreatedApiKey);
  const [showPlainKey, setShowPlainKey] = React.useState<boolean>(Boolean(lastCreatedApiKey));
  const [upstreamBaseUrl, setUpstreamBaseUrl] = React.useState(
    activeWorkspace?.upstreamBaseUrl ?? 'https://api.openai.com/v1',
  );
  const [testModel, setTestModel] = React.useState('gpt-4o-mini');
  const [upstreamApiKey, setUpstreamApiKey] = React.useState('');
  const [pingResult, setPingResult] = React.useState<PingResult | null>(null);

  React.useEffect(() => {
    if (lastCreatedApiKey) {
      setRevealedKey(lastCreatedApiKey);
      setShowPlainKey(true);
    }
  }, [lastCreatedApiKey]);

  React.useEffect(() => {
    if (activeWorkspace?.upstreamBaseUrl) {
      setUpstreamBaseUrl(activeWorkspace.upstreamBaseUrl);
      const matched = matchProviderPreset(activeWorkspace.upstreamBaseUrl);
      if (matched) {
        setTestModel(matched.defaultModel);
      }
    }
  }, [activeWorkspace?.upstreamBaseUrl]);

  const activePreset = matchProviderPreset(upstreamBaseUrl);
  const gatewayId = activeWorkspace?.gatewayId ?? 'px_your_gateway_id';
  const liveBaseUrl = `${API_BASE_URL}/api/v1/gateway/${gatewayId}/v1`;
  const displayKeyForSnippet = revealedKey ?? 'proxyon_live_YOUR_WORKSPACE_KEY';
  const envVarName = activePreset?.envVarName ?? 'LLM_API_KEY';

  const saveProviderMutation = useMutation({
    mutationFn: () =>
      updateWorkspaceRequest({
        workspaceId: activeWorkspace?.id,
        upstreamBaseUrl: upstreamBaseUrl.trim(),
      }),
    onSuccess: async () => {
      await refreshMe();
      toast.success('Default upstream provider saved to workspace');
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save upstream provider URL'));
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: () => regenerateApiKeyRequest(activeWorkspace?.id),
    onSuccess: (res) => {
      setRevealedKey(res.apiKey);
      setShowPlainKey(true);
      toast.success('Generated new workspace API key. Copy it now — it is shown once.');
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to regenerate API key'));
    },
  });

  const testPingMutation = useMutation({
    mutationFn: async (): Promise<PingResult> => {
      const started = performance.now();
      const headers: Record<string, string> = {};
      if (revealedKey) {
        headers['x-proxyon-api-key'] = revealedKey;
      }
      if (upstreamApiKey.trim()) {
        headers['x-upstream-api-key'] = upstreamApiKey.trim();
      }
      if (upstreamBaseUrl.trim()) {
        headers['x-upstream-base-url'] = upstreamBaseUrl.trim();
      }

      const response = await api.post(
        `/api/v1/gateway/${gatewayId}/v1/chat/completions`,
        {
          model: testModel.trim() || 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: 'Reply with OK to confirm live Proxyon gateway connectivity.',
            },
          ],
          max_tokens: 16,
          session_id: 'connect-gateway-ping',
        },
        { headers },
      );

      const latencyMs = Math.round(performance.now() - started);
      const traceId = (response.headers['x-proxyon-trace-id'] as string | undefined) ?? null;
      const verdict = (response.headers['x-proxyon-verdict'] as string | undefined) ?? 'allow';

      return {
        ok: true,
        status: response.status,
        latencyMs,
        traceId,
        verdict,
        message: `Live ${activePreset?.name ?? 'upstream'} response received through Proxyon and persisted.`,
      };
    },
    onSuccess: async (result) => {
      setPingResult(result);
      toast.success(`Live gateway connection succeeded in ${result.latencyMs}ms`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['traces'] }),
        queryClient.invalidateQueries({ queryKey: ['overview-metrics'] }),
      ]);
    },
    onError: (err) => {
      const msg = getApiErrorMessage(
        err,
        'Paste any valid provider API key (OpenAI, OpenRouter, Gemini, Anthropic, Groq, etc.) to test.',
      );
      setPingResult({
        ok: false,
        status: 400,
        latencyMs: 0,
        traceId: null,
        verdict: null,
        message: msg,
      });
      toast.error(msg);
    },
  });

  const snippets = React.useMemo(
    () => ({
      node: `import OpenAI from "openai";

// Works with OpenAI, OpenRouter, Gemini, Anthropic, Groq, DeepSeek, Ollama, or any OpenAI-compatible provider
const client = new OpenAI({
  apiKey: process.env.${envVarName}, // Sent automatically as Authorization: Bearer
  baseURL: "${liveBaseUrl}",
  defaultHeaders: {
    "x-proxyon-api-key": "${displayKeyForSnippet}",
    "x-upstream-base-url": "${upstreamBaseUrl}",
  },
});

const completion = await client.chat.completions.create({
  model: "${testModel}",
  messages: [{ role: "user", content: "Summarize Q4 latency metrics." }],
});`,
      python: `import os
from openai import OpenAI

client = OpenAI(
    api_key=os.environ["${envVarName}"],
    base_url="${liveBaseUrl}",
    default_headers={
        "x-proxyon-api-key": "${displayKeyForSnippet}",
        "x-upstream-base-url": "${upstreamBaseUrl}",
    },
)

response = client.chat.completions.create(
    model="${testModel}",
    messages=[{"role": "user", "content": "Summarize Q4 latency metrics."}],
)
print(response.choices[0].message.content)`,
      langchain: `import { ChatOpenAI } from "@langchain/openai";

const llm = new ChatOpenAI({
  model: "${testModel}",
  apiKey: process.env.${envVarName},
  configuration: {
    baseURL: "${liveBaseUrl}",
    defaultHeaders: {
      "x-proxyon-api-key": "${displayKeyForSnippet}",
      "x-upstream-base-url": "${upstreamBaseUrl}",
    },
  },
});

const res = await llm.invoke("Summarize recent support tickets.");`,
      curl: `curl -X POST "${liveBaseUrl}/chat/completions" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer $${envVarName}" \\
  -H "x-proxyon-api-key: ${displayKeyForSnippet}" \\
  -H "x-upstream-base-url: ${upstreamBaseUrl}" \\
  -H "x-session-id: prod-session-01" \\
  -d '{
    "model": "${testModel}",
    "messages": [
      { "role": "user", "content": "Hello Proxyon!" }
    ]
  }'`,
    }),
    [liveBaseUrl, displayKeyForSnippet, upstreamBaseUrl, testModel, envVarName],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
          Connect Gateway
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Connect any provider — OpenAI, OpenRouter, Gemini, Anthropic, Groq, DeepSeek, Together,
          or any custom OpenAI-compatible URL — with zero key limits.
        </p>
      </div>

      {/* Upstream Provider & Base URL Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-emerald-400" />
                Upstream LLM Provider (Any Provider Supported)
              </CardTitle>
              <CardDescription className="mt-1">
                Select a preset or paste any custom OpenAI-compatible base URL. You can also
                override per request with <code className="font-mono text-zinc-300">x-upstream-base-url</code>.
              </CardDescription>
            </div>
            <Badge variant="allow" className="font-mono text-[10px]">
              {activePreset?.name ?? 'Custom Provider'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {PROVIDER_PRESETS.map((preset) => {
              const selected =
                upstreamBaseUrl.trim().replace(/\/+$/, '').toLowerCase() ===
                preset.baseUrl.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setUpstreamBaseUrl(preset.baseUrl);
                    setTestModel(preset.defaultModel);
                  }}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                    selected
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-[#27272A] bg-[#09090B] text-zinc-400 hover:border-zinc-600 hover:text-zinc-100'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={upstreamBaseUrl}
              onChange={(e) => setUpstreamBaseUrl(e.target.value)}
              placeholder="https://openrouter.ai/api/v1"
              className="flex-1 font-mono text-xs"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => saveProviderMutation.mutate()}
              disabled={saveProviderMutation.isPending || !upstreamBaseUrl.trim()}
              className="shrink-0"
            >
              {saveProviderMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Default Provider
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Top Grid: Base URL + Live Test & API Key */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Live Gateway Base URL</CardTitle>
                <CardDescription className="mt-1">
                  Drop-in endpoint scoped to your workspace.
                </CardDescription>
              </div>
              <Badge variant="allow" className="font-mono text-[10px]">
                ACTIVE
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex-1 overflow-x-auto rounded-lg border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-emerald-300">
                {liveBaseUrl}
              </div>
              <CopyButton value={liveBaseUrl} label="Copy URL" />
            </div>

            <div className="space-y-3 rounded-xl border border-[#27272A] bg-[#09090B] p-4">
              <p className="text-xs font-medium text-zinc-200">
                Live Upstream Connectivity Test (Any Key &amp; Model)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  value={testModel}
                  onChange={(e) => setTestModel(e.target.value)}
                  placeholder="Model ID (e.g. openai/gpt-4o-mini)"
                  className="font-mono text-xs"
                />
                <Input
                  type="password"
                  value={upstreamApiKey}
                  onChange={(e) => setUpstreamApiKey(e.target.value)}
                  placeholder={activePreset?.keyPlaceholder ?? 'Any provider API key...'}
                  className="font-mono text-xs"
                />
              </div>
              <Button
                type="button"
                onClick={() => testPingMutation.mutate()}
                disabled={testPingMutation.isPending || !activeWorkspace}
                className="w-full"
              >
                {testPingMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Testing live connection...
                  </>
                ) : (
                  <>
                    <Zap className="h-4 w-4" />
                    Test Connection
                  </>
                )}
              </Button>

              {pingResult && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    pingResult.ok
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{pingResult.message}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono">
                    <Badge variant={pingResult.ok ? 'allow' : 'block'}>
                      HTTP {pingResult.status}
                    </Badge>
                    {pingResult.ok && <span>{pingResult.latencyMs}ms</span>}
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-zinc-400" />
              Workspace Proxy API Key
            </CardTitle>
            <CardDescription>
              Hashed with SHA-256 at rest. Regenerating invalidates the previous key immediately.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center justify-between overflow-x-auto rounded-lg border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-zinc-200">
                <span className="truncate">
                  {revealedKey && showPlainKey
                    ? revealedKey
                    : 'proxyon_live_••••••••••••••••••••••••••••••••••••••••'}
                </span>
                {revealedKey && (
                  <button
                    type="button"
                    onClick={() => setShowPlainKey((prev) => !prev)}
                    className="ml-2 text-zinc-400 hover:text-zinc-100"
                    aria-label="Toggle API key visibility"
                  >
                    {showPlainKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {revealedKey && <CopyButton value={revealedKey} label="Copy Key" />}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => regenerateMutation.mutate()}
                  disabled={regenerateMutation.isPending}
                >
                  {regenerateMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Regenerate
                </Button>
              </div>
            </div>

            {revealedKey ? (
              <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                Copy this key now — once you leave or refresh, only its SHA-256 hash is kept on
                the server.
              </p>
            ) : (
              <p className="text-xs text-zinc-500">
                Need a fresh key? Click <strong>Regenerate</strong> to rotate credentials safely.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SDK Code Snippets */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-zinc-400" />
            SDK Integration Snippets ({activePreset?.name ?? 'Custom'})
          </CardTitle>
          <CardDescription>
            Pre-configured for <code className="font-mono text-zinc-300">{gatewayId}</code>{' '}
            routing to <code className="font-mono text-zinc-300">{upstreamBaseUrl}</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="node">
            <TabsList className="h-auto flex-wrap">
              <TabsTrigger value="node">Node.js SDK</TabsTrigger>
              <TabsTrigger value="python">Python SDK</TabsTrigger>
              <TabsTrigger value="langchain">LangChain</TabsTrigger>
              <TabsTrigger value="curl">cURL</TabsTrigger>
            </TabsList>

            {(['node', 'python', 'langchain', 'curl'] as const).map((tab) => (
              <TabsContent key={tab} value={tab}>
                <div className="relative rounded-xl border border-[#27272A] bg-[#09090B]">
                  <div className="flex items-center justify-end border-b border-[#27272A] px-3 py-2">
                    <CopyButton value={snippets[tab]} label="Copy snippet" />
                  </div>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-zinc-200">
                    <code>{snippets[tab]}</code>
                  </pre>
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
