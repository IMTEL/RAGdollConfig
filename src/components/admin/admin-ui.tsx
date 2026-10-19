"use client";

import { ReactNode, useState } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { adminErrorMessage, errorStatus, isForbidden } from "@/lib/admin";

/** Shown when the backend answers 403: the user isn't an admin. */
export function AdminForbidden() {
  return (
    <Card className="mx-auto max-w-xl">
      <CardContent className="flex items-start gap-3 py-6">
        <ShieldAlert className="text-destructive mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-medium">You need the ragdoll-admin role</p>
          <p className="text-muted-foreground mt-1 text-sm">
            This page is only for RAGdoll administrators. Ask an administrator
            to give you the role in Keycloak, then log in again.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

/** A failed page load: 403 gets the role notice, others the error text. */
export function AdminLoadError({
  error,
  notFound = "Not found",
}: {
  error: unknown;
  notFound?: string;
}) {
  if (isForbidden(error)) return <AdminForbidden />;
  const message =
    errorStatus(error) === 404 ? notFound : adminErrorMessage(error);
  return <InlineError message={message} />;
}

export function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="border-destructive/50 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border px-3 py-2 text-sm"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export interface ConfirmRequest {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  /** Extra content between the description and the buttons. */
  body?: ReactNode;
  /** Disables the confirm button, e.g. until a name is typed. */
  confirmDisabled?: boolean;
  run: () => Promise<unknown>;
}

/**
 * A controlled confirm dialog for one admin action. It stays open while the
 * action runs and shows the backend's error inline if it fails; it closes
 * only on success.
 */
export function ConfirmActionDialog({
  request,
  onClose,
}: {
  request: ConfirmRequest | null;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setError(null);
    onClose();
  };

  const confirm = async () => {
    if (!request) return;
    setBusy(true);
    setError(null);
    try {
      await request.run();
      setBusy(false);
      onClose();
    } catch (err) {
      setError(adminErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <AlertDialog
      open={request !== null}
      onOpenChange={(open) => !open && close()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{request?.title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{request?.description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {request?.body}
        <InlineError message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          {/* A plain button, not AlertDialogAction, so the dialog stays open
              until the request has finished. */}
          <Button
            variant={request?.destructive ? "destructive" : "default"}
            disabled={busy || request?.confirmDisabled}
            onClick={confirm}
          >
            {busy ? "Working…" : request?.confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

export function userLabel(
  user: { name: string | null; email: string | null; id: string } | null
): string {
  if (!user) return "—";
  return user.name || user.email || user.id;
}
