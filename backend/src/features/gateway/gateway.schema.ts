import { z } from 'zod';

const chatMessageSchema = z
  .object({
    role: z.string().min(1),
    content: z.union([z.string(), z.array(z.unknown()), z.null()]).optional(),
    name: z.string().optional(),
    tool_calls: z.array(z.unknown()).optional(),
    tool_call_id: z.string().optional(),
  })
  .passthrough();

const toolDefinitionSchema = z
  .object({
    type: z.string().default('function'),
    function: z
      .object({
        name: z.string().min(1),
        description: z.string().optional(),
        parameters: z.record(z.unknown()).optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

export const chatCompletionRequestSchema = z
  .object({
    model: z.string().trim().min(1, 'model is required'),
    messages: z.array(chatMessageSchema).min(1, 'messages must contain at least one item'),
    tools: z.array(toolDefinitionSchema).optional(),
    tool_choice: z.unknown().optional(),
    max_tokens: z.number().int().positive().optional(),
    temperature: z.number().min(0).max(2).optional(),
    stream: z.boolean().optional(),
    user: z.string().optional(),
    session_id: z.string().max(128).optional(),
  })
  .passthrough();

export type ChatCompletionRequest = z.infer<typeof chatCompletionRequestSchema>;
