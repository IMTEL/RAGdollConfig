"use client";

import axios from "axios";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type State =
  | { kind: "idle" }
  | { kind: "running"; percent: number; message: string; model: string }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string };

const POLL_MS = 1500;

function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      { error?: string; detail?: string } | undefined;
    return data?.error ?? data?.detail ?? error.message;
  }
  return error instanceof Error ? error.message : "Unknown error";
}

/**
 * Re-embeds the agent's documents with its saved embedding model, from the text RAGdoll
 * already stores. Needed after changing the embedding model: until then the old embeddings
 * do not match, and chatting with the agent fails ("Error communicating with agent").
 */
export function UpdateEmbeddingsButton({
  agentId,
  hasDocuments,
}: {
  agentId: string;
  hasDocuments: boolean;
}) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const cancelled = useRef(false);

  useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true;
    };
  }, []);

  const follow = useCallback(async (taskId: string, model: string) => {
    while (!cancelled.current) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      try {
        const { data } = await axios.get("/api/upload-status", {
          params: { taskId },
        });
        if (data.status === "complete") {
          setState({
            kind: "done",
            message: data.message ?? `Updated to ${model}`,
          });
          return;
        }
        if (data.status === "error" || data.status === "failed") {
          setState({
            kind: "error",
            message: data.message ?? "Updating the embeddings failed",
          });
          return;
        }
        setState({
          kind: "running",
          percent: data.progress_percent ?? 0,
          message: data.message ?? "Updating...",
          model,
        });
      } catch (error) {
        setState({ kind: "error", message: errorMessage(error) });
        return;
      }
    }
  }, []);

  const start = useCallback(async () => {
    setState({
      kind: "running",
      percent: 0,
      message: "Starting...",
      model: "",
    });
    try {
      const { data } = await axios.post("/api/reembed-documents", { agentId });
      setState({
        kind: "running",
        percent: 0,
        message: `Updating ${data.chunks} chunks...`,
        model: data.embedding_model,
      });
      await follow(data.task_id, data.embedding_model);
    } catch (error) {
      setState({ kind: "error", message: errorMessage(error) });
    }
  }, [agentId, follow]);

  const running = state.kind === "running";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          onClick={start}
          disabled={!agentId || !hasDocuments || running}
          title="Recompute the documents' embeddings with the agent's saved embedding model"
        >
          {running ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          Update embeddings
        </Button>
        <span className="text-muted-foreground text-xs">
          After changing the embedding model. Save the agent first.
        </span>
      </div>
      {state.kind === "running" && (
        <p className="text-muted-foreground text-sm" role="status">
          {state.model ? `${state.model}: ` : ""}
          {state.message} ({state.percent}%)
        </p>
      )}
      {state.kind === "done" && (
        <p
          className="flex items-center gap-2 text-sm text-green-700 dark:text-green-500"
          role="status"
        >
          <CheckCircle2 className="h-4 w-4" />
          {state.message}
        </p>
      )}
      {state.kind === "error" && (
        <p
          className="flex items-start gap-2 text-sm text-red-600 dark:text-red-500"
          role="alert"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          {state.message}
        </p>
      )}
    </div>
  );
}
