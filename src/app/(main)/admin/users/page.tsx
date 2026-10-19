"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";

import {
  AdminLoadError,
  InlineError,
  userLabel,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  adminErrorMessage,
  isForbidden,
  useAdminAdmins,
  useAdminUsers,
} from "@/lib/admin";

const PAGE_SIZE = 25;

/** Read-only list of the people holding the ragdoll-admin role. */
function AdminsPanel() {
  const query = useAdminAdmins();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Admins</CardTitle>
        <CardDescription>
          Admin membership is managed in Keycloak.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <Skeleton className="h-5 w-48" />
        ) : query.isError ? (
          // A 403 is already explained by the users table below.
          isForbidden(query.error) ? null : (
            <InlineError message={adminErrorMessage(query.error)} />
          )
        ) : query.data.length === 0 ? (
          <p className="text-muted-foreground text-sm">No admins found.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {query.data.map((admin) => (
              <li key={admin.id}>
                <Link
                  href={`/admin/users/${encodeURIComponent(admin.id)}`}
                  className="font-medium hover:underline"
                >
                  {userLabel(admin)}
                </Link>
                {admin.email && admin.name && (
                  <span className="text-muted-foreground"> {admin.email}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminUsersPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [skip, setSkip] = useState(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setSkip(0);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  const query = useAdminUsers({ search, skip, limit: PAGE_SIZE });
  const total = query.data?.total ?? 0;
  const items = query.data?.items ?? [];

  if (query.isError && !query.data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">Users (admin)</h1>
        <AdminLoadError error={query.error} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Users (admin)</h1>
        <p className="text-muted-foreground text-sm">
          Every user in RAGdoll. Open one to see their agents or disable their
          account.
        </p>
      </div>

      <AdminsPanel />

      <div className="relative max-w-sm">
        <Search className="text-muted-foreground absolute top-2.5 left-2.5 h-4 w-4" />
        <Input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by name or email"
          className="pl-8"
          aria-label="Search users"
        />
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Provider</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Owned</TableHead>
            <TableHead className="text-right">Collaborating</TableHead>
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
            : items.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/admin/users/${encodeURIComponent(user.id)}`}
                      className="hover:underline"
                    >
                      {userLabel(user)}
                    </Link>
                  </TableCell>
                  <TableCell>{user.email ?? "—"}</TableCell>
                  <TableCell>{user.auth_provider}</TableCell>
                  <TableCell>
                    {user.disabled ? (
                      <Badge variant="destructive">Disabled</Badge>
                    ) : (
                      <Badge variant="secondary">Active</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {user.owned_agent_count}
                  </TableCell>
                  <TableCell className="text-right">
                    {user.collaborating_agent_count}
                  </TableCell>
                </TableRow>
              ))}
          {!query.isPending && items.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={6}
                className="text-muted-foreground py-6 text-center"
              >
                No users found.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {query.isError && <AdminLoadError error={query.error} />}

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {total === 0
            ? "0 users"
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
