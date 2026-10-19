"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";

import {
  AdminLoadError,
  formatDate,
  userLabel,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminAgents } from "@/lib/admin";

const PAGE_SIZE = 25;

export default function AdminAgentsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [skip, setSkip] = useState(0);

  // Search after typing stops, and start again from the first page.
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setSkip(0);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const query = useAdminAgents({ search, skip, limit: PAGE_SIZE });
  const total = query.data?.total ?? 0;
  const items = query.data?.items ?? [];

  if (query.isError && !query.data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Agents (admin)</h1>
        <AdminLoadError error={query.error} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Agents (admin)</h1>
        <p className="text-muted-foreground text-sm">
          Every agent in RAGdoll. Open one to manage its owner, collaborators,
          access keys and status.
        </p>
      </div>

      <div className="relative max-w-sm">
        <Search className="text-muted-foreground absolute top-2.5 left-2.5 h-4 w-4" />
        <Input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by agent name"
          className="pl-8"
          aria-label="Search agents"
        />
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Owner</TableHead>
            <TableHead className="text-right">Collaborators</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Documents</TableHead>
            <TableHead>Provider / model</TableHead>
            <TableHead>Last updated</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {query.isPending
            ? Array.from({ length: 5 }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            : items.map((agent) => (
                <TableRow key={agent.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/admin/agents/${encodeURIComponent(agent.id)}`}
                      className="hover:underline"
                    >
                      {agent.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {agent.owner ? (
                      <span title={agent.owner.email ?? undefined}>
                        {userLabel(agent.owner)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">No owner</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {agent.collaborator_count}
                  </TableCell>
                  <TableCell>
                    {agent.disabled ? (
                      <Badge variant="destructive">Disabled</Badge>
                    ) : (
                      <Badge variant="secondary">Active</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {agent.document_count}
                  </TableCell>
                  <TableCell>
                    {agent.llm_provider} / {agent.llm_model}
                  </TableCell>
                  <TableCell>{formatDate(agent.last_updated)}</TableCell>
                </TableRow>
              ))}
          {!query.isPending && items.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={7}
                className="text-muted-foreground py-6 text-center"
              >
                No agents found.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {query.isError && <AdminLoadError error={query.error} />}

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {total === 0
            ? "0 agents"
            : `${skip + 1}–${Math.min(skip + PAGE_SIZE, total)} of ${total}`}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={skip === 0 || query.isFetching}
            onClick={() => setSkip(Math.max(skip - PAGE_SIZE, 0))}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={skip + PAGE_SIZE >= total || query.isFetching}
            onClick={() => setSkip(skip + PAGE_SIZE)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
