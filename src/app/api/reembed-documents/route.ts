import axios, { AxiosError } from "axios";
import { NextRequest, NextResponse } from "next/server";

import { getSessionToken } from "@/lib/hooks/token";

const BACKEND_API_URL = process.env.BACKEND_API_URL!;

/**
 * Starts re-embedding an agent's documents with its current (saved) embedding model.
 * Answers RAGdoll's { task_id, chunks, embedding_model }; follow the task with
 * /api/upload-status?taskId=...
 */
export async function POST(req: NextRequest) {
  const sessionToken = await getSessionToken(req);
  if (!sessionToken) {
    return NextResponse.json({ error: "No access token" }, { status: 401 });
  }

  const { agentId } = ((await req.json().catch(() => ({}))) ?? {}) as {
    agentId?: string;
  };
  if (!agentId) {
    return NextResponse.json({ error: "Missing agentId" }, { status: 400 });
  }

  try {
    const upstream = await axios.post(
      `${BACKEND_API_URL}/documents/reembed`,
      null,
      {
        params: { agent_id: agentId },
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          Accept: "application/json",
        },
      }
    );
    return NextResponse.json(upstream.data, { status: upstream.status });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<{ detail?: string }>;
      const status = axiosError.response?.status ?? 500;
      const detail = axiosError.response?.data?.detail ?? axiosError.message;
      return NextResponse.json({ error: detail }, { status });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
