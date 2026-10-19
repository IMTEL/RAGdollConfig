"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { AdminLoadError, formatDate } from "@/components/admin/admin-ui";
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
import { AuditAction, AuditEntry, useAuditPage } from "@/lib/admin";

const PAGE_SIZE = 50;

const ACTIONS: AuditAction[] = [
  "agent.disable",
  "agent.enable",
  "agent.delete",
  "agent.transfer_owner",
  "agent.add_collaborator",
  "agent.remove_collaborator",
  "agent.revoke_access_key",
  "agent.revoke_all_access_keys",
  "user.disable",
  "user.enable",
];

function useDebounced(value: string): string {
  const [debounced, setDebounced] = useState(value.trim());
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [value]);
  return debounced;
}

function TargetCell({ entry }: { entry: AuditEntry }) {
  const name = entry.target_name || entry.target_id;
  // Deleted agents no longer have a page to link to.
  if (entry.action === "agent.delete") return <>{name}</>;
  return (
    <Link
      href={`/admin/${entry.target_type}s/${encodeURIComponent(entry.target_id)}`}
      className="hover:underline"
    >
      {name}
    </Link>
  );
}

export default function AdminAuditPage() {
  const [actorInput, setActorInput] = useState("");
  const [targetInput, setTargetInput] = useState("");
  const [action, setAction] = useState("");
  const [skip, setSkip] = useState(0);
  const actorId = useDebounced(actorInput);
  const targetId = useDebounced(targetInput);

  // Any filter change starts again from the first page.
  const [prevFilters, setPrevFilters] = useState({ actorId, targetId, action });
  if (
    prevFilters.actorId !== actorId ||
    prevFilters.targetId !== targetId ||
    prevFilters.action !== action
  ) {
    setPrevFilters({ actorId, targetId, action });
    setSkip(0);
  }

  const query = useAuditPage({
    actor_id: actorId,
    action,
    target_id: targetId,
    skip,
    limit: PAGE_SIZE,
  });
  const total = query.data?.total ?? 0;
  const items = query.data?.items ?? [];

  if (query.isError && !query.data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Audit log</h1>
        <AdminLoadError error={query.error} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Audit log</h1>
        <p className="text-muted-foreground text-sm">
          Every admin action, newest first. Entries cannot be changed or
          deleted.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Input
          value={actorInput}
          onChange={(e) => setActorInput(e.target.value)}
          placeholder="Actor user id"
          className="max-w-xs"
          aria-label="Filter by actor id"
        />
        <select
          value={action}
          onChange={(e) => setAction(e.target.value)}
          aria-label="Filter by action"
          className="border-input bg-background h-9 rounded-md border px-3 text-sm"
        >
          <option value="">All actions</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <Input
          value={targetInput}
          onChange={(e) => setTargetInput(e.target.value)}
          placeholder="Target id"
          className="max-w-xs"
          aria-label="Filter by target id"
        />
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Time</TableHead>
            <TableHead>Actor</TableHead>
            <TableHead>Action</TableHead>
            <TableHead>Target</TableHead>
            <TableHead>Summary</TableHead>
            <TableHead>Outcome</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {query.isPending
            ? Array.from({ length: 5 }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            : items.map((entry, index) => (
                <TableRow key={entry.id ?? `${entry.timestamp}-${index}`}>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(entry.timestamp)}
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/users/${encodeURIComponent(entry.actor_id)}`}
                      className="hover:underline"
                    >
                      {entry.actor_email || entry.actor_id}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-xs">{entry.action}</span>
                    {entry.self_action && (
                      <Badge variant="outline" className="ml-2">
                        self_action
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <TargetCell entry={entry} />
                  </TableCell>
                  <TableCell className="max-w-md whitespace-normal">
                    {entry.summary}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        entry.outcome === "failure"
                          ? "destructive"
                          : "secondary"
                      }
                    >
                      {entry.outcome}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
          {!query.isPending && items.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={6}
                className="text-muted-foreground py-6 text-center"
              >
                No audit entries found.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {query.isError && <AdminLoadError error={query.error} />}

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {total === 0
            ? "0 entries"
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
