import { z } from 'zod';

export const traceVerdictSchema = z.enum(['allow', 'block', 'redacted', 'hitl_pending']);

export const listTracesQuerySchema = z.object({
  workspaceId: z.string().uuid('workspaceId must be a valid UUID').optional(),
  verdict: traceVerdictSchema.optional(),
  model: z.string().trim().min(1).max(128).optional(),
  sessionId: z.string().trim().min(1).max(128).optional(),
  minRisk: z.coerce.number().min(0).max(1).optional(),
  maxRisk: z.coerce.number().min(0).max(1).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().trim().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export const traceIdParamSchema = z.object({
  id: z.string().uuid('Trace id must be a valid UUID'),
});

export const overviewMetricsQuerySchema = z.object({
  workspaceId: z.string().uuid('workspaceId must be a valid UUID').optional(),
  days: z.coerce.number().int().min(1).max(90).default(14),
});

export type ListTracesQuery = z.infer<typeof listTracesQuerySchema>;
export type OverviewMetricsQuery = z.infer<typeof overviewMetricsQuerySchema>;
