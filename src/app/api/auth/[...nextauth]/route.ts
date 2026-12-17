import { NextResponse, type NextRequest } from "next/server";
import { handlers } from "@/lib/auth";
import { isEmptyOAuthCallback } from "@/lib/oauth/empty-callback";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  if (isEmptyOAuthCallback(url)) return NextResponse.redirect(new URL("/login", url.origin));
  return handlers.GET(req);
}

export const { POST } = handlers;
