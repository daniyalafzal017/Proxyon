import { z } from 'zod';

export const runSimulatorSchema = z
  .object({
    workspaceId: z.string().uuid('workspaceId must be a valid UUID').optional(),
  })
  .optional()
  .default({});

export type RunSimulatorInput = z.infer<typeof runSimulatorSchema>;
