import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../config/db';
import {
  advisorReports,
  traces,
  workspaces,
  type AdvisorReport,
} from '../../db/schema';
import { AppError } from '../../shared/errors/app-error';
import { generateLlmAdvisorReport } from './advisor.llm';
import { buildRuleBasedAdvisorReport } from './advisor.rules';

export type AdvisorSource =
  | 'cache'
  | 'neon_ai_gateway'
  | 'openai'
  | 'gemini'
  | 'rule_based';

export interface AnalyzeTraceResponse {
  report: AdvisorReport;
  cached: boolean;
  source: AdvisorSource;
}

export async function analyzeTrace(
  userId: string,
  traceId: string,
  force = false,
): Promise<AnalyzeTraceResponse> {
  const userWorkspaces = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.userId, userId));

  const workspaceIds = userWorkspaces.map((row) => row.id);
  if (workspaceIds.length === 0) {
    throw AppError.notFound('Trace not found');
  }

  const trace = await db.query.traces.findFirst({
    where: and(eq(traces.id, traceId), inArray(traces.workspaceId, workspaceIds)),
  });

  if (!trace) {
    throw AppError.notFound('Trace not found');
  }

  if (!force) {
    const existingReport = await db.query.advisorReports.findFirst({
      where: eq(advisorReports.traceId, trace.id),
      orderBy: [desc(advisorReports.createdAt)],
    });

    if (existingReport) {
      return {
        report: existingReport,
        cached: true,
        source: 'cache',
      };
    }
  }

  const llmResult = await generateLlmAdvisorReport(trace);
  const draft = llmResult?.draft ?? buildRuleBasedAdvisorReport(trace);
  const source: AdvisorSource = llmResult?.provider ?? 'rule_based';

  const [savedReport] = await db
    .insert(advisorReports)
    .values({
      traceId: trace.id,
      issueSummary: draft.issueSummary,
      rootCause: draft.rootCause,
      severity: draft.severity,
      recommendedApproaches: draft.recommendedApproaches,
      codeFix: draft.codeFix,
      estimatedSavings: draft.estimatedSavings,
    })
    .returning();

  if (!savedReport) {
    throw AppError.internal('Failed to persist advisor report');
  }

  return {
    report: savedReport,
    cached: false,
    source,
  };
}
