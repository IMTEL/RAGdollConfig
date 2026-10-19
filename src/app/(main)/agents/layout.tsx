"use client";
import { AgentProvider } from "./agent_provider";

// The QueryClientProvider lives in the (main) layout.
export default function AgentsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AgentProvider>{children}</AgentProvider>;
}
