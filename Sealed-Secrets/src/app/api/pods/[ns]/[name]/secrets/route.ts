import { NextRequest, NextResponse } from "next/server";
import { authorizeRequest, unauthorizedResponse } from "@/lib/auth";
import { getPodSecrets } from "@/lib/k8s";
import type { PodSecretRef } from "@/lib/types";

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

    // Optional: client can pass already-known refs; we still enrich with SA
    let existing: PodSecretRef[] | undefined;
    const existingParam = request.nextUrl.searchParams.get("existing");
    if (existingParam) {
      try {
        existing = JSON.parse(existingParam) as PodSecretRef[];
      } catch {
        existing = undefined;
      }
    }

    const detail = await getPodSecrets(
      decodeURIComponent(ns),
      decodeURIComponent(name),
      kubeContext || undefined,
      existing,
    );
    return NextResponse.json(detail);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = /not found/i.test(message) ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
