import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest, unauthorizedResponse } from "@/lib/auth";
import { getDecodedSecret } from "@/lib/k8s";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ ns: string; name: string }> },
) {
  try {
    if (!authorizeRequest(request)) return unauthorizedResponse();

    const { ns, name } = await context.params;
    const kubeContext =
      request.nextUrl.searchParams.get("context") ?? undefined;
    const secret = await getDecodedSecret(
      decodeURIComponent(ns),
      decodeURIComponent(name),
      kubeContext || undefined,
    );
    return NextResponse.json(secret);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = /not found/i.test(message) ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
