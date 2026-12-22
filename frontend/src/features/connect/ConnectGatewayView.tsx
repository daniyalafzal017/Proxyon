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

      const response = await api.post(
        `/api/v1/gateway/${gatewayId}/v1/chat/completions`,
        {
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'user',
              content: 'Ping connectivity check from AegisTrace Connect Gateway.',
            },
          ],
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
        message: 'Gateway responded and persisted trace successfully.',
      };
    },
    onSuccess: async (result) => {
      setPingResult(result);
      toast.success(`Gateway ping succeeded in ${result.latencyMs}ms`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['traces'] }),
        queryClient.invalidateQueries({ queryKey: ['overview-metrics'] }),
      ]);
    },
    onError: (err) => {
      const msg = getApiErrorMessage(err, 'Gateway ping failed');
      setPingResult({
        ok: false,
        status: 500,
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
  apiKey: process.env.OPENAI_API_KEY, // optional for mock mode
  baseURL: "${liveBaseUrl}",
  defaultHeaders: {
    "x-aegis-api-key": "${displayKeyForSnippet}",
    "x-upstream-api-key": process.env.OPENAI_API_KEY ?? "",
  },
});

const completion = await client.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "Summarize Q4 latency metrics." }],
});`,
      python: `import os
from openai import OpenAI

client = OpenAI(
    api_key=os.environ.get("OPENAI_API_KEY", "demo"),
    base_url="${liveBaseUrl}",
    default_headers={
        "x-aegis-api-key": "${displayKeyForSnippet}",
        "x-upstream-api-key": os.environ.get("OPENAI_API_KEY", ""),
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
  apiKey: process.env.OPENAI_API_KEY ?? "demo",
  configuration: {
    baseURL: "${liveBaseUrl}",
    defaultHeaders: {
      "x-aegis-api-key": "${displayKeyForSnippet}",
      "x-upstream-api-key": process.env.OPENAI_API_KEY ?? "",
    },
  },
});

const res = await llm.invoke("Check guardrail connectivity.");`,
      curl: `curl -X POST "${liveBaseUrl}/chat/completions" \\
  -H "Content-Type: application/json" \\
  -H "x-aegis-api-key: ${displayKeyForSnippet}" \\
  -H "x-session-id: demo-session-01" \\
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
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Connect Gateway
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Route any OpenAI-compatible SDK through your AegisTrace gateway in one line.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => testPingMutation.mutate()}
          disabled={testPingMutation.isPending || !activeWorkspace}
          className="w-full sm:w-auto"
        >
          {testPingMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Testing gateway...
            </>
          ) : (
            <>
              <Zap className="h-4 w-4" />
              Test Connection
            </>
          )}
        </Button>
      </div>

      {/* Live Ping Result Banner */}
      {pingResult && (
        <div
          className={`flex flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            pingResult.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <div>
              <p className="text-sm font-medium">{pingResult.message}</p>
              {pingResult.traceId && (
                <p className="mt-0.5 font-mono text-xs opacity-80">
                  Trace ID: {pingResult.traceId}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <Badge variant={pingResult.ok ? 'allow' : 'block'}>
              HTTP {pingResult.status}
            </Badge>
            {pingResult.ok && (
              <span className="rounded border border-emerald-500/30 bg-[#09090B]/60 px-2 py-0.5">
                {pingResult.latencyMs}ms
              </span>
            )}
          </div>
        </div>
      )}

      {/* Live Base URL Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Live Gateway Base URL</CardTitle>
              <CardDescription className="mt-1">
                Replace your SDK&apos;s default OpenAI base URL with this workspace endpoint.
              </CardDescription>
            </div>
            <Badge variant="allow" className="font-mono text-[10px]">
              ACTIVE
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex-1 overflow-x-auto rounded-lg border border-[#27272A] bg-[#09090B] px-3.5 py-2.5 font-mono text-xs text-emerald-300">
              {liveBaseUrl}
            </div>
            <CopyButton value={liveBaseUrl} label="Copy URL" />
          </div>
        </CardContent>
      </Card>

      {/* Proxy API Key Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-zinc-400" />
            Workspace Proxy API Key
          </CardTitle>
          <CardDescription>
            Keys are hashed with SHA-256 at rest. Regenerating invalidates the previous key
            immediately.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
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
                Regenerate Key
              </Button>
            </div>
          </div>

          {revealedKey && (
            <p className="text-xs text-amber-400">
              Store this key securely now — once you leave or refresh, only its hash is kept on
              the server.
            </p>
          )}
        </CardContent>
      </Card>

      {/* SDK Code Snippets */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-zinc-400" />
            SDK Integration Snippets
          </CardTitle>
          <CardDescription>
            Pre-configured with your gateway ID ({gatewayId}). Omit{' '}
            <code className="font-mono text-zinc-300">x-upstream-api-key</code> to test in free
            mock mode.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="node">
            <TabsList className="flex-wrap h-auto">
              <TabsTrigger value="node">OpenAI Node.js</TabsTrigger>
              <TabsTrigger value="python">OpenAI Python</TabsTrigger>
              <TabsTrigger value="langchain">LangChain</TabsTrigger>
              <TabsTrigger value="curl">cURL</TabsTrigger>
            </TabsList>

            {(['node', 'python', 'langchain', 'curl'] as const).map((tab) => (
              <TabsContent key={tab} value={tab}>
                <div className="relative rounded-lg border border-[#27272A] bg-[#09090B]">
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
