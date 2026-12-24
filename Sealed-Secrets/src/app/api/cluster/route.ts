import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest, isAuthRequired, unauthorizedResponse } from "@/lib/auth";
import { getClusterInfo } from "@/lib/k8s";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const probe = request.nextUrl.searchParams.get("probe") === "1";

    // Probe: only report whether auth is needed (no kube details if unauthorized)
    if (probe) {
      return NextResponse.json({
        authRequired: isAuthRequired(),
        context: "",
        cluster: null,
        contexts: [],
      });
    }

    if (!authorizeRequest(request)) {
      return unauthorizedResponse();
    }

    const context = request.nextUrl.searchParams.get("context") ?? undefined;
    const info = getClusterInfo(context);
    return NextResponse.json(info);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
