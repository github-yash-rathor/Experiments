import { NextRequest } from "next/server";

export function getAppToken(): string | undefined {
  const token = process.env.APP_TOKEN?.trim();
  return token || undefined;
}

export function isAuthRequired(): boolean {
  return Boolean(getAppToken());
}

export function authorizeRequest(request: NextRequest): boolean {
  const expected = getAppToken();
  if (!expected) return true;

  const header =
    request.headers.get("x-app-token") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    request.nextUrl.searchParams.get("token") ||
    "";

  return header === expected;
}

export function unauthorizedResponse() {
  return Response.json(
    { error: "Unauthorized. Set X-App-Token or Authorization: Bearer <token>." },
    { status: 401 },
  );
}
