import { NextRequest, NextResponse } from "next/server";
import { listPods } from "@/lib/k8s";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const namespace = request.nextUrl.searchParams.get("namespace") ?? undefined;
    const context = request.nextUrl.searchParams.get("context") ?? undefined;
    const pods = await listPods(namespace || undefined, context || undefined);
    return NextResponse.json({ pods });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
