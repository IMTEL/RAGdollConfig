"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Info,
  KeyRound,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";

import {
  AdminLoadError,
  ConfirmActionDialog,
  ConfirmRequest,
  InlineError,
  formatBytes,
  formatDate,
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  AdminAccessKey,
  AdminAgentDetail,
  AdminUserRef,
  adminErrorMessage,
  adminKeys,
  adminPath,
  adminRequest,
  useAdminAction,
  useAdminAgent,
  useAdminMe,
} from "@/lib/admin";

/** A user picked in the search box. */
interface PickedUser {
  id: string;
  name: string | null;
  email: string | null;
}

/** The action waiting for confirmation. */
type PendingAction =
  | { kind: "disable" }
  | { kind: "enable" }
  | { kind: "delete" }
  | { kind: "transfer"; user: PickedUser }
  | { kind: "add-collaborator"; user: PickedUser }
  | { kind: "remove-collaborator"; user: AdminUserRef }
  | { kind: "revoke-key"; accessKey: AdminAccessKey }
  | { kind: "revoke-all-keys" };

const SELF_ACCESS_NOTICE =
  "Adding yourself as a collaborator or owner gives you normal access to " +
  "this agent's content (prompt, roles and documents). The action is " +
  "recorded in the audit log and marked as done on yourself.";

export default function AdminAgentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useAdminAgent(id);
  const me = useAdminMe().data;
  const adminAction = useAdminAction();

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [keepPreviousOwner, setKeepPreviousOwner] = useState(true);

  const openAction = (action: PendingAction) => {
    setConfirmName("");
    setKeepPreviousOwner(true);
    setPending(action);
  };

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-6">
        <BackLink />
        <AdminLoadError error={query.error} notFound="Agent not found" />
      </div>
    );
  }

  const agent = query.data;
  const agentPath = (...rest: string[]) =>
    adminPath("agents", agent.id, ...rest);
  const meAsUser: PickedUser | null = me
    ? { id: me.user_id, name: me.name, email: me.email }
    : null;
  const isSelf = (userId: string) => me?.user_id === userId;

  const deleteAgent = async () => {
    // Not through adminAction: refetching this agent would only give 404.
    await adminRequest("DELETE", agentPath(), { confirm_name: confirmName });
    queryClient.removeQueries({ queryKey: adminKeys.agent(agent.id) });
    await queryClient.invalidateQueries({
      queryKey: adminKeys.all,
      predicate: (q) => q.queryKey[1] !== "me",
    });
    router.push("/admin/agents");
  };

  const buildRequest = (action: PendingAction): ConfirmRequest => {
    switch (action.kind) {
      case "disable":
        return {
          title: `Disable "${agent.name}"?`,
          description:
            "Chat and every access-key call for this agent are blocked, and no keys can be created or revealed. Owners and collaborators can still edit, fix and delete it, but only an admin can enable it again.",
          confirmLabel: "Disable agent",
          destructive: true,
          run: () => adminAction("POST", agentPath("disable")),
        };
      case "enable":
        return {
          title: `Enable "${agent.name}"?`,
          description: "The agent can be used again for chat and access keys.",
          confirmLabel: "Enable agent",
          run: () => adminAction("POST", agentPath("enable")),
        };
      case "delete":
        return {
          title: `Delete "${agent.name}"?`,
          description:
            "This permanently deletes the agent with its documents, chunks, vectors, progress records and access keys, and removes it from every user. It can't be undone.",
          confirmLabel: "Delete agent",
          destructive: true,
          confirmDisabled: confirmName !== agent.name,
          body: (
            <div className="space-y-2">
              <Label htmlFor="confirm-name">
                Type the agent&apos;s name{" "}
                <span className="font-mono font-semibold">{agent.name}</span> to
                confirm
              </Label>
              <Input
                id="confirm-name"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                autoComplete="off"
              />
            </div>
          ),
          run: deleteAgent,
        };
      case "transfer": {
        const usesStoredKey =
          agent.uses_stored_llm_key || agent.uses_stored_embedding_key;
        return {
          title: "Transfer ownership?",
          description: (
            <>
              <span className="font-medium">{userLabel(action.user)}</span>{" "}
              becomes the owner of &quot;{agent.name}&quot;
              {agent.owner ? (
                <>
                  {" "}
                  instead of{" "}
                  <span className="font-medium">{userLabel(agent.owner)}</span>
                </>
              ) : null}
              .
            </>
          ),
          confirmLabel: "Transfer ownership",
          body: (
            <div className="space-y-3">
              {agent.owner && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="keep-previous-owner"
                    checked={keepPreviousOwner}
                    onCheckedChange={(checked) =>
                      setKeepPreviousOwner(checked === true)
                    }
                  />
                  <Label htmlFor="keep-previous-owner">
                    Keep the previous owner as a collaborator
                  </Label>
                </div>
              )}
              {usesStoredKey && (
                <Warning>
                  This agent uses a provider key stored by the current owner (
                  {storedKeyKinds(agent)}). After the transfer it no longer
                  resolves, and the new owner must enter a key before the agent
                  works again.
                </Warning>
              )}
              {isSelf(action.user.id) && <Notice>{SELF_ACCESS_NOTICE}</Notice>}
            </div>
          ),
          run: () =>
            adminAction("POST", agentPath("owner"), {
              user_id: action.user.id,
              keep_previous_owner_as_collaborator: keepPreviousOwner,
            }),
        };
      }
      case "add-collaborator":
        return {
          title: "Add collaborator?",
          description: (
            <>
              <span className="font-medium">{userLabel(action.user)}</span> gets
              collaborator access to &quot;{agent.name}&quot;.
            </>
          ),
          confirmLabel: "Add collaborator",
          body: isSelf(action.user.id) ? (
            <Notice>{SELF_ACCESS_NOTICE}</Notice>
          ) : undefined,
          run: () =>
            adminAction("POST", agentPath("collaborators"), {
              user_id: action.user.id,
            }),
        };
      case "remove-collaborator":
        return {
          title: "Remove collaborator?",
          description: (
            <>
              <span className="font-medium">{userLabel(action.user)}</span>{" "}
              loses access to &quot;{agent.name}&quot;.
            </>
          ),
          confirmLabel: "Remove collaborator",
          destructive: true,
          run: () =>
            adminAction("DELETE", agentPath("collaborators", action.user.id)),
        };
      case "revoke-key":
        return {
          title: "Revoke access key?",
          description: (
            <>
              The key{" "}
              <span className="font-medium">{action.accessKey.name}</span>
              {action.accessKey.prefix
                ? ` (${action.accessKey.prefix}…)`
                : ""}{" "}
              stops working at once. This can&apos;t be undone.
            </>
          ),
          confirmLabel: "Revoke key",
          destructive: true,
          run: () =>
            adminAction(
              "DELETE",
              agentPath("access-keys", action.accessKey.id)
            ),
        };
      case "revoke-all-keys":
        return {
          title: "Revoke all access keys?",
          description: `All ${agent.access_keys.length} access key(s) of "${agent.name}" stop working at once. This can't be undone.`,
          confirmLabel: "Revoke all keys",
          destructive: true,
          run: () => adminAction("DELETE", agentPath("access-keys")),
        };
    }
  };

  return (
    <div className="space-y-6">
      <BackLink />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">{agent.name}</h1>
            {agent.disabled ? (
              <Badge variant="destructive">Disabled by an administrator</Badge>
            ) : (
              <Badge variant="secondary">Active</Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            {agent.description || "No description"}
          </p>
          <p className="text-muted-foreground mt-1 font-mono text-xs">
            {agent.id}
          </p>
        </div>
        <div className="flex gap-2">
          {agent.disabled ? (
            <Button
              variant="outline"
              onClick={() => openAction({ kind: "enable" })}
            >
              Enable
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => openAction({ kind: "disable" })}
            >
              Disable
            </Button>
          )}
          <Button
            variant="destructive"
            onClick={() => openAction({ kind: "delete" })}
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Configuration</CardTitle>
          <CardDescription>
            Read-only. Prompts, role texts and document contents are not shown
            here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Field label="LLM">
              {agent.llm_provider} / {agent.llm_model}
            </Field>
            <Field label="Embedding model">{agent.embedding_model}</Field>
            <Field label="Knowledge scope">{agent.knowledge_scope}</Field>
            <Field label="On retrieval error">{agent.on_retrieval_error}</Field>
            <Field label="LLM API key">
              <KeyStatus
                has={agent.has_llm_api_key}
                invalid={agent.llm_api_key_invalid}
                stored={agent.uses_stored_llm_key}
              />
            </Field>
            <Field label="Embedding API key">
              <KeyStatus
                has={agent.has_embedding_api_key}
                invalid={agent.embedding_api_key_invalid}
                stored={agent.uses_stored_embedding_key}
              />
            </Field>
            <Field label="Roles">
              {agent.role_names.length ? agent.role_names.join(", ") : "—"}
            </Field>
            <Field label="Last updated">{formatDate(agent.last_updated)}</Field>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>
            Transfer ownership or manage collaborators.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Notice>{SELF_ACCESS_NOTICE}</Notice>

          <div>
            <p className="text-muted-foreground text-xs font-medium uppercase">
              Owner
            </p>
            <p className="mt-1 text-sm">
              {agent.owner ? (
                <UserText user={agent.owner} you={isSelf(agent.owner.id)} />
              ) : (
                <span className="text-muted-foreground">No owner</span>
              )}
            </p>
          </div>

          <div>
            <p className="text-muted-foreground text-xs font-medium uppercase">
              Collaborators ({agent.collaborators.length})
            </p>
            {agent.collaborators.length === 0 ? (
              <p className="text-muted-foreground mt-1 text-sm">None</p>
            ) : (
              <ul className="mt-1 divide-y rounded-md border">
                {agent.collaborators.map((user) => (
                  <li
                    key={user.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                  >
                    <UserText user={user} you={isSelf(user.id)} />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        openAction({ kind: "remove-collaborator", user })
                      }
                    >
                      <X className="h-4 w-4" />
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <UserPicker
            ownerId={agent.owner?.id ?? null}
            collaboratorIds={agent.collaborators.map((c) => c.id)}
            me={meAsUser}
            onTransfer={(user) => openAction({ kind: "transfer", user })}
            onAddCollaborator={(user) =>
              openAction({ kind: "add-collaborator", user })
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Documents ({agent.documents.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {agent.documents.length === 0 ? (
            <p className="text-muted-foreground text-sm">No documents.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Kind</TableHead>
                  <TableHead className="text-right">Size</TableHead>
                  <TableHead className="text-right">Chunks</TableHead>
                  <TableHead>Uploaded</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agent.documents.map((doc) => (
                  <TableRow key={doc.id}>
                    <TableCell className="font-medium">{doc.name}</TableCell>
                    <TableCell>{doc.kind}</TableCell>
                    <TableCell className="text-right">
                      {formatBytes(doc.size_bytes)}
                    </TableCell>
                    <TableCell className="text-right">
                      {doc.chunk_count}
                    </TableCell>
                    <TableCell>{formatDate(doc.created_at)}</TableCell>
                    <TableCell>{formatDate(doc.updated_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle>Access keys ({agent.access_keys.length})</CardTitle>
            <CardDescription>
              Only metadata is shown; keys themselves are never sent here.
            </CardDescription>
          </div>
          {agent.access_keys.length > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => openAction({ kind: "revoke-all-keys" })}
            >
              Revoke all
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {agent.access_keys.length === 0 ? (
            <p className="text-muted-foreground text-sm">No access keys.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Prefix</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Last used</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {agent.access_keys.map((key) => (
                  <TableRow key={key.id}>
                    <TableCell className="font-mono">
                      {key.prefix ? `${key.prefix}…` : "—"}
                    </TableCell>
                    <TableCell>{key.name}</TableCell>
                    <TableCell>
                      {key.expiry_date ? formatDate(key.expiry_date) : "Never"}
                    </TableCell>
                    <TableCell>
                      {key.last_use ? formatDate(key.last_use) : "Never"}
                    </TableCell>
                    <TableCell>{formatDate(key.created)}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          openAction({ kind: "revoke-key", accessKey: key })
                        }
                      >
                        <KeyRound className="h-4 w-4" />
                        Revoke
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmActionDialog
        request={pending ? buildRequest(pending) : null}
        onClose={() => setPending(null)}
      />
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/admin/agents"
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
    >
      <ArrowLeft className="h-4 w-4" />
      All agents
    </Link>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs font-medium uppercase">
        {label}
      </dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function KeyStatus({
  has,
  invalid,
  stored,
}: {
  has: boolean;
  invalid: boolean;
  stored: boolean;
}) {
  if (invalid) return <Badge variant="destructive">Needs re-entry</Badge>;
  if (!has) return <span className="text-muted-foreground">None</span>;
  return <span>Set{stored ? " (stored key of the owner)" : ""}</span>;
}

function storedKeyKinds(agent: AdminAgentDetail): string {
  const kinds = [];
  if (agent.uses_stored_llm_key) kinds.push("LLM");
  if (agent.uses_stored_embedding_key) kinds.push("embedding");
  return kinds.join(" and ");
}

function UserText({ user, you }: { user: AdminUserRef; you: boolean }) {
  return (
    <span>
      <span className="font-medium">{user.name || user.id}</span>
      {user.email && (
        <span className="text-muted-foreground"> · {user.email}</span>
      )}
      {you && (
        <Badge variant="outline" className="ml-2">
          You
        </Badge>
      )}
    </span>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-muted text-muted-foreground flex items-start gap-2 rounded-md px-3 py-2 text-sm">
      <Info className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

/**
 * Finds a user with the existing /api/search-users proxy, then offers to
 * make them owner or collaborator. That search leaves out the signed-in
 * user, so the admin picks themselves with a separate button.
 */
function UserPicker({
  ownerId,
  collaboratorIds,
  me,
  onTransfer,
  onAddCollaborator,
}: {
  ownerId: string | null;
  collaboratorIds: string[];
  me: PickedUser | null;
  onTransfer: (user: PickedUser) => void;
  onAddCollaborator: (user: PickedUser) => void;
}) {
  const [queryText, setQueryText] = useState("");
  const [results, setResults] = useState<PickedUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isCollaborator = (userId: string) => collaboratorIds.includes(userId);

  useEffect(() => {
    const q = queryText.trim();
    if (q.length < 2) {
      setResults([]);
      setError(null);
      return;
    }
    let cancelled = false;
    const timeout = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(
          `/api/search-users?q=${encodeURIComponent(q)}`
        );
        const data = await response.json().catch(() => null);
        if (cancelled) return;
        if (!response.ok) {
          setError(
            typeof data?.detail === "string"
              ? data.detail
              : "User search failed"
          );
          setResults([]);
          return;
        }
        setError(null);
        setResults(Array.isArray(data) ? (data as PickedUser[]) : []);
      } catch (err) {
        if (!cancelled) setError(adminErrorMessage(err));
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [queryText]);

  return (
    <div className="space-y-2">
      <Label htmlFor="user-search">Find a user</Label>
      <div className="relative">
        <Search className="text-muted-foreground absolute top-2.5 left-2.5 h-4 w-4" />
        <Input
          id="user-search"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Name or email (at least 2 characters)"
          className="pl-8"
          autoComplete="off"
        />
      </div>
      <InlineError message={error} />
      {searching && <p className="text-muted-foreground text-sm">Searching…</p>}
      {!searching &&
        queryText.trim().length >= 2 &&
        results.length === 0 &&
        !error && (
          <p className="text-muted-foreground text-sm">No matching users.</p>
        )}
      <ul className="divide-y rounded-md border empty:hidden">
        {results.map((user) => (
          <PickerRow
            key={user.id}
            user={user}
            isOwner={user.id === ownerId}
            isCollaborator={isCollaborator(user.id)}
            onTransfer={onTransfer}
            onAddCollaborator={onAddCollaborator}
          />
        ))}
      </ul>
      {me && me.id !== ownerId && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-muted-foreground text-sm">Yourself:</span>
          {!isCollaborator(me.id) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onAddCollaborator(me)}
            >
              <UserPlus className="h-4 w-4" />
              Add me as collaborator
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => onTransfer(me)}>
            Make me owner
          </Button>
        </div>
      )}
    </div>
  );
}

function PickerRow({
  user,
  isOwner,
  isCollaborator,
  onTransfer,
  onAddCollaborator,
}: {
  user: PickedUser;
  isOwner: boolean;
  isCollaborator: boolean;
  onTransfer: (user: PickedUser) => void;
  onAddCollaborator: (user: PickedUser) => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
      <span>
        <span className="font-medium">{user.name || user.id}</span>
        {user.email && (
          <span className="text-muted-foreground"> · {user.email}</span>
        )}
      </span>
      {isOwner ? (
        <Badge variant="secondary">Owner</Badge>
      ) : (
        <span className="flex items-center gap-2">
          {isCollaborator ? (
            <Badge variant="secondary">Collaborator</Badge>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onAddCollaborator(user)}
            >
              <UserPlus className="h-4 w-4" />
              Add as collaborator
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => onTransfer(user)}>
            Make owner
          </Button>
        </span>
      )}
    </li>
  );
}
