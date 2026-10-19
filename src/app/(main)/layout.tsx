"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import { SidebarLayout } from "@/components/layouts/sidebar-layout";
// Redirects to /login when an /api/* call returns 401 (session expired).
import "@/lib/session-expiry";

/**export const metadata: Metadata = {
  title: "RAGdoll Config",
  description: "Configuration interface for RAGdoll",
};*/

export default function MainLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // One query client for every page in this segment, and for the sidebar,
  // which asks whether the user is an admin.
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <SidebarLayout>{children}</SidebarLayout>
    </QueryClientProvider>
  );
}
