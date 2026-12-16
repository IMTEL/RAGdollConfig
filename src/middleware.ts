import { NextRequest, NextResponse } from "next/server";
import { auth } from "./lib/auth";
import { headers } from "next/headers";

export async function middleware(request: NextRequest) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session) {
    // API callers get a 401 they can act on (the client redirects to /login);
    // a redirect would hand fetch the login page's HTML instead.
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // protect everything EXCEPT:
    // - api/upload-document: Next.js holds a request body in memory while
    //   middleware runs (capped by middlewareClientMaxBodySize). The route
    //   checks the session itself (getSessionToken, 401 without one), so
    //   skipping middleware lets uploads stream through to the backend, which
    //   enforces the real size limit (MAX_UPLOAD_MB).
    "/((?!login|api/auth|api/upload-document|_next|favicon\\.ico|robots\\.txt|sitemap\\.xml|healthz).*)",
  ],
};
