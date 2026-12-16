import type { NextRequest } from "next/server";
import { proxyBackend } from "@/lib/backendProxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ segments?: string[] }> };

async function proxyContest(request: NextRequest, { params }: RouteContext) {
  const { segments = [] } = await params;
  const path = ["/api/admin/contests", ...segments.map(encodeURIComponent)].join("/");
  return proxyBackend({ path, request });
}

export { proxyContest as GET, proxyContest as POST, proxyContest as PATCH, proxyContest as DELETE };
