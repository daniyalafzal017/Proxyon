'use client';

import * as React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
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
import { regenerateApiKeyRequest } from '@/features/auth/auth.api';
import { useAuth } from '@/features/auth/auth.context';
import { api, API_BASE_URL, getApiErrorMessage } from '@/lib/api';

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
  const { activeWorkspace, lastCreatedApiKey } = useAuth();
  const [revealedKey, setRevealedKey] = React.useState<string | null>(lastCreatedApiKey);
  const [showPlainKey, setShowPlainKey] = React.useState<boolean>(Boolean(lastCreatedApiKey));
  const [upstreamApiKey, setUpstreamApiKey] = React.useState('');
  const [pingResult, setPingResult] = React.useState<PingResult | null>(null);

  React.useEffect(() => {
    if (lastCreatedApiKey) {
      setRevealedKey(lastCreatedApiKey);
      setShowPlainKey(true);
    }
  }, [lastCreatedApiKey]);

  const gatewayId = activeWorkspace?.gatewayId ?? 'ag_your_gateway_id';
  const liveBaseUrl = `${API_BASE_URL}/api/v1/gateway/${gatewayId}/v1`;
  const displayKeyForSnippet = revealedKey ?? 'aegis_live_YOUR_WORKSPACE_KEY';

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
        headers['x-aegis-api-key'] = revealedKey;
      }
      if (upstreamApiKey.trim()) {
        headers['x-upstream-api-key'] = upstreamApiKey.trim();
      }

      const response = await api.post(
        `/api/v1/gateway/${gatewayId}/v1/chat/completions`,
        {
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: 'Reply with OK to confirm live AegisTrace gateway connectivity.',
            },
          ],
          max_tokens: 16,
          session_id: 'connect-gateway-ping',
        },
        { headers },
      );

      const latencyMs = Math.round(performance.now() - started);
      const traceId = (response.headers['x-aegistrace-trace-id'] as string | undefined) ?? null;
      const verdict = (response.headers['x-aegistrace-verdict'] as string | undefined) ?? 'allow';

      return {
        ok: true,
        status: response.status,
        latencyMs,
        traceId,
        verdict,
        message: 'Live upstream LLM responded through AegisTrace and persisted trace.',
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
        'Provide an upstream provider API key or configure Neon AI Gateway credits to test.',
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

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: "${liveBaseUrl}",
  defaultHeaders: {
    "x-aegis-api-key": "${displayKeyForSnippet}",
    "x-upstream-api-key": process.env.OPENAI_API_KEY!,
  },
});

const completion = await client.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "Summarize Q4 latency metrics." }],
});`,
      python: `import os
from openai import OpenAI

client = OpenAI(
    api_key=os.environ["OPENAI_API_KEY"],
    base_url="${liveBaseUrl}",
    default_headers={
        "x-aegis-api-key": "${displayKeyForSnippet}",
        "x-upstream-api-key": os.environ["OPENAI_API_KEY"],
    },
)

response = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "Summarize Q4 latency metrics."}],
)
print(response.choices[0].message.content)`,
      langchain: `import { ChatOpenAI } from "@langchain/openai";

const llm = new ChatOpenAI({
  model: "gpt-4o-mini",
  apiKey: process.env.OPENAI_API_KEY,
  configuration: {
    baseURL: "${liveBaseUrl}",
    defaultHeaders: {
      "x-aegis-api-key": "${displayKeyForSnippet}",
      "x-upstream-api-key": process.env.OPENAI_API_KEY!,
    },
  },
});

const res = await llm.invoke("Summarize recent support tickets.");`,
      curl: `curl -X POST "${liveBaseUrl}/chat/completions" \\
  -H "Content-Type: application/json" \\
  -H "x-aegis-api-key: ${displayKeyForSnippet}" \\
  -H "x-upstream-api-key: $OPENAI_API_KEY" \\
  -H "x-session-id: prod-session-01" \\
  -d '{
    "model": "gpt-4o-mini",
    "messages": [
      { "role": "user", "content": "Hello AegisTrace!" }
    ]
  }'`,
    }),
    [liveBaseUrl, displayKeyForSnippet],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Connect Gateway
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Route any OpenAI-compatible SDK through AegisTrace with a 1-line baseURL change.
          </p>
        </div>
      </div>

      {/* Top Grid: Base URL + API Key */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Live Gateway Base URL</CardTitle>
                <CardDescription className="mt-1">
                  Drop-in OpenAI-compatible endpoint scoped to your workspace.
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

            <div className="rounded-xl border border-[#27272A] bg-[#09090B] p-4 space-y-3">
              <p className="text-xs font-medium text-zinc-200">
                Live Upstream Connectivity Test
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  type="password"
                  value={upstreamApiKey}
                  onChange={(e) => setUpstreamApiKey(e.target.value)}
                  placeholder="Optional: paste OpenAI key (sk-...) for live ping"
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  onClick={() => testPingMutation.mutate()}
                  disabled={testPingMutation.isPending || !activeWorkspace}
                  className="shrink-0"
                >
                  {testPingMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Testing...
                    </>
                  ) : (
                    <>
                      <Zap className="h-4 w-4" />
                      Test Connection
                    </>
                  )}
                </Button>
              </div>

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
                    : 'aegis_live_••••••••••••••••••••••••••••••••••••••••'}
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
            SDK Integration Snippets
          </CardTitle>
          <CardDescription>
            Pre-configured with your gateway ID (<code className="font-mono text-zinc-300">{gatewayId}</code>).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="node">
            <TabsList className="h-auto flex-wrap">
              <TabsTrigger value="node">OpenAI Node.js</TabsTrigger>
              <TabsTrigger value="python">OpenAI Python</TabsTrigger>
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
