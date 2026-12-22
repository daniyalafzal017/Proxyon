import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export interface TraceToolCall {
  id?: string;
  name: string;
  arguments: unknown;
  result?: unknown;
}

export type TraceVerdict = 'allow' | 'block' | 'redacted' | 'hitl_pending';

export type AdvisorSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface TriggeredRule {
  rule: string;
  category: string;
  severity: AdvisorSeverity;
  detail?: string;
}

export interface RecommendedApproach {
  title: string;
  description: string;
  tradeOffs?: string;
}

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    gatewayId: varchar('gateway_id', { length: 64 }).notNull().unique(),
    apiKeyHash: text('api_key_hash').notNull(),
    upstreamBaseUrl: text('upstream_base_url')
      .notNull()
      .default('https://api.openai.com/v1'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('workspaces_user_id_idx').on(table.userId)],
);

export const policies = pgTable('policies', {
  id: uuid('id').defaultRandom().primaryKey(),
  workspaceId: uuid('workspace_id')
    .notNull()
    .unique()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  piiRedactionEnabled: boolean('pii_redaction_enabled').notNull().default(true),
  blockPromptInjection: boolean('block_prompt_injection').notNull().default(true),
  loopDetectionLimit: integer('loop_detection_limit').notNull().default(5),
  maxTokensPerRequest: integer('max_tokens_per_request').notNull().default(4096),
  blockedTools: jsonb('blocked_tools').$type<string[]>().notNull().default([]),
  hitlTools: jsonb('hitl_tools').$type<string[]>().notNull().default([]),
});

export const traces = pgTable(
  'traces',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    sessionId: varchar('session_id', { length: 128 }),
    model: varchar('model', { length: 128 }).notNull(),
    rawInput: jsonb('raw_input').$type<Record<string, unknown>>().notNull(),
    sanitizedInput: jsonb('sanitized_input').$type<Record<string, unknown>>().notNull(),
    output: jsonb('output').$type<Record<string, unknown> | null>(),
    toolCalls: jsonb('tool_calls').$type<TraceToolCall[]>().notNull().default([]),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    costUsd: numeric('cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
    latencyMs: integer('latency_ms').notNull().default(0),
    riskScore: numeric('risk_score', { precision: 5, scale: 2 }).notNull().default('0'),
    verdict: varchar('verdict', { length: 32 }).$type<TraceVerdict>().notNull(),
    triggeredRules: jsonb('triggered_rules')
      .$type<TriggeredRule[]>()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('traces_workspace_created_idx').on(table.workspaceId, table.createdAt),
    index('traces_session_id_idx').on(table.sessionId),
  ],
);

export const advisorReports = pgTable(
  'advisor_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    traceId: uuid('trace_id')
      .notNull()
      .references(() => traces.id, { onDelete: 'cascade' }),
    issueSummary: text('issue_summary').notNull(),
    rootCause: text('root_cause').notNull(),
    severity: varchar('severity', { length: 16 }).$type<AdvisorSeverity>().notNull(),
    recommendedApproaches: jsonb('recommended_approaches')
      .$type<RecommendedApproach[]>()
      .notNull()
      .default([]),
    codeFix: text('code_fix').notNull(),
    estimatedSavings: varchar('estimated_savings', { length: 128 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('advisor_reports_trace_id_idx').on(table.traceId)],
);

export const usersRelations = relations(users, ({ many }) => ({
  workspaces: many(workspaces),
}));

export const workspacesRelations = relations(workspaces, ({ one, many }) => ({
  user: one(users, {
    fields: [workspaces.userId],
    references: [users.id],
  }),
  policy: one(policies, {
    fields: [workspaces.id],
    references: [policies.workspaceId],
  }),
  traces: many(traces),
}));

export const policiesRelations = relations(policies, ({ one }) => ({
  workspace: one(workspaces, {
    fields: [policies.workspaceId],
    references: [workspaces.id],
  }),
}));

export const tracesRelations = relations(traces, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [traces.workspaceId],
    references: [workspaces.id],
  }),
  advisorReports: many(advisorReports),
}));

export const advisorReportsRelations = relations(advisorReports, ({ one }) => ({
  trace: one(traces, {
    fields: [advisorReports.traceId],
    references: [traces.id],
  }),
}));

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;

export type Policy = typeof policies.$inferSelect;
export type NewPolicy = typeof policies.$inferInsert;

export type Trace = typeof traces.$inferSelect;
export type NewTrace = typeof traces.$inferInsert;

export type AdvisorReport = typeof advisorReports.$inferSelect;
export type NewAdvisorReport = typeof advisorReports.$inferInsert;
