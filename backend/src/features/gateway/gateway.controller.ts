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

function extractProxyonApiKey(req: Request): string | undefined {
  const explicit = (
    getSingleHeader(req.headers['x-proxyon-api-key']) ??
    getSingleHeader(req.headers['x-aegis-api-key'])
  )?.trim();
  if (explicit) {
    return explicit;
  }

  const authHeader = getSingleHeader(req.headers.authorization)?.trim();
  if (
    authHeader?.startsWith('Bearer proxyon_live_') ||
    authHeader?.startsWith('Bearer aegis_live_')
  ) {
    return authHeader.slice('Bearer '.length).trim();
  }

  return undefined;
}

export async function chatCompletionsHandler(req: Request, res: Response): Promise<void> {
  const gatewayId = req.params.gatewayId;
  if (!gatewayId || typeof gatewayId !== 'string') {
    throw AppError.badRequest('gatewayId path parameter is required');
  }

  const upstreamApiKey = getSingleHeader(req.headers['x-upstream-api-key'])?.trim();
  const sessionIdHeader = getSingleHeader(req.headers['x-session-id'])?.trim();
  const proxyonApiKey = extractProxyonApiKey(req);

  const result = await processChatCompletion({
    gatewayId,
    rawInput: req.body as ChatCompletionRequest,
    upstreamApiKey: upstreamApiKey || undefined,
    aegisApiKey: proxyonApiKey,
    sessionIdHeader: sessionIdHeader || undefined,
  });

  for (const [headerName, headerValue] of Object.entries(result.headers)) {
    res.setHeader(headerName, headerValue);
  }

  res.status(result.statusCode).json(result.body);
}
