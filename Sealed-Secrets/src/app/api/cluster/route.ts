import { NextRequest, NextResponse } from "next/server";
import { getClusterInfo } from "@/lib/k8s";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const context = request.nextUrl.searchParams.get("context") ?? undefined;
    const info = getClusterInfo(context);
    return NextResponse.json(info);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
