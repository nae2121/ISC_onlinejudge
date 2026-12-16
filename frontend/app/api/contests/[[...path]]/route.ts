import type { NextRequest } from "next/server";
import { proxyBackend } from "@/lib/backendProxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ path?: string[] }> };

async function proxyContest(request: NextRequest, { params }: Context) {
  const { path = [] } = await params;
  if (path.some((segment) => segment === "." || segment === ".." || /[/\\]/.test(segment))) {
    return Response.json({ error: "Invalid contest path" }, { status: 404 });
  }
  const suffix = path.map(encodeURIComponent).join("/");
  return proxyBackend({ path: suffix ? `/api/contests/${suffix}` : "/api/contests", request });
}

export const GET = proxyContest;
export const POST = proxyContest;
