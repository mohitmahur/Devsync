import { ProjectHealthStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

export interface HealthRulesConfig {
  staleTaskHours: number;
  overduePenaltyPerTask: number;
  maxOverduePenalty: number;
  criticalBlockerPenalty: number;
  highBlockerPenalty: number;
  sprintBehindPenaltyFactor: number;
  failedPipelinePenalty: number;
  staleTaskPenalty: number;
  openCriticalBugPenalty: number;
  healthyThreshold: number;
  atRiskThreshold: number;
  delayedThreshold: number;
}

export const DEFAULT_HEALTH_RULES: HealthRulesConfig = {
  staleTaskHours: 48,
  overduePenaltyPerTask: 7,
  maxOverduePenalty: 28,
  criticalBlockerPenalty: 18,
  highBlockerPenalty: 10,
  sprintBehindPenaltyFactor: 0.45,
  failedPipelinePenalty: 8,
  staleTaskPenalty: 4,
  openCriticalBugPenalty: 8,
  healthyThreshold: 80,
  atRiskThreshold: 60,
  delayedThreshold: 40,
};

export function mergeHealthRules(raw: unknown): HealthRulesConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_HEALTH_RULES };
  const obj = raw as Partial<HealthRulesConfig>;
  return {
    staleTaskHours: Number(obj.staleTaskHours) || DEFAULT_HEALTH_RULES.staleTaskHours,
    overduePenaltyPerTask:
      Number(obj.overduePenaltyPerTask) || DEFAULT_HEALTH_RULES.overduePenaltyPerTask,
    maxOverduePenalty:
      Number(obj.maxOverduePenalty) || DEFAULT_HEALTH_RULES.maxOverduePenalty,
    criticalBlockerPenalty:
      Number(obj.criticalBlockerPenalty) || DEFAULT_HEALTH_RULES.criticalBlockerPenalty,
    highBlockerPenalty:
      Number(obj.highBlockerPenalty) || DEFAULT_HEALTH_RULES.highBlockerPenalty,
    sprintBehindPenaltyFactor:
      Number(obj.sprintBehindPenaltyFactor) ||
      DEFAULT_HEALTH_RULES.sprintBehindPenaltyFactor,
    failedPipelinePenalty:
      Number(obj.failedPipelinePenalty) || DEFAULT_HEALTH_RULES.failedPipelinePenalty,
    staleTaskPenalty:
      Number(obj.staleTaskPenalty) || DEFAULT_HEALTH_RULES.staleTaskPenalty,
    openCriticalBugPenalty:
      Number(obj.openCriticalBugPenalty) || DEFAULT_HEALTH_RULES.openCriticalBugPenalty,
    healthyThreshold:
      Number(obj.healthyThreshold) || DEFAULT_HEALTH_RULES.healthyThreshold,
    atRiskThreshold:
      Number(obj.atRiskThreshold) || DEFAULT_HEALTH_RULES.atRiskThreshold,
    delayedThreshold:
      Number(obj.delayedThreshold) || DEFAULT_HEALTH_RULES.delayedThreshold,
  };
}

export interface ProjectHealthInput {
  now?: Date;
  rules: HealthRulesConfig;
  issues: Array<{
    status: string;
    issueType: string;
    priority: string;
    storyPoints: number;
    dueDate: Date | null;
    lastActivityAt: Date;
    sprintId: string | null;
  }>;
  activeSprint: {
    id: string;
    startDate: Date;
    endDate: Date;
  } | null;
  blockers: Array<{
    status: string;
    severity: string;
  }>;
  mergeRequests: Array<{
    state: string;
    pipelineStatus: string;
    createdAt: Date;
  }>;
}

export interface HealthReason {
  signal: string;
  severity: "info" | "warning" | "critical";
  penalty: number;
  message: string;
}

export interface ComputedProjectHealth {
  score: number;
  status: ProjectHealthStatus;
  reasons: HealthReason[];
  metrics: {
    overdueTasks: number;
    staleTasks: number;
    unresolvedBlockers: number;
    criticalBlockers: number;
    failedPipelines: number;
    openCriticalBugs: number;
    sprintCompletionPct: number;
    expectedSprintPct: number;
  };
}

export function calculateProjectHealth(
  input: ProjectHealthInput
): ComputedProjectHealth {
  const now = input.now ?? new Date();
  const { rules } = input;
  let score = 100;
  const reasons: HealthReason[] = [];

  const activeIssues = input.issues.filter((i) => i.status !== "DONE");
  const overdueTasks = activeIssues.filter(
    (i) => i.dueDate && i.dueDate.getTime() < now.getTime()
  );

  if (overdueTasks.length > 0) {
    const penalty = Math.min(
      rules.maxOverduePenalty,
      overdueTasks.length * rules.overduePenaltyPerTask
    );
    score -= penalty;
    reasons.push({
      signal: "overdue_tasks",
      severity: overdueTasks.length >= 3 ? "critical" : "warning",
      penalty,
      message: `${overdueTasks.length} overdue ${
        overdueTasks.length === 1 ? "task" : "tasks"
      } past due date`,
    });
  }

  const staleThresholdMs = rules.staleTaskHours * 60 * 60 * 1000;
  const staleTasks = activeIssues.filter(
    (i) =>
      i.status !== "BACKLOG" &&
      now.getTime() - i.lastActivityAt.getTime() > staleThresholdMs
  );
  if (staleTasks.length > 0) {
    const penalty = Math.min(16, staleTasks.length * rules.staleTaskPenalty);
    score -= penalty;
    reasons.push({
      signal: "stale_tasks",
      severity: staleTasks.length >= 4 ? "warning" : "info",
      penalty,
      message: `${staleTasks.length} active ${
        staleTasks.length === 1 ? "task has" : "tasks have"
      } no updates in >${rules.staleTaskHours}h`,
    });
  }

  const unresolvedBlockers = input.blockers.filter(
    (b) => b.status !== "RESOLVED"
  );
  const criticalBlockers = unresolvedBlockers.filter(
    (b) => b.severity === "CRITICAL"
  );
  const highBlockers = unresolvedBlockers.filter((b) => b.severity === "HIGH");
  const otherBlockers =
    unresolvedBlockers.length - criticalBlockers.length - highBlockers.length;

  if (unresolvedBlockers.length > 0) {
    const penalty = Math.min(
      35,
      criticalBlockers.length * rules.criticalBlockerPenalty +
        highBlockers.length * rules.highBlockerPenalty +
        otherBlockers * 4
    );
    score -= penalty;
    reasons.push({
      signal: "unresolved_blockers",
      severity: criticalBlockers.length > 0 ? "critical" : "warning",
      penalty,
      message: `${unresolvedBlockers.length} unresolved ${
        unresolvedBlockers.length === 1 ? "blocker" : "blockers"
      } (${criticalBlockers.length} critical, ${highBlockers.length} high)`,
    });
  }

  const openCriticalBugs = activeIssues.filter(
    (i) =>
      i.issueType === "BUG" &&
      (i.priority === "CRITICAL" || i.priority === "HIGHEST")
  );
  if (openCriticalBugs.length > 0) {
    const penalty = Math.min(
      20,
      openCriticalBugs.length * rules.openCriticalBugPenalty
    );
    score -= penalty;
    reasons.push({
      signal: "critical_bugs",
      severity: "critical",
      penalty,
      message: `${openCriticalBugs.length} open critical/highest priority ${
        openCriticalBugs.length === 1 ? "bug" : "bugs"
      }`,
    });
  }

  const failedPipelines = input.mergeRequests.filter(
    (mr) => mr.state === "OPENED" && mr.pipelineStatus === "FAILED"
  );
  if (failedPipelines.length > 0) {
    const penalty = Math.min(
      18,
      failedPipelines.length * rules.failedPipelinePenalty
    );
    score -= penalty;
    reasons.push({
      signal: "failed_pipelines",
      severity: "warning",
      penalty,
      message: `${failedPipelines.length} open Merge ${
        failedPipelines.length === 1 ? "Request has" : "Requests have"
      } failing CI pipelines`,
    });
  }

  let sprintCompletionPct = 100;
  let expectedSprintPct = 0;

  if (input.activeSprint) {
    const sprintIssues = input.issues.filter(
      (i) => i.sprintId === input.activeSprint!.id
    );
    const totalPts = sprintIssues.reduce((s, i) => s + (i.storyPoints || 0), 0);
    const donePts = sprintIssues
      .filter((i) => i.status === "DONE")
      .reduce((s, i) => s + (i.storyPoints || 0), 0);

    sprintCompletionPct =
      totalPts > 0 ? Math.round((donePts / totalPts) * 100) : 0;

    const totalMs =
      input.activeSprint.endDate.getTime() -
      input.activeSprint.startDate.getTime();
    const elapsedMs = Math.max(
      0,
      Math.min(totalMs, now.getTime() - input.activeSprint.startDate.getTime())
    );
    expectedSprintPct =
      totalMs > 0 ? Math.round((elapsedMs / totalMs) * 100) : 0;

    const gap = expectedSprintPct - sprintCompletionPct;
    if (gap > 15 && totalPts > 0) {
      const penalty = Math.min(
        25,
        Math.round(gap * rules.sprintBehindPenaltyFactor)
      );
      score -= penalty;
      reasons.push({
        signal: "sprint_pace",
        severity: gap > 30 ? "critical" : "warning",
        penalty,
        message: `Active sprint completion (${sprintCompletionPct}%) trails elapsed time (${expectedSprintPct}%) by ${gap}%`,
      });
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let status: ProjectHealthStatus = "HEALTHY";
  if (score < rules.delayedThreshold) {
    status = "CRITICAL";
  } else if (score < rules.atRiskThreshold) {
    status = "DELAYED";
  } else if (score < rules.healthyThreshold) {
    status = "AT_RISK";
  }

  if (reasons.length === 0) {
    reasons.push({
      signal: "on_track",
      severity: "info",
      penalty: 0,
      message:
        "All sprint milestones, blockers, pipelines, and task timelines are on track",
    });
  }

  return {
    score,
    status,
    reasons,
    metrics: {
      overdueTasks: overdueTasks.length,
      staleTasks: staleTasks.length,
      unresolvedBlockers: unresolvedBlockers.length,
      criticalBlockers: criticalBlockers.length,
      failedPipelines: failedPipelines.length,
      openCriticalBugs: openCriticalBugs.length,
      sprintCompletionPct,
      expectedSprintPct,
    },
  };
}

export async function recomputeProjectHealth(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      organization: true,
      issues: {
        select: {
          status: true,
          issueType: true,
          priority: true,
          storyPoints: true,
          dueDate: true,
          lastActivityAt: true,
          sprintId: true,
        },
      },
      sprints: {
        where: { status: "ACTIVE" },
        take: 1,
        select: { id: true, startDate: true, endDate: true },
      },
      blockers: {
        select: { status: true, severity: true },
      },
      mergeRequests: {
        select: { state: true, pipelineStatus: true, createdAt: true },
      },
    },
  });

  if (!project) return null;

  const rules = mergeHealthRules(project.organization.healthRules);
  const computed = calculateProjectHealth({
    rules,
    issues: project.issues,
    activeSprint: project.sprints[0] ?? null,
    blockers: project.blockers,
    mergeRequests: project.mergeRequests,
  });

  await prisma.project.update({
    where: { id: project.id },
    data: {
      healthScore: computed.score,
      healthStatus: computed.status,
      healthReasons: computed.reasons as unknown as object,
    },
  });

  return computed;
}

export async function recomputeOrganizationHealth(organizationId: string) {
  const projects = await prisma.project.findMany({
    where: { organizationId },
    select: { id: true },
  });
  for (const p of projects) {
    await recomputeProjectHealth(p.id);
  }
}
