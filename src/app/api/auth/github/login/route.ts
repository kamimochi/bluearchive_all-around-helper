import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  isGithubOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
} from "@/lib/githubAuth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const rawReturnTo = req.nextUrl.searchParams.get("returnTo") || "/story";
  const returnTo =
    rawReturnTo.startsWith("/") && !rawReturnTo.startsWith("//")
      ? rawReturnTo
      : "/story";

  if (!isGithubOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/story?auth_error=not_configured", req.nextUrl.origin)
    );
  }

  const clientId = (process.env.GITHUB_CLIENT_ID || "").trim();
  const state = crypto.randomBytes(16).toString("hex");
  const redirectUri = new URL(
    "/api/auth/github/callback",
    req.nextUrl.origin
  ).toString();

  const statePayload = Buffer.from(
    JSON.stringify({ state, returnTo }),
    "utf-8"
  ).toString("base64url");

  const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("scope", "read:user");
  authorizeUrl.searchParams.set("state", state);

  const res = NextResponse.redirect(authorizeUrl.toString());
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, statePayload, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
