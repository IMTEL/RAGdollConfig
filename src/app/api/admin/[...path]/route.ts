import { NextRequest, NextResponse } from "next/server";
import axios, { Method } from "axios";
import { getSessionToken } from "@/lib/hooks/token";

const BACKEND_API_URL = process.env.BACKEND_API_URL!;

type RouteContext = { params: Promise<{ path: string[] }> };

/**
 * Forwards /api/admin/<path> to the backend's /admin/<path> with the session
 * token. Only the /admin prefix is reachable: each segment is encoded, and
 * "." / ".." segments or segments holding a (decoded) slash are refused.
 * The backend does all admin checks.
 */
async function forward(
  req: NextRequest,
  context: RouteContext,
  method: Method
): Promise<NextResponse> {
  const sessionToken = await getSessionToken(req);
  if (!sessionToken)
    return NextResponse.json({ error: "No access token" }, { status: 401 });

  const { path } = await context.params;
  if (
    !path?.length ||
    path.some(
      (segment) =>
        !segment ||
        segment === "." ||
        segment === ".." ||
        segment.includes("/") ||
        segment.includes("\\")
    )
  ) {
    return NextResponse.json({ error: "Invalid admin path" }, { status: 400 });
  }
  const target = `${BACKEND_API_URL}/admin/${path
    .map(encodeURIComponent)
    .join("/")}${new URL(req.url).search}`;

  let data: unknown = undefined;
  if (method !== "GET") {
    const text = await req.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        return NextResponse.json(
          { error: "Request body must be JSON" },
          { status: 400 }
        );
      }
    }
  }

  try {
    const upstream = await axios.request({
      method,
      url: target,
      data,
      // Never re-send the bearer token to wherever a redirect points.
      maxRedirects: 0,
      headers: {
        Authorization: `Bearer ${sessionToken}`,
        Accept: "application/json",
        ...(data !== undefined ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204 });
    }
    return NextResponse.json(upstream.data, { status: upstream.status });
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      if (error.response.status >= 300 && error.response.status < 400) {
        console.error(`Admin request redirected (${method} /admin/${path[0]})`);
        return NextResponse.json(
          { error: "Admin request failed" },
          { status: 502 }
        );
      }
      return NextResponse.json(error.response.data ?? null, {
        status: error.response.status,
      });
    }
    console.error(`Admin request failed (${method} /admin/${path[0]})`);
    return NextResponse.json(
      { error: "Admin request failed" },
      { status: 500 }
    );
  }
}

export function GET(req: NextRequest, context: RouteContext) {
  return forward(req, context, "GET");
}

export function POST(req: NextRequest, context: RouteContext) {
  return forward(req, context, "POST");
}

export function DELETE(req: NextRequest, context: RouteContext) {
  return forward(req, context, "DELETE");
}
