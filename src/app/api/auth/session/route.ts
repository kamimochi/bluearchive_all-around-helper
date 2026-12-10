import { NextRequest, NextResponse } from "next/server";
import {
  isGithubOAuthConfigured,
  SESSION_COOKIE_NAME,
  verifyGithubSessionFromHeaders,
} from "@/lib/githubAuth";
import { verifyRequestPasscode } from "@/lib/cloudStore";
import {
  checkAuthBlock,
  clearAuthFailures,
  createAuthRateLimitResponse,
  getClientIp,
  recordAuthFailure,
} from "@/lib/authRateLimit";

export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

export async function GET(req: NextRequest) {
  const ghUser = verifyGithubSessionFromHeaders(req.headers);
  if (ghUser) {
    return NextResponse.json(
      {
        authenticated: true,
        authMethod: "github",
        user: ghUser,
        oauthConfigured: isGithubOAuthConfigured(),
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  const hasPasscodeHeader = Boolean((req.headers.get("x-passcode") || "").trim());
  let passcodeOk = false;

  if (hasPasscodeHeader) {
    const clientIp = getClientIp(req);
    const authBlock = checkAuthBlock(clientIp);
    if (authBlock.blocked) {
      return createAuthRateLimitResponse(
        authBlock.retryAfterSec,
        NO_STORE_HEADERS
      );
    }

    passcodeOk = await verifyRequestPasscode(req);
    if (passcodeOk) {
      clearAuthFailures(clientIp);
    } else {
      const failResult = recordAuthFailure(clientIp);
      if (failResult.blocked) {
        return createAuthRateLimitResponse(
          failResult.retryAfterSec,
          NO_STORE_HEADERS
        );
      }
    }
  }

  return NextResponse.json(
    {
      authenticated: passcodeOk,
      authMethod: passcodeOk ? "passcode" : null,
      user: null,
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
