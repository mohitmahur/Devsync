import { decryptJson } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";

export interface AiProjectContext {
  organizationName: string;
  demoMode: boolean;
  generatedAt: string;
  projects: Array<{
    id: string;
    key: string;
    name: string;
    healthStatus: string;
    healthScore: number;
    healthReasons: unknown;
    targetDate: string | null;
    totalTasks: number;
    doneTasks: number;
    overdueTasks: number;
    blockedTasks: number;
    openBugs: number;
    openMrs: number;
    failedPipelines: number;
    activeSprint: {
      name: string;
      endDate: string;
      totalPoints: number;
      completedPoints: number;
    } | null;
  }>;
  delayedTasks: Array<{
    key: string;
    title: string;
    projectKey: string;
    assignee: string;
    dueDate: string | null;
    status: string;
    priority: string;
  }>;
  openBlockers: Array<{
    title: string;
    severity: string;
    projectKey: string;
    assignee: string;
    createdAt: string;
  }>;
  pendingMrs: Array<{
    iid: number;
    title: string;
    projectKey: string;
    author: string;
    pipelineStatus: string;
    jiraIssueKey: string | null;
    createdAt: string;
  }>;
  recentCommitsCount: number;
  todayStandupsCount: number;
}

export async function gatherRealAiContext(
  organizationId: string,
  projectId?: string | null
): Promise<AiProjectContext> {
  const now = new Date();
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true, demoMode: true },
  });

  const projectWhere = projectId
    ? { organizationId, id: projectId }
    : { organizationId };

  const projects = await prisma.project.findMany({
    where: projectWhere,
    include: {
      issues: {
        include: {
          assignee: { select: { fullName: true } },
        },
      },
      sprints: {
        where: { status: "ACTIVE" },
        take: 1,
      },
      blockers: {
        where: { status: { not: "RESOLVED" } },
        include: { assignee: { select: { fullName: true } } },
      },
      mergeRequests: {
        where: { state: "OPENED" },
        include: { author: { select: { fullName: true } } },
      },
    },
  });

  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const last24h = new Date(now.getTime() - 24 * 3600 * 1000);

  const [recentCommitsCount, todayStandupsCount] = await Promise.all([
    prisma.commit.count({
      where: {
        organizationId,
        committedAt: { gte: last24h },
        ...(projectId ? { repository: { projectId } } : {}),
      },
    }),
    prisma.standup.count({
      where: {
        organizationId,
        standupDate: { gte: startOfDay },
        ...(projectId ? { projectId } : {}),
      },
    }),
  ]);

  const delayedTasks: AiProjectContext["delayedTasks"] = [];
  const openBlockers: AiProjectContext["openBlockers"] = [];
  const pendingMrs: AiProjectContext["pendingMrs"] = [];

  const projectSummaries = projects.map((p) => {
    const activeSprint = p.sprints[0] ?? null;
    const sprintIssues = activeSprint
      ? p.issues.filter((i) => i.sprintId === activeSprint.id)
      : [];
    const totalPoints = sprintIssues.reduce((s, i) => s + i.storyPoints, 0);
    const completedPoints = sprintIssues
      .filter((i) => i.status === "DONE")
      .reduce((s, i) => s + i.storyPoints, 0);

    const overdue = p.issues.filter(
      (i) => i.status !== "DONE" && i.dueDate && i.dueDate < now
    );
    for (const t of overdue) {
      delayedTasks.push({
        key: t.key,
        title: t.title,
        projectKey: p.key,
        assignee: t.assignee?.fullName ?? "Unassigned",
        dueDate: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : null,
        status: t.status,
        priority: t.priority,
      });
    }

    for (const b of p.blockers) {
      openBlockers.push({
        title: b.title,
        severity: b.severity,
        projectKey: p.key,
        assignee: b.assignee?.fullName ?? "Unassigned",
        createdAt: b.createdAt.toISOString().slice(0, 10),
      });
    }

    for (const mr of p.mergeRequests) {
      pendingMrs.push({
        iid: mr.externalIid,
        title: mr.title,
        projectKey: p.key,
        author: mr.author?.fullName ?? "Unknown",
        pipelineStatus: mr.pipelineStatus,
        jiraIssueKey: mr.jiraIssueKey,
        createdAt: mr.createdAt.toISOString().slice(0, 10),
      });
    }

    return {
      id: p.id,
      key: p.key,
      name: p.name,
      healthStatus: p.healthStatus,
      healthScore: p.healthScore,
      healthReasons: p.healthReasons,
      targetDate: p.targetDate ? p.targetDate.toISOString().slice(0, 10) : null,
      totalTasks: p.issues.length,
      doneTasks: p.issues.filter((i) => i.status === "DONE").length,
      overdueTasks: overdue.length,
      blockedTasks: p.issues.filter((i) => i.status === "BLOCKED").length,
      openBugs: p.issues.filter(
        (i) => i.issueType === "BUG" && i.status !== "DONE"
      ).length,
      openMrs: p.mergeRequests.length,
      failedPipelines: p.mergeRequests.filter(
        (m) => m.pipelineStatus === "FAILED"
      ).length,
      activeSprint: activeSprint
        ? {
            name: activeSprint.name,
            endDate: activeSprint.endDate.toISOString().slice(0, 10),
            totalPoints,
            completedPoints,
          }
        : null,
    };
  });

  return {
    organizationName: org?.name ?? "Organization",
    demoMode: org?.demoMode ?? false,
    generatedAt: now.toISOString(),
    projects: projectSummaries,
    delayedTasks: delayedTasks.slice(0, 20),
    openBlockers: openBlockers.slice(0, 20),
    pendingMrs: pendingMrs.slice(0, 20),
    recentCommitsCount,
    todayStandupsCount,
  };
}

export async function getAiConfiguration(organizationId: string): Promise<{
  configured: boolean;
  provider: "openai" | "gemini" | null;
  model: string | null;
  apiKey: string | null;
}> {
  const aiInt = await prisma.integration.findUnique({
    where: {
      organizationId_provider: { organizationId, provider: "AI_PROVIDER" },
    },
  });
  if (aiInt && aiInt.status === "CONNECTED") {
    const cfg = decryptJson<{
      provider?: string;
      apiKey?: string;
      model?: string;
    }>(aiInt.encryptedConfig);
    if (cfg?.apiKey) {
      const provider = cfg.provider === "gemini" ? "gemini" : "openai";
      return {
        configured: true,
        provider,
        model:
          cfg.model ||
          (provider === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini"),
        apiKey: cfg.apiKey,
      };
    }
  }

  if (process.env.OPENAI_API_KEY) {
    return {
      configured: true,
      provider: "openai",
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      apiKey: process.env.OPENAI_API_KEY,
    };
  }
  if (process.env.GEMINI_API_KEY) {
    return {
      configured: true,
      provider: "gemini",
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      apiKey: process.env.GEMINI_API_KEY,
    };
  }

  return { configured: false, provider: null, model: null, apiKey: null };
}

export function buildDeterministicDiagnosticAnswer(
  question: string,
  ctx: AiProjectContext
): string {
  const q = question.toLowerCase();
  const lines: string[] = [];

  if (q.includes("blocker") || q.includes("attention")) {
    if (ctx.openBlockers.length === 0) {
      lines.push("No unresolved blockers were found in the connected project data.");
    } else {
      lines.push(
        `Found ${ctx.openBlockers.length} unresolved blocker(s) requiring attention:`
      );
      for (const b of ctx.openBlockers) {
        lines.push(
          `- [${b.severity}] ${b.projectKey}: "${b.title}" (Owner: ${b.assignee}, logged ${b.createdAt})`
        );
      }
    }
  } else if (q.includes("delay") || q.includes("overdue")) {
    if (ctx.delayedTasks.length === 0) {
      lines.push("No overdue tasks were found in the current scope.");
    } else {
      lines.push(`Found ${ctx.delayedTasks.length} overdue task(s):`);
      for (const t of ctx.delayedTasks) {
        lines.push(
          `- ${t.key} (${t.projectKey}) "${t.title}" — ${t.status}, due ${t.dueDate}, assigned to ${t.assignee}`
        );
      }
    }
  } else if (q.includes("merge") || q.includes("review") || q.includes("mr")) {
    if (ctx.pendingMrs.length === 0) {
      lines.push("There are currently no open Merge Requests waiting for review.");
    } else {
      lines.push(
        `Found ${ctx.pendingMrs.length} open Merge Request(s) awaiting review or merge:`
      );
      for (const mr of ctx.pendingMrs) {
        lines.push(
          `- !${mr.iid} (${mr.projectKey}) "${mr.title}" by ${mr.author} [Pipeline: ${mr.pipelineStatus}]${
            mr.jiraIssueKey ? ` (Jira: ${mr.jiraIssueKey})` : ""
          }`
        );
      }
    }
  } else if (q.includes("sprint") || q.includes("track")) {
    for (const p of ctx.projects) {
      if (p.activeSprint) {
        const pct =
          p.activeSprint.totalPoints > 0
            ? Math.round(
                (p.activeSprint.completedPoints / p.activeSprint.totalPoints) *
                  100
              )
            : 0;
        lines.push(
          `- ${p.key} (${p.name}) — ${p.activeSprint.name} (ends ${p.activeSprint.endDate}): ${p.activeSprint.completedPoints}/${p.activeSprint.totalPoints} pts (${pct}%), Health: ${p.healthStatus} (${p.healthScore}/100)`
        );
      } else {
        lines.push(`- ${p.key} (${p.name}): No active sprint currently running.`);
      }
    }
  } else {
    lines.push(
      `Live Project Intelligence Snapshot (${ctx.projects.length} project(s), ${ctx.recentCommitsCount} commits in 24h, ${ctx.todayStandupsCount} standups today):`
    );
    for (const p of ctx.projects) {
      lines.push(
        `- ${p.key} (${p.name}): Health ${p.healthStatus} (${p.healthScore}/100) | Tasks ${p.doneTasks}/${p.totalTasks} done, ${p.overdueTasks} overdue, ${p.blockedTasks} blocked | Open MRs: ${p.openMrs} (${p.failedPipelines} failed pipelines)`
      );
    }
  }

  return lines.join("\n");
}

export async function queryAiAssistant(
  organizationId: string,
  question: string,
  projectId?: string | null
): Promise<{
  mode: "llm" | "deterministic_fallback";
  provider: string | null;
  answer: string;
  contextSnapshot: AiProjectContext;
}> {
  const [ctx, aiConfig] = await Promise.all([
    gatherRealAiContext(organizationId, projectId),
    getAiConfiguration(organizationId),
  ]);

  if (!aiConfig.configured || !aiConfig.apiKey) {
    return {
      mode: "deterministic_fallback",
      provider: null,
      answer: buildDeterministicDiagnosticAnswer(question, ctx),
      contextSnapshot: ctx,
    };
  }

  const systemPrompt =
    "You are DevSync AI Project Intelligence. Answer strictly using the provided real PostgreSQL project JSON snapshot. Never invent tasks, MRs, dates, or people. If a metric is 0 or absent, state that clearly. Keep answers structured, concise, and actionable for engineering managers.";

  const userPrompt = `Project Snapshot JSON:\n${JSON.stringify(ctx)}\n\nUser Question: ${question}`;

  try {
    if (aiConfig.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${aiConfig.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: aiConfig.model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) throw new Error(`OpenAI API error (${res.status})`);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) {
        return {
          mode: "llm",
          provider: `OpenAI (${aiConfig.model})`,
          answer: text,
          contextSnapshot: ctx,
        };
      }
    } else if (aiConfig.provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${aiConfig.model}:generateContent?key=${encodeURIComponent(aiConfig.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(25000),
        }
      );
      if (!res.ok) throw new Error(`Gemini API error (${res.status})`);
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) {
        return {
          mode: "llm",
          provider: `Gemini (${aiConfig.model})`,
          answer: text,
          contextSnapshot: ctx,
        };
      }
    }
  } catch (err) {
    const fallback = buildDeterministicDiagnosticAnswer(question, ctx);
    return {
      mode: "deterministic_fallback",
      provider: aiConfig.provider,
      answer: `${fallback}\n\n[Note: External LLM call failed (${
        err instanceof Error ? err.message : "error"
      }); displayed deterministic database diagnostics above.]`,
      contextSnapshot: ctx,
    };
  }

  return {
    mode: "deterministic_fallback",
    provider: null,
    answer: buildDeterministicDiagnosticAnswer(question, ctx),
    contextSnapshot: ctx,
  };
}
