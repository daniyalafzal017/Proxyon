import { z } from 'zod';

const toolNameListSchema = z
  .array(z.string().trim().min(1).max(128))
  .max(100)
  .transform((tools) => Array.from(new Set(tools)));

export const policyQuerySchema = z.object({
  workspaceId: z.string().uuid('workspaceId must be a valid UUID').optional(),
});

export const updatePolicySchema = z
  .object({
    workspaceId: z.string().uuid('workspaceId must be a valid UUID').optional(),
    piiRedactionEnabled: z.boolean().optional(),
    blockPromptInjection: z.boolean().optional(),
    loopDetectionLimit: z.number().int().min(1).max(100).optional(),
    maxTokensPerRequest: z.number().int().min(1).max(200000).optional(),
    blockedTools: toolNameListSchema.optional(),
    hitlTools: toolNameListSchema.optional(),
  })
  .refine(
    (data) =>
      data.piiRedactionEnabled !== undefined ||
      data.blockPromptInjection !== undefined ||
      data.loopDetectionLimit !== undefined ||
      data.maxTokensPerRequest !== undefined ||
      data.blockedTools !== undefined ||
      data.hitlTools !== undefined,
    {
      message: 'At least one policy field must be provided for update',
    },
  );

export type UpdatePolicyInput = z.infer<typeof updatePolicySchema>;
