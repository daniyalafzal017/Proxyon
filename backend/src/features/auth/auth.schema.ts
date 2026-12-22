import { z } from 'zod';

export const signupSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Must be a valid email address')
    .max(255, 'Email must be at most 255 characters')
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
  workspaceName: z
    .string()
    .trim()
    .min(1, 'Workspace name cannot be empty')
    .max(120, 'Workspace name must be at most 120 characters')
    .optional(),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Must be a valid email address')
    .max(255)
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(128),
});

export const updateWorkspaceSchema = z
  .object({
    workspaceId: z.string().uuid('workspaceId must be a valid UUID').optional(),
    name: z.string().trim().min(1).max(120).optional(),
    upstreamBaseUrl: z
      .string()
      .trim()
      .url('upstreamBaseUrl must be a valid http(s) URL')
      .refine((url) => /^https?:\/\//i.test(url), 'URL must start with http:// or https://')
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.upstreamBaseUrl !== undefined, {
    message: 'Provide name or upstreamBaseUrl to update',
  });

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
