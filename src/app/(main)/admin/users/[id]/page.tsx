"use client";

import { use, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";

import {
  AdminLoadError,
  ConfirmActionDialog,
  ConfirmRequest,
  userLabel,
} from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AdminAgentRef,
  adminPath,
  useAdminAction,
  useAdminMe,
  useAdminUser,
} from "@/lib/admin";

function AgentList({
  title,
  agents,
  empty,
}: {
  title: string;
  agents: AdminAgentRef[];
  empty: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {agents.length === 0 ? (
          <p className="text-muted-foreground text-sm">{empty}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {agents.map((agent) => (
              <li key={agent.id} className="flex items-center gap-2">
                <Link
                  href={`/admin/agents/${encodeURIComponent(agent.id)}`}
                  className="font-medium hover:underline"
                >
                  {agent.name || agent.id}
                </Link>
                {agent.disabled && (
                  <Badge variant="destructive">Disabled</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const query = useAdminUser(id);
  const me = useAdminMe().data;
  const adminAction = useAdminAction();
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const back = (
    <Link
      href="/admin/users"
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
    >
      <ArrowLeft className="h-4 w-4" /> All users
    </Link>
  );

  if (query.isPending) {
    return (
      <div className="space-y-6">
        {back}
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="space-y-6">
        {back}
        <AdminLoadError error={query.error} notFound="User not found" />
      </div>
    );
  }

  const user = query.data;
  const isSelf = me?.user_id === user.id;
  const activeOwned = user.owned_agents.filter((agent) => !agent.disabled);
  const inUse = `${activeOwned.length} agent${activeOwned.length === 1 ? "" : "s"} still in use`;

  const userPath = (action: string) => adminPath("users", user.id, action);
  const label = userLabel(user);

  const askDisable = () =>
    setConfirm({
      title: `Disable ${label}?`,
      description: (
        <>
          <p>
            {label} will no longer be able to use RAGdoll. Their agents are not
            changed.
          </p>
          {activeOwned.length > 0 && (
            <p className="mt-2">
              {inUse}: they stay active under this user unless you disable or
              transfer them.
            </p>
          )}
        </>
      ),
      confirmLabel: "Disable user",
      destructive: true,
      run: () => adminAction("POST", userPath("disable")),
    });

  const askEnable = () =>
    setConfirm({
      title: `Enable ${label}?`,
      description: `${label} will be able to use RAGdoll again.`,
      confirmLabel: "Enable user",
      run: () => adminAction("POST", userPath("enable")),
    });

  return (
    <div className="space-y-6">
      {back}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">{label}</h1>
            {user.disabled ? (
              <Badge variant="destructive">Disabled</Badge>
            ) : (
              <Badge variant="secondary">Active</Badge>
            )}
            {isSelf && <Badge variant="outline">You</Badge>}
          </div>
          <p className="text-muted-foreground text-sm">
            {user.email ?? "No email"} · {user.auth_provider}
          </p>
        </div>
        {!isSelf &&
          (user.disabled ? (
            <Button onClick={askEnable}>Enable user</Button>
          ) : (
            <Button variant="destructive" onClick={askDisable}>
              Disable user
            </Button>
          ))}
      </div>

      {activeOwned.length > 0 && (
        <Card>
          <CardContent className="flex items-start gap-2 py-4 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{inUse}</span>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <AgentList
          title={`Owned agents (${user.owned_agents.length})`}
          agents={user.owned_agents}
          empty="Owns no agents."
        />
        <AgentList
          title={`Collaborating on (${user.collaborating_agents.length})`}
          agents={user.collaborating_agents}
          empty="Not a collaborator on any agent."
        />
      </div>

      <ConfirmActionDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
