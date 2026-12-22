import { z } from 'zod';

export const analyzeTraceParamSchema = z.object({
  traceId: z.string().uuid('traceId must be a valid UUID'),
});

export const analyzeTraceQuerySchema = z.object({
  force: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const recommendedApproachSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  tradeOffs: z.string().optional(),
});

export const advisorReportOutputSchema = z.object({
  issueSummary: z.string().min(1),
  rootCause: z.string().min(1),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  recommendedApproaches: z.array(recommendedApproachSchema).min(2).max(3),
  codeFix: z.string().min(1),
  estimatedSavings: z.string().min(1),
});

export type AdvisorReportDraft = z.infer<typeof advisorReportOutputSchema>;
