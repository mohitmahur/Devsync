import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSecret } from "@/lib/crypto";
import {
  extractJiraIssueKey,
  mapGitLabMrState,
  mapGitLabPipelineStatus,
} from "@/lib/integrations/gitlab";
import { recomputeProjectHealth } from "@/lib/health";

export async function POST(req: NextRequest) {
  const orgId = req.nextUrl.searchParams.get("orgId");
  if (!orgId) {
    return NextResponse.json({ error: "Missing orgId" }, { status: 400 });
  }

  const integration = await prisma.integration.findUnique({
    where: {
      organizationId_provider: { organizationId: orgId, provider: "GITLAB" },
    },
  });
  if (!integration || integration.status === "DISCONNECTED") {
    return NextResponse.json(
      { error: "GitLab integration not active for this organization" },
      { status: 404 }
    );
  }

  if (integration.webhookSecretHash) {
    const token = req.headers.get("x-gitlab-token");
    if (!verifyWebhookSecret(token, integration.webhookSecretHash)) {
      return NextResponse.json({ error: "Invalid GitLab webhook token" }, { status: 401 });
    }
  }

  const payload = (await req.json()) as {
    object_kind?: string;
    project?: {
      id?: number;
      name?: string;
      path_with_namespace?: string;
      web_url?: string;
    };
    object_attributes?: {
      iid?: number;
      title?: string;
      state?: string;
      source_branch?: string;
      target_branch?: string;
      status?: string;
      url?: string;
    };
    merge_request?: { iid?: number };
    commits?: Array<{
      id: string;
      message: string;
      timestamp: string;
      author?: { name?: string; email?: string };
    }>;
  };

  const repoPath = payload.project?.path_with_namespace;
  const repo = repoPath
    ? await prisma.gitLabRepository.findUnique({
        where: {
          organizationId_pathWithNamespace: {
            organizationId: orgId,
            pathWithNamespace: repoPath,
          },
        },
      })
    : null;

  if (!repo) {
    return NextResponse.json({ ok: true, note: "Repository not linked yet" });
  }

  if (payload.object_kind === "push" && Array.isArray(payload.commits)) {
    for (const c of payload.commits) {
      const jiraKey = extractJiraIssueKey(c.message);
      await prisma.commit.upsert({
        where: { repositoryId_sha: { repositoryId: repo.id, sha: c.id } },
        update: {},
        create: {
          organizationId: orgId,
          repositoryId: repo.id,
          sha: c.id,
          shortSha: c.id.slice(0, 8),
          message: c.message.split("\n")[0],
          authorName: c.author?.name ?? "GitLab Author",
          authorEmail: c.author?.email ?? null,
          jiraIssueKey: jiraKey,
          committedAt: new Date(c.timestamp || Date.now()),
          isDemo: false,
        },
      });
    }
  } else if (
    payload.object_kind === "merge_request" &&
    payload.object_attributes?.iid
  ) {
    const attr = payload.object_attributes;
    const jiraKey = extractJiraIssueKey(attr.source_branch, attr.title);
    const issue = jiraKey
      ? await prisma.jiraIssue.findUnique({
          where: { organizationId_key: { organizationId: orgId, key: jiraKey } },
        })
      : null;
    await prisma.mergeRequest.upsert({
      where: {
        repositoryId_externalIid: {
          repositoryId: repo.id,
          externalIid: attr.iid!,
        },
      },
      update: {
        title: attr.title ?? "Merge Request",
        state: mapGitLabMrState(attr.state),
        jiraIssueKey: jiraKey,
        issueId: issue?.id ?? null,
        mergedAt: attr.state === "merged" ? new Date() : null,
      },
      create: {
        organizationId: orgId,
        projectId: repo.projectId,
        repositoryId: repo.id,
        externalIid: attr.iid!,
        title: attr.title ?? "Merge Request",
        sourceBranch: attr.source_branch ?? "feature",
        targetBranch: attr.target_branch ?? "main",
        state: mapGitLabMrState(attr.state),
        webUrl: attr.url ?? null,
        jiraIssueKey: jiraKey,
        issueId: issue?.id ?? null,
        isDemo: false,
      },
    });
    await recomputeProjectHealth(repo.projectId);
  } else if (
    payload.object_kind === "pipeline" &&
    payload.merge_request?.iid &&
    payload.object_attributes?.status
  ) {
    await prisma.mergeRequest.updateMany({
      where: {
        repositoryId: repo.id,
        externalIid: payload.merge_request.iid,
      },
      data: {
        pipelineStatus: mapGitLabPipelineStatus(
          payload.object_attributes.status
        ),
      },
    });
    await recomputeProjectHealth(repo.projectId);
  }

  await prisma.integration.update({
    where: { id: integration.id },
    data: { lastSyncAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
