import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest, unauthorizedResponse } from "@/lib/auth";
import { listPods } from "@/lib/k8s";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    if (!authorizeRequest(request)) return unauthorizedResponse();

    const namespace = request.nextUrl.searchParams.get("namespace") ?? undefined;
    const context = request.nextUrl.searchParams.get("context") ?? undefined;
    const onlyWithSecrets =
      request.nextUrl.searchParams.get("onlyWithSecrets") === "true";
    const limitParam = request.nextUrl.searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : undefined;

    const pods = await listPods(namespace || undefined, context || undefined, {
      onlyWithSecrets,
      limit: Number.isFinite(limit) ? limit : undefined,
    });
    return NextResponse.json({ pods });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
