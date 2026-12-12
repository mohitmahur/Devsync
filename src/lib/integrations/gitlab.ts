import { MergeRequestState, PipelineStatus } from "@/generated/prisma/enums";
import { decryptJson } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";

export interface GitLabConfig {
  baseUrl: string;
  accessToken: string;
  groupPath?: string;
}

export function extractJiraIssueKey(
  ...texts: Array<string | null | undefined>
): string | null {
  const regex = /\b([A-Z][A-Z0-9]{1,9}-\d+)\b/;
  for (const text of texts) {
    if (!text) continue;
    const match = text.match(regex);
    if (match) return match[1];
  }
  return null;
}

export function mapGitLabMrState(state?: string): MergeRequestState {
  const s = (state ?? "").toLowerCase();
  if (s === "merged") return "MERGED";
  if (s === "closed") return "CLOSED";
  return "OPENED";
}

export function mapGitLabPipelineStatus(status?: string | null): PipelineStatus {
  const s = (status ?? "").toLowerCase();
  if (s === "success") return "SUCCESS";
  if (s === "failed") return "FAILED";
  if (s === "running") return "RUNNING";
  if (s === "canceled" || s === "cancelled") return "CANCELED";
  return "PENDING";
}

async function gitlabFetch(
  config: GitLabConfig,
  path: string
): Promise<Response> {
  const base = config.baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}/api/v4${path}`, {
    headers: {
      "PRIVATE-TOKEN": config.accessToken,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 429) {
    const retry = res.headers.get("Retry-After") ?? "60";
    throw new Error(`GitLab rate limit exceeded. Retry after ${retry}s.`);
  }
  return res;
}

export async function testGitLabConnection(config: GitLabConfig): Promise<{
  ok: boolean;
  username?: string;
  error?: string;
}> {
  try {
    const res = await gitlabFetch(config, "/user");
    if (!res.ok) {
      const body = await res.text();
      return {
        ok: false,
        error: `GitLab authentication failed (${res.status}): ${body.slice(0, 180)}`,
      };
    }
    const data = (await res.json()) as { username?: string; name?: string };
    return {
      ok: true,
      username: data.username || data.name || "connected",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to connect to GitLab",
    };
  }
}

export async function syncGitLabForOrganization(
  organizationId: string
): Promise<{
  itemsSynced: number;
  message: string;
}> {
  const integration = await prisma.integration.findUnique({
    where: { organizationId_provider: { organizationId, provider: "GITLAB" } },
  });

  if (!integration) {
    throw new Error("GitLab integration is not configured.");
  }

  const config = decryptJson<GitLabConfig>(integration.encryptedConfig);
  if (!config?.baseUrl || !config?.accessToken) {
    throw new Error(
      "Missing GitLab credentials. Configure GitLab URL and Personal Access Token in Integrations."
    );
  }

  const endpoint = config.groupPath
    ? `/groups/${encodeURIComponent(config.groupPath)}/projects?per_page=20&include_subgroups=true`
    : `/projects?membership=true&per_page=20`;

  const projRes = await gitlabFetch(config, endpoint);
  if (!projRes.ok) {
    throw new Error(`GitLab project fetch failed (${projRes.status})`);
  }

  const glProjects = (await projRes.json()) as Array<{
    id: number;
    name: string;
    path_with_namespace: string;
    web_url: string;
    default_branch?: string;
    description?: string;
  }>;

  const orgProjects = await prisma.project.findMany({
    where: { organizationId },
    select: { id: true, key: true, gitlabGroupPath: true },
  });
  const orgUsers = await prisma.user.findMany({
    where: { organizationId },
    select: { id: true, email: true, username: true },
  });
  const orgIssues = await prisma.jiraIssue.findMany({
    where: { organizationId },
    select: { id: true, key: true },
  });

  const fallbackProject = orgProjects[0];
  let itemsSynced = 0;

  for (const gp of glProjects) {
    const matchedProject =
      orgProjects.find(
        (p) =>
          p.gitlabGroupPath &&
          gp.path_with_namespace
            .toLowerCase()
            .includes(p.gitlabGroupPath.toLowerCase())
      ) ?? fallbackProject;

    if (!matchedProject) continue;

    const repo = await prisma.gitLabRepository.upsert({
      where: {
        organizationId_pathWithNamespace: {
          organizationId,
          pathWithNamespace: gp.path_with_namespace,
        },
      },
      update: {
        externalRepoId: String(gp.id),
        name: gp.name,
        webUrl: gp.web_url,
        defaultBranch: gp.default_branch || "main",
        lastSyncedAt: new Date(),
        isDemo: false,
      },
      create: {
        organizationId,
        projectId: matchedProject.id,
        externalRepoId: String(gp.id),
        name: gp.name,
        pathWithNamespace: gp.path_with_namespace,
        webUrl: gp.web_url,
        defaultBranch: gp.default_branch || "main",
        lastSyncedAt: new Date(),
        isDemo: false,
      },
    });
    itemsSynced++;

    // Sync recent commits
    const commitRes = await gitlabFetch(
      config,
      `/projects/${gp.id}/repository/commits?per_page=25`
    );
    if (commitRes.ok) {
      const commits = (await commitRes.json()) as Array<{
        id: string;
        short_id: string;
        title: string;
        message: string;
        author_name: string;
        author_email: string;
        committed_date: string;
      }>;
      for (const c of commits) {
        const matchedAuthor = orgUsers.find(
          (u) => u.email.toLowerCase() === c.author_email?.toLowerCase()
        );
        const jiraKey = extractJiraIssueKey(c.message, c.title);
        await prisma.commit.upsert({
          where: { repositoryId_sha: { repositoryId: repo.id, sha: c.id } },
          update: {
            message: c.title || c.message,
            jiraIssueKey: jiraKey,
            authorId: matchedAuthor?.id ?? undefined,
          },
          create: {
            organizationId,
            repositoryId: repo.id,
            sha: c.id,
            shortSha: c.short_id,
            message: c.title || c.message,
            authorName: c.author_name,
            authorEmail: c.author_email,
            authorId: matchedAuthor?.id ?? null,
            branch: gp.default_branch || "main",
            jiraIssueKey: jiraKey,
            committedAt: new Date(c.committed_date),
            isDemo: false,
          },
        });
        itemsSynced++;
      }
    }

    // Sync merge requests
    const mrRes = await gitlabFetch(
      config,
      `/projects/${gp.id}/merge_requests?state=all&per_page=25`
    );
    if (mrRes.ok) {
      const mrs = (await mrRes.json()) as Array<{
        iid: number;
        title: string;
        description?: string;
        source_branch: string;
        target_branch: string;
        state: string;
        draft?: boolean;
        web_url: string;
        user_notes_count?: number;
        merged_at?: string | null;
        closed_at?: string | null;
        created_at: string;
        author?: { username?: string };
        head_pipeline?: { status?: string } | null;
      }>;

      for (const m of mrs) {
        const matchedAuthor = orgUsers.find(
          (u) => u.username.toLowerCase() === m.author?.username?.toLowerCase()
        );
        const jiraKey = extractJiraIssueKey(
          m.source_branch,
          m.title,
          m.description
        );
        const matchedIssue = jiraKey
          ? orgIssues.find((i) => i.key === jiraKey)
          : undefined;

        let approvalsCount = 0;
        let approvalsRequired = 1;
        const appRes = await gitlabFetch(
          config,
          `/projects/${gp.id}/merge_requests/${m.iid}/approvals`
        );
        if (appRes.ok) {
          const appJson = (await appRes.json()) as {
            approved_by?: unknown[];
            approvals_required?: number;
          };
          approvalsCount = appJson.approved_by?.length ?? 0;
          approvalsRequired = appJson.approvals_required ?? 1;
        }

        await prisma.mergeRequest.upsert({
          where: {
            repositoryId_externalIid: {
              repositoryId: repo.id,
              externalIid: m.iid,
            },
          },
          update: {
            title: m.title,
            description: m.description ?? null,
            state: mapGitLabMrState(m.state),
            draft: Boolean(m.draft),
            approvalsCount,
            approvalsRequired,
            commentsCount: m.user_notes_count ?? 0,
            pipelineStatus: mapGitLabPipelineStatus(m.head_pipeline?.status),
            jiraIssueKey: jiraKey,
            issueId: matchedIssue?.id ?? null,
            mergedAt: m.merged_at ? new Date(m.merged_at) : null,
            closedAt: m.closed_at ? new Date(m.closed_at) : null,
            isDemo: false,
          },
          create: {
            organizationId,
            projectId: matchedProject.id,
            repositoryId: repo.id,
            externalIid: m.iid,
            title: m.title,
            description: m.description ?? null,
            sourceBranch: m.source_branch,
            targetBranch: m.target_branch,
            state: mapGitLabMrState(m.state),
            draft: Boolean(m.draft),
            authorId: matchedAuthor?.id ?? null,
            approvalsCount,
            approvalsRequired,
            commentsCount: m.user_notes_count ?? 0,
            pipelineStatus: mapGitLabPipelineStatus(m.head_pipeline?.status),
            webUrl: m.web_url,
            jiraIssueKey: jiraKey,
            issueId: matchedIssue?.id ?? null,
            mergedAt: m.merged_at ? new Date(m.merged_at) : null,
            closedAt: m.closed_at ? new Date(m.closed_at) : null,
            createdAt: new Date(m.created_at),
            isDemo: false,
          },
        });
        itemsSynced++;
      }
    }
  }

  return {
    itemsSynced,
    message: `Synced ${itemsSynced} GitLab repositories, commits, and Merge Requests from ${config.baseUrl}`,
  };
}
