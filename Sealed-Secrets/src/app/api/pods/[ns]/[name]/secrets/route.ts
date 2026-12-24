import { NextRequest, NextResponse } from "next/server";
import { getPodSecrets } from "@/lib/k8s";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ ns: string; name: string }> },
) {
  try {
    const { ns, name } = await context.params;
    const kubeContext =
      request.nextUrl.searchParams.get("context") ?? undefined;
    const detail = await getPodSecrets(
      decodeURIComponent(ns),
      decodeURIComponent(name),
      kubeContext || undefined,
    );
    return NextResponse.json(detail);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message.includes("not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
