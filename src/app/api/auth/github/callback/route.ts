import { NextRequest, NextResponse } from "next/server";
import {
  createSignedSessionToken,
  isAllowedGithubUser,
  isGithubOAuthConfigured,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/githubAuth";

export const runtime = "nodejs";

function clearOAuthStateCookie(res: NextResponse): void {
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function GET(req: NextRequest) {
  if (!isGithubOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/story?auth_error=not_configured", req.nextUrl.origin)
    );
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    const res = NextResponse.redirect(
      new URL("/story?auth_error=oauth_denied", req.nextUrl.origin)
    );
    clearOAuthStateCookie(res);
    return res;
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const stateCookie = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  let savedState = "";
  let returnTo = "/story";
  if (stateCookie) {
    try {
      const decoded = JSON.parse(
        Buffer.from(stateCookie, "base64url").toString("utf-8")
      ) as { state?: string; returnTo?: string };
      savedState = decoded.state || "";
      if (
        decoded.returnTo &&
        decoded.returnTo.startsWith("/") &&
        !decoded.returnTo.startsWith("//")
      ) {
        returnTo = decoded.returnTo;
      }
    } catch {
      // ignore invalid state cookie
    }
  }

  if (!code || !state || !savedState || state !== savedState) {
    const res = NextResponse.redirect(
      new URL("/story?auth_error=invalid_state", req.nextUrl.origin)
    );
    clearOAuthStateCookie(res);
    return res;
  }

  const clientId = (process.env.GITHUB_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || "").trim();
  const redirectUri = new URL(
    "/api/auth/github/callback",
    req.nextUrl.origin
  ).toString();

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      error?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      const res = NextResponse.redirect(
        new URL("/story?auth_error=token_error", req.nextUrl.origin)
      );
      clearOAuthStateCookie(res);
      return res;
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "ba-story-reader",
      },
    });
    if (!userRes.ok) {
      const res = NextResponse.redirect(
        new URL("/story?auth_error=user_fetch_failed", req.nextUrl.origin)
      );
      clearOAuthStateCookie(res);
      return res;
    }

    const ghUser = (await userRes.json()) as {
      login?: string;
      id?: number;
      name?: string | null;
      avatar_url?: string | null;
    };

    if (!ghUser.login || typeof ghUser.id !== "number") {
      const res = NextResponse.redirect(
        new URL("/story?auth_error=user_fetch_failed", req.nextUrl.origin)
      );
      clearOAuthStateCookie(res);
      return res;
    }

    if (!isAllowedGithubUser(ghUser.login, ghUser.id)) {
      const forbiddenUrl = new URL("/story", req.nextUrl.origin);
      forbiddenUrl.searchParams.set("auth_error", "forbidden");
      forbiddenUrl.searchParams.set("gh_user", ghUser.login);
      const res = NextResponse.redirect(forbiddenUrl);
      clearOAuthStateCookie(res);
      res.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
      return res;
    }

    const sessionToken = createSignedSessionToken({
      login: ghUser.login,
      id: ghUser.id,
      name: ghUser.name || null,
      avatarUrl: ghUser.avatar_url || null,
    });

    const res = NextResponse.redirect(new URL(returnTo, req.nextUrl.origin));
    clearOAuthStateCookie(res);
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 30 * 86400,
    });
    return res;
  } catch {
    const res = NextResponse.redirect(
      new URL("/story?auth_error=oauth_exception", req.nextUrl.origin)
    );
    clearOAuthStateCookie(res);
    return res;
  }
}
