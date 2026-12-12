import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { RoleKey } from "@/generated/prisma/enums";
import { hasPermission, Permission } from "@/lib/rbac";

export const SESSION_COOKIE_NAME = "devsync_session";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "devsync-local-dev-jwt-secret-change-in-prod";
  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: string;
  organizationId: string;
  roleKey: RoleKey;
  email: string;
}

export interface AuthenticatedUser {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  demoMode: boolean;
  roleId: string;
  roleKey: RoleKey;
  roleName: string;
  email: string;
  username: string;
  fullName: string;
  title: string;
  avatarColor: string;
  isDemo: boolean;
  themePreference: string;
  notificationPrefs: Record<string, unknown>;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(
  payload: SessionPayload
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.organizationId !== "string" ||
      typeof payload.roleKey !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      organizationId: payload.organizationId,
      roleKey: payload.roleKey as RoleKey,
      email: String(payload.email ?? ""),
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    include: {
      role: true,
      organization: true,
    },
  });

  if (!user || !user.isActive || user.organizationId !== decoded.organizationId) {
    return null;
  }

  return {
    id: user.id,
    organizationId: user.organizationId,
    organizationName: user.organization.name,
    organizationSlug: user.organization.slug,
    demoMode: user.organization.demoMode,
    roleId: user.roleId,
    roleKey: user.role.key,
    roleName: user.role.name,
    email: user.email,
    username: user.username,
    fullName: user.fullName,
    title: user.title,
    avatarColor: user.avatarColor,
    isDemo: user.isDemo,
    themePreference: user.themePreference,
    notificationPrefs:
      (user.notificationPrefs as Record<string, unknown>) ?? {},
  };
}

function shouldUseSecureCookies(): boolean {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
  return appUrl.startsWith("https://");
}

export function attachSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(),
    path: "/",
    maxAge: 0,
  });
}

export async function requireApiAuth(
  requiredPermission?: Permission
): Promise<
  | { user: AuthenticatedUser; errorResponse: null }
  | { user: null; errorResponse: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }
  if (requiredPermission && !hasPermission(user.roleKey, requiredPermission)) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        {
          error: `Insufficient permissions. Required: ${requiredPermission}`,
        },
        { status: 403 }
      ),
    };
  }
  return { user, errorResponse: null };
}
