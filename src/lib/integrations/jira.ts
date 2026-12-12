import {
  IssueType,
  Priority,
  TaskStatus,
} from "@/generated/prisma/enums";
import { decryptJson } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";

export interface JiraConfig {
  baseUrl: string;
  email: string;
  apiToken: string;
  projectKeys?: string[];
}

export function mapJiraStatus(jiraStatusName: string): TaskStatus {
  const s = jiraStatusName.toLowerCase();
  if (s.includes("block")) return "BLOCKED";
  if (s.includes("done") || s.includes("closed") || s.includes("resolved")) {
    return "DONE";
  }
  if (s.includes("qa") || s.includes("test") || s.includes("verify")) {
    return "TESTING";
  }
  if (s.includes("review")) return "IN_REVIEW";
  if (s.includes("progress") || s.includes("dev")) return "IN_PROGRESS";
  if (s.includes("backlog")) return "BACKLOG";
  return "TODO";
}

export function mapDevSyncStatusToJiraName(status: TaskStatus): string {
  switch (status) {
    case "BACKLOG":
      return "Backlog";
    case "TODO":
      return "To Do";
    case "IN_PROGRESS":
      return "In Progress";
    case "IN_REVIEW":
      return "In Review";
    case "TESTING":
      return "Testing";
    case "DONE":
      return "Done";
    case "BLOCKED":
      return "Blocked";
  }
}

export function mapJiraPriority(name?: string | null): Priority {
  const p = (name ?? "").toLowerCase();
  if (p.includes("critical") || p.includes("blocker")) return "CRITICAL";
  if (p.includes("highest")) return "HIGHEST";
  if (p.includes("high")) return "HIGH";
  if (p.includes("lowest")) return "LOWEST";
  if (p.includes("low")) return "LOW";
  return "MEDIUM";
}

export function mapJiraIssueType(name?: string | null): IssueType {
  const t = (name ?? "").toLowerCase();
  if (t.includes("bug")) return "BUG";
  if (t.includes("epic")) return "EPIC";
  if (t.includes("story")) return "STORY";
  if (t.includes("sub")) return "SUBTASK";
  return "TASK";
}

function jiraHeaders(config: JiraConfig): Record<string, string> {
  const auth = Buffer.from(`${config.email}:${config.apiToken}`).toString(
    "base64"
  );
  return {
    Authorization: `Basic ${auth}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

async function jiraFetch(
  config: JiraConfig,
  path: string,
  init?: RequestInit
): Promise<Response> {
  const base = config.baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      ...jiraHeaders(config),
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(15000),
  });

  if (res.status === 429) {
    const retryAfter = res.headers.get("Retry-After") ?? "60";
    throw new Error(`Jira API rate limit exceeded. Retry after ${retryAfter}s.`);
  }
  return res;
}

export async function testJiraConnection(config: JiraConfig): Promise<{
  ok: boolean;
  accountName?: string;
  error?: string;
}> {
  try {
    const res = await jiraFetch(config, "/rest/api/3/myself");
    if (!res.ok) {
      const body = await res.text();
      return {
        ok: false,
        error: `Jira authentication failed (${res.status}): ${body.slice(0, 180)}`,
      };
    }
    const data = (await res.json()) as { displayName?: string; emailAddress?: string };
    return {
      ok: true,
      accountName: data.displayName || data.emailAddress || config.email,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to reach Jira API",
    };
  }
}

export async function syncJiraForOrganization(organizationId: string): Promise<{
  itemsSynced: number;
  message: string;
}> {
  const integration = await prisma.integration.findUnique({
    where: { organizationId_provider: { organizationId, provider: "JIRA" } },
  });

  if (!integration) {
    throw new Error("Jira integration is not configured for this organization.");
  }

  const config = decryptJson<JiraConfig>(integration.encryptedConfig);
  if (!config?.baseUrl || !config?.email || !config?.apiToken) {
    throw new Error(
      "Missing Jira credentials. Configure Jira Base URL, Email, and API Token in Integrations."
    );
  }

  // 1. Fetch projects from Jira Cloud REST API v3
  const projRes = await jiraFetch(config, "/rest/api/3/project/search?maxResults=25");
  if (!projRes.ok) {
    throw new Error(`Jira projects fetch failed (${projRes.status})`);
  }
  const projJson = (await projRes.json()) as {
    values?: Array<{ id: string; key: string; name: string }>;
  };
  const jiraProjects = projJson.values ?? [];

  let itemsSynced = 0;
  const orgUsers = await prisma.user.findMany({
    where: { organizationId },
    select: { id: true, email: true, fullName: true },
  });

  for (const jp of jiraProjects) {
    if (
      config.projectKeys &&
      config.projectKeys.length > 0 &&
      !config.projectKeys.includes(jp.key)
    ) {
      continue;
    }

    const project = await prisma.project.upsert({
      where: { organizationId_key: { organizationId, key: jp.key } },
      update: { jiraProjectKey: jp.key, name: jp.name },
      create: {
        organizationId,
        key: jp.key,
        name: jp.name,
        description: `Imported from Jira project ${jp.key}`,
        jiraProjectKey: jp.key,
        isDemo: false,
      },
    });
    itemsSynced++;

    // 2. Fetch issues using Jira JQL Search API v3
    const jql = encodeURIComponent(`project = "${jp.key}" ORDER BY updated DESC`);
    const issueRes = await jiraFetch(
      config,
      `/rest/api/3/search/jql?jql=${jql}&maxResults=50&fields=summary,description,status,priority,issuetype,assignee,reporter,duedate,updated,labels,customfield_10016,parent`
    );

    if (!issueRes.ok) continue;
    const issueJson = (await issueRes.json()) as {
      issues?: Array<{
        id: string;
        key: string;
        fields: {
          summary?: string;
          status?: { name?: string };
          priority?: { name?: string };
          issuetype?: { name?: string };
          assignee?: { emailAddress?: string; displayName?: string } | null;
          duedate?: string | null;
          updated?: string;
          labels?: string[];
          customfield_10016?: number | null;
          parent?: { key?: string };
        };
      }>;
    };

    for (const ji of issueJson.issues ?? []) {
      const f = ji.fields ?? {};
      const assigneeEmail = f.assignee?.emailAddress?.toLowerCase();
      const matchedUser = assigneeEmail
        ? orgUsers.find((u) => u.email.toLowerCase() === assigneeEmail)
        : undefined;

      await prisma.jiraIssue.upsert({
        where: { organizationId_key: { organizationId, key: ji.key } },
        update: {
          externalId: ji.id,
          title: f.summary || ji.key,
          status: mapJiraStatus(f.status?.name || "To Do"),
          priority: mapJiraPriority(f.priority?.name),
          issueType: mapJiraIssueType(f.issuetype?.name),
          storyPoints: typeof f.customfield_10016 === "number" ? f.customfield_10016 : 3,
          assigneeId: matchedUser?.id ?? undefined,
          dueDate: f.duedate ? new Date(f.duedate) : null,
          epicKey: f.parent?.key ?? null,
          labels: f.labels ?? [],
          lastActivityAt: f.updated ? new Date(f.updated) : new Date(),
          syncedAt: new Date(),
          isDemo: false,
        },
        create: {
          organizationId,
          projectId: project.id,
          externalId: ji.id,
          key: ji.key,
          title: f.summary || ji.key,
          status: mapJiraStatus(f.status?.name || "To Do"),
          priority: mapJiraPriority(f.priority?.name),
          issueType: mapJiraIssueType(f.issuetype?.name),
          storyPoints: typeof f.customfield_10016 === "number" ? f.customfield_10016 : 3,
          assigneeId: matchedUser?.id ?? null,
          dueDate: f.duedate ? new Date(f.duedate) : null,
          epicKey: f.parent?.key ?? null,
          labels: f.labels ?? [],
          lastActivityAt: f.updated ? new Date(f.updated) : new Date(),
          syncedAt: new Date(),
          isDemo: false,
        },
      });
      itemsSynced++;
    }
  }

  return {
    itemsSynced,
    message: `Synced ${itemsSynced} Jira projects and issues from ${config.baseUrl}`,
  };
}

export async function pushIssueUpdateToJira(
  organizationId: string,
  issueKey: string,
  updates: {
    status?: TaskStatus;
    title?: string;
    dueDate?: string | null;
    priority?: Priority;
  }
): Promise<{ pushed: boolean; note: string }> {
  const integration = await prisma.integration.findUnique({
    where: { organizationId_provider: { organizationId, provider: "JIRA" } },
  });
  if (!integration || integration.status !== "CONNECTED" || integration.isDemo) {
    return {
      pushed: false,
      note: "Saved in DevSync (live Jira two-way push skipped: Jira is in demo or disconnected mode).",
    };
  }

  const config = decryptJson<JiraConfig>(integration.encryptedConfig);
  if (!config?.baseUrl || !config?.email || !config?.apiToken) {
    return {
      pushed: false,
      note: "Saved in DevSync (Jira API credentials missing).",
    };
  }

  try {
    const fieldsPayload: Record<string, unknown> = {};
    if (updates.title) fieldsPayload.summary = updates.title;
    if (updates.dueDate !== undefined) fieldsPayload.duedate = updates.dueDate;
    if (updates.priority) {
      fieldsPayload.priority = {
        name:
          updates.priority.charAt(0) + updates.priority.slice(1).toLowerCase(),
      };
    }

    if (Object.keys(fieldsPayload).length > 0) {
      const res = await jiraFetch(config, `/rest/api/3/issue/${issueKey}`, {
        method: "PUT",
        body: JSON.stringify({ fields: fieldsPayload }),
      });
      if (!res.ok) {
        return {
          pushed: false,
          note: `Saved in DevSync; Jira field update returned ${res.status}`,
        };
      }
    }

    if (updates.status) {
      const transRes = await jiraFetch(
        config,
        `/rest/api/3/issue/${issueKey}/transitions`
      );
      if (transRes.ok) {
        const transJson = (await transRes.json()) as {
          transitions?: Array<{ id: string; name: string }>;
        };
        const desired = mapDevSyncStatusToJiraName(updates.status).toLowerCase();
        const match = (transJson.transitions ?? []).find((t) =>
          t.name.toLowerCase().includes(desired)
        );
        if (match) {
          await jiraFetch(config, `/rest/api/3/issue/${issueKey}/transitions`, {
            method: "POST",
            body: JSON.stringify({ transition: { id: match.id } }),
          });
        }
      }
    }

    return { pushed: true, note: `Synced update back to Jira (${issueKey}).` };
  } catch (err) {
    return {
      pushed: false,
      note: `Saved in DevSync; Jira push error: ${
        err instanceof Error ? err.message : "unknown"
      }`,
    };
  }
}
