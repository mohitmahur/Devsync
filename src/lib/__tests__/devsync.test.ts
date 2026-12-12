import { describe, expect, it } from "vitest";
import { hasPermission, ROLE_DEFINITIONS } from "../rbac";
import { calculateProjectHealth, DEFAULT_HEALTH_RULES } from "../health";
import {
  decryptJson,
  encryptJson,
  hashWebhookSecret,
  maskSecret,
  verifyWebhookSecret,
} from "../crypto";
import { mapJiraPriority, mapJiraStatus } from "../integrations/jira";
import { extractJiraIssueKey } from "../integrations/gitlab";
import { buildDeterministicDiagnosticAnswer } from "../ai";

describe("RBAC 8-Role Permissions", () => {
  it("defines all 8 enterprise roles", () => {
    expect(Object.keys(ROLE_DEFINITIONS)).toHaveLength(8);
  });

  it("grants Super Admin org and integration management", () => {
    expect(hasPermission("SUPER_ADMIN", "org:manage")).toBe(true);
    expect(hasPermission("SUPER_ADMIN", "integrations:manage")).toBe(true);
    expect(hasPermission("SUPER_ADMIN", "users:manage")).toBe(true);
  });

  it("enforces read-only constraints on Viewer", () => {
    expect(hasPermission("VIEWER", "projects:read")).toBe(true);
    expect(hasPermission("VIEWER", "reports:view")).toBe(true);
    expect(hasPermission("VIEWER", "projects:write")).toBe(false);
    expect(hasPermission("VIEWER", "tasks:update_own")).toBe(false);
    expect(hasPermission("VIEWER", "integrations:manage")).toBe(false);
  });

  it("grants QA Engineer testing updates without org admin rights", () => {
    expect(hasPermission("QA_ENGINEER", "tasks:qa_update")).toBe(true);
    expect(hasPermission("QA_ENGINEER", "users:manage")).toBe(false);
  });

  it("grants Scrum Master sprint & scrum management", () => {
    expect(hasPermission("SCRUM_MASTER", "sprints:manage")).toBe(true);
    expect(hasPermission("SCRUM_MASTER", "scrum:manage")).toBe(true);
    expect(hasPermission("SCRUM_MASTER", "blockers:manage")).toBe(true);
  });
});

describe("Deterministic Project Health Engine", () => {
  const now = new Date("2026-12-09T10:00:00Z");

  it("marks a clean project HEALTHY with score 100", () => {
    const res = calculateProjectHealth({
      now,
      rules: DEFAULT_HEALTH_RULES,
      issues: [
        {
          status: "DONE",
          issueType: "STORY",
          priority: "MEDIUM",
          storyPoints: 5,
          dueDate: new Date("2026-12-12T10:00:00Z"),
          lastActivityAt: now,
          sprintId: "sp1",
        },
      ],
      activeSprint: {
        id: "sp1",
        startDate: new Date("2026-12-01T10:00:00Z"),
        endDate: new Date("2026-12-15T10:00:00Z"),
      },
      blockers: [],
      mergeRequests: [],
    });

    expect(res.status).toBe("HEALTHY");
    expect(res.score).toBe(100);
    expect(res.reasons[0].signal).toBe("on_track");
  });

  it("flags CRITICAL with transparent reasons when overdue tasks, blockers, and failed pipelines stack up", () => {
    const res = calculateProjectHealth({
      now,
      rules: DEFAULT_HEALTH_RULES,
      issues: [
        {
          status: "BLOCKED",
          issueType: "BUG",
          priority: "CRITICAL",
          storyPoints: 8,
          dueDate: new Date("2026-12-01T10:00:00Z"),
          lastActivityAt: new Date("2026-12-01T10:00:00Z"),
          sprintId: "sp1",
        },
        {
          status: "IN_PROGRESS",
          issueType: "TASK",
          priority: "HIGH",
          storyPoints: 5,
          dueDate: new Date("2026-12-02T10:00:00Z"),
          lastActivityAt: new Date("2026-12-02T10:00:00Z"),
          sprintId: "sp1",
        },
      ],
      activeSprint: {
        id: "sp1",
        startDate: new Date("2026-12-01T10:00:00Z"),
        endDate: new Date("2026-12-10T10:00:00Z"),
      },
      blockers: [
        { status: "OPEN", severity: "CRITICAL" },
        { status: "OPEN", severity: "HIGH" },
      ],
      mergeRequests: [
        { state: "OPENED", pipelineStatus: "FAILED", createdAt: now },
      ],
    });

    expect(res.status).toBe("CRITICAL");
    expect(res.score).toBeLessThan(40);
    expect(res.reasons.some((r) => r.signal === "overdue_tasks")).toBe(true);
    expect(res.reasons.some((r) => r.signal === "unresolved_blockers")).toBe(true);
    expect(res.reasons.some((r) => r.signal === "failed_pipelines")).toBe(true);
  });
});

describe("Crypto & Credential Security", () => {
  it("encrypts and decrypts integration secrets round-trip", () => {
    const encrypted = encryptJson({ apiToken: "secret-token-1234" });
    expect(encrypted.ciphertext).not.toContain("secret-token-1234");
    const decrypted = decryptJson<{ apiToken: string }>(encrypted);
    expect(decrypted?.apiToken).toBe("secret-token-1234");
  });

  it("masks secrets and verifies webhook hashes safely", () => {
    expect(maskSecret("glpat-1234567890")).toBe("glpa••••7890");
    const hash = hashWebhookSecret("whsec_9988");
    expect(verifyWebhookSecret("whsec_9988", hash)).toBe(true);
    expect(verifyWebhookSecret("wrong", hash)).toBe(false);
  });
});

describe("Jira & GitLab Integration Helpers", () => {
  it("maps Jira statuses and priorities to DevSync enums", () => {
    expect(mapJiraStatus("In Progress")).toBe("IN_PROGRESS");
    expect(mapJiraStatus("QA Testing")).toBe("TESTING");
    expect(mapJiraStatus("Done")).toBe("DONE");
    expect(mapJiraPriority("Critical")).toBe("CRITICAL");
  });

  it("extracts Jira issue keys from GitLab branches and MR titles", () => {
    expect(extractJiraIssueKey("feat/PAY-203-hsm-rotation", "Add HSM")).toBe(
      "PAY-203"
    );
    expect(extractJiraIssueKey("main", "Fix CORE-104 race condition")).toBe(
      "CORE-104"
    );
    expect(extractJiraIssueKey("chore/cleanup", "Refactor CSS")).toBeNull();
  });

  it("builds deterministic AI diagnostic answers strictly from real DB context", () => {
    const answer = buildDeterministicDiagnosticAnswer("Which blockers need attention?", {
      organizationName: "Test Org",
      demoMode: true,
      generatedAt: "2026-12-09T10:00:00Z",
      projects: [],
      delayedTasks: [],
      openBlockers: [
        {
          title: "Sandbox Key Pending",
          severity: "CRITICAL",
          projectKey: "PAY",
          assignee: "Liam",
          createdAt: "2026-12-06",
        },
      ],
      pendingMrs: [],
      recentCommitsCount: 5,
      todayStandupsCount: 3,
    });
    expect(answer).toContain("Sandbox Key Pending");
    expect(answer).toContain("PAY");
  });
});
