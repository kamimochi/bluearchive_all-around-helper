import { NextRequest, NextResponse } from "next/server";
import {
  isGithubOAuthConfigured,
  SESSION_COOKIE_NAME,
  verifyGithubSessionFromHeaders,
} from "@/lib/githubAuth";
import { verifyRequestPasscode } from "@/lib/cloudStore";

export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

export async function GET(req: NextRequest) {
  const ghUser = verifyGithubSessionFromHeaders(req.headers);
  const passcodeOk = ghUser ? false : await verifyRequestPasscode(req);
  const authenticated = Boolean(ghUser || passcodeOk);

  return NextResponse.json(
    {
      authenticated,
      authMethod: ghUser ? "github" : passcodeOk ? "passcode" : null,
      user: ghUser,
      oauthConfigured: isGithubOAuthConfigured(),
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
