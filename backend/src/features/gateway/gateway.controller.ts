import type { Request, Response } from 'express';
import { AppError } from '../../shared/errors/app-error';
import type { ChatCompletionRequest } from './gateway.schema';
import { processChatCompletion } from './gateway.service';

function getSingleHeader(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function isProxyonKey(token: string): boolean {
  return token.startsWith('proxyon_live_') || token.startsWith('aegis_live_');
}

function extractKeys(req: Request): {
  proxyonApiKey?: string;
  upstreamApiKey?: string;
} {
  const explicitProxyonKey = (
    getSingleHeader(req.headers['x-proxyon-api-key']) ??
    getSingleHeader(req.headers['x-aegis-api-key'])
  )?.trim();

  const explicitUpstreamKey = getSingleHeader(req.headers['x-upstream-api-key'])?.trim();
  const authHeader = getSingleHeader(req.headers.authorization)?.trim();
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : undefined;

  let proxyonApiKey = explicitProxyonKey || undefined;
  let upstreamApiKey = explicitUpstreamKey || undefined;

  if (bearerToken) {
    if (isProxyonKey(bearerToken)) {
      if (!proxyonApiKey) {
        proxyonApiKey = bearerToken;
      }
    } else if (!upstreamApiKey) {
      // Standard OpenAI/OpenRouter/Gemini/Anthropic SDKs send the provider key in Authorization: Bearer
      upstreamApiKey = bearerToken;
    }
  }

  return { proxyonApiKey, upstreamApiKey };
}

export async function chatCompletionsHandler(req: Request, res: Response): Promise<void> {
  const gatewayId = req.params.gatewayId;
  if (!gatewayId || typeof gatewayId !== 'string') {
    throw AppError.badRequest('gatewayId path parameter is required');
  }

  const { proxyonApiKey, upstreamApiKey } = extractKeys(req);
  const upstreamBaseUrl = getSingleHeader(req.headers['x-upstream-base-url'])?.trim();
  const sessionIdHeader = getSingleHeader(req.headers['x-session-id'])?.trim();

  if (upstreamBaseUrl && !/^https?:\/\//i.test(upstreamBaseUrl)) {
    throw AppError.badRequest(
      'x-upstream-base-url header must be a valid http:// or https:// URL',
    );
  }

  const result = await processChatCompletion({
    gatewayId,
    rawInput: req.body as ChatCompletionRequest,
    upstreamApiKey,
    upstreamBaseUrl: upstreamBaseUrl || undefined,
    aegisApiKey: proxyonApiKey,
    sessionIdHeader: sessionIdHeader || undefined,
  });

  for (const [headerName, headerValue] of Object.entries(result.headers)) {
    res.setHeader(headerName, headerValue);
  }

  res.status(result.statusCode).json(result.body);
}
