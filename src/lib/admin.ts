"use client";

import axios from "axios";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";

/*
 * Client side of the admin section. Types mirror the backend's admin
 * response models (src/models/admin.py in RAGdoll). All calls go through the
 * /api/admin/[...path] proxy; the backend enforces the ragdoll-admin role.
 */

export interface AdminMe {
  user_id: string;
  name: string | null;
  email: string | null;
  is_admin: boolean;
}

export interface AdminUserRef {
  id: string;
  name: string | null;
  email: string | null;
}

export interface AdminAgentRef {
  id: string;
  name: string | null;
  disabled: boolean;
}

export interface AdminDocument {
  id: string;
  name: string;
  kind: string;
  size_bytes: number;
  created_at: string | null;
  updated_at: string | null;
  chunk_count: number;
}

export interface AdminAccessKey {
  id: string;
  name: string;
  prefix: string | null;
  expiry_date: string | null;
  created: string | null;
  last_use: string | null;
  view_once: boolean;
  revealable: boolean;
}

export interface AdminAgentSummary {
  id: string;
  name: string;
  description: string;
  owner: AdminUserRef | null;
  collaborator_count: number;
  disabled: boolean;
  llm_provider: string;
  llm_model: string;
  document_count: number;
  last_updated: string | null;
}

export interface AdminAgentDetail extends AdminAgentSummary {
  collaborators: AdminUserRef[];
  role_names: string[];
  embedding_model: string;
  knowledge_scope: string;
  on_retrieval_error: string;
  has_llm_api_key: boolean;
  has_embedding_api_key: boolean;
  llm_api_key_invalid: boolean;
  embedding_api_key_invalid: boolean;
  uses_stored_llm_key: boolean;
  uses_stored_embedding_key: boolean;
  documents: AdminDocument[];
  access_keys: AdminAccessKey[];
}

export interface AdminUserSummary {
  id: string;
  name: string | null;
  email: string | null;
  auth_provider: string;
  disabled: boolean;
  owned_agent_count: number;
  collaborating_agent_count: number;
}

export interface AdminUserDetail extends AdminUserSummary {
  owned_agents: AdminAgentRef[];
  collaborating_agents: AdminAgentRef[];
}

export interface AdminUserActionResult extends AdminUserDetail {
  keycloak_updated: boolean;
}

export type AuditAction =
  | "agent.disable"
  | "agent.enable"
  | "agent.delete"
  | "agent.transfer_owner"
  | "agent.add_collaborator"
  | "agent.remove_collaborator"
  | "agent.revoke_access_key"
  | "agent.revoke_all_access_keys"
  | "user.disable"
  | "user.enable";

export interface AuditEntry {
  id: string | null;
  timestamp: string;
  actor_id: string;
  actor_email: string | null;
  action: AuditAction;
  target_type: "agent" | "user";
  target_id: string;
  target_name: string | null;
  summary: string;
  outcome: "success" | "failure";
  self_action: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export type AdminAgentPage = Page<AdminAgentSummary>;
export type AdminUserPage = Page<AdminUserSummary>;
export type AuditPage = Page<AuditEntry>;

export interface AdminTransferOwnerRequest {
  user_id: string;
  keep_previous_owner_as_collaborator: boolean;
}

export interface AdminCollaboratorRequest {
  user_id: string;
}

export interface AdminDeleteAgentRequest {
  confirm_name: string;
}

export interface PageParams {
  search?: string;
  skip?: number;
  limit?: number;
}

export interface AuditParams {
  actor_id?: string;
  action?: string;
  target_id?: string;
  skip?: number;
  limit?: number;
}

/** Builds a proxy URL from path segments, encoding each one. */
export function adminUrl(...segments: string[]): string {
  return `/api/admin/${segments.map(encodeURIComponent).join("/")}`;
}

/** Drops empty values so they are not sent as query parameters. */
function cleanParams(
  params: object
): Record<string, string | number> | undefined {
  const entries = Object.entries(params).filter(
    ([, value]) => value !== undefined && value !== null && value !== ""
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}

// Fetchers

export async function fetchAdminMe(): Promise<AdminMe> {
  return (await axios.get<AdminMe>(adminUrl("me"))).data;
}

export async function fetchAdminAgents(
  params: PageParams
): Promise<AdminAgentPage> {
  return (
    await axios.get<AdminAgentPage>(adminUrl("agents"), {
      params: cleanParams(params),
    })
  ).data;
}

export async function fetchAdminAgent(id: string): Promise<AdminAgentDetail> {
  return (await axios.get<AdminAgentDetail>(adminUrl("agents", id))).data;
}

export async function fetchAdminUsers(
  params: PageParams
): Promise<AdminUserPage> {
  return (
    await axios.get<AdminUserPage>(adminUrl("users"), {
      params: cleanParams(params),
    })
  ).data;
}

export async function fetchAdminUser(id: string): Promise<AdminUserDetail> {
  return (await axios.get<AdminUserDetail>(adminUrl("users", id))).data;
}

export async function fetchAuditPage(params: AuditParams): Promise<AuditPage> {
  return (
    await axios.get<AuditPage>(adminUrl("audit"), {
      params: cleanParams(params),
    })
  ).data;
}

export async function fetchAdmins(): Promise<AdminUserRef[]> {
  return (await axios.get<AdminUserRef[]>(adminUrl("admins"))).data;
}

// Errors

export function errorStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

export function isForbidden(error: unknown): boolean {
  return errorStatus(error) === 403;
}

/** The backend's `detail` (or the proxy's `error`) as readable text. */
export function adminErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      { detail?: unknown; error?: unknown } | undefined;
    const detail = data?.detail ?? data?.error;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((item) =>
          typeof item === "object" && item && "msg" in item
            ? String((item as { msg: unknown }).msg)
            : String(item)
        )
        .join("; ");
    }
    return error.message;
  }
  return error instanceof Error ? error.message : "Request failed";
}

// Queries

export const adminKeys = {
  all: ["admin"] as const,
  me: ["admin", "me"] as const,
  agents: (params: PageParams) => ["admin", "agents", params] as const,
  agent: (id: string) => ["admin", "agent", id] as const,
  users: (params: PageParams) => ["admin", "users", params] as const,
  user: (id: string) => ["admin", "user", id] as const,
  audit: (params: AuditParams) => ["admin", "audit", params] as const,
  admins: ["admin", "admins"] as const,
};

/** Don't retry client errors such as 403/404; retry others once. */
function retryUnlessClientError(failureCount: number, error: unknown) {
  const status = errorStatus(error);
  if (status !== undefined && status >= 400 && status < 500) return false;
  return failureCount < 1;
}

export function useAdminMe() {
  return useQuery({
    queryKey: adminKeys.me,
    queryFn: fetchAdminMe,
    staleTime: 60_000,
    retry: retryUnlessClientError,
  });
}

export function useAdminAgents(params: PageParams) {
  return useQuery({
    queryKey: adminKeys.agents(params),
    queryFn: () => fetchAdminAgents(params),
    placeholderData: keepPreviousData,
    retry: retryUnlessClientError,
  });
}

export function useAdminAgent(id: string) {
  return useQuery({
    queryKey: adminKeys.agent(id),
    queryFn: () => fetchAdminAgent(id),
    retry: retryUnlessClientError,
  });
}

export function useAdminUsers(params: PageParams) {
  return useQuery({
    queryKey: adminKeys.users(params),
    queryFn: () => fetchAdminUsers(params),
    placeholderData: keepPreviousData,
    retry: retryUnlessClientError,
  });
}

export function useAdminUser(id: string) {
  return useQuery({
    queryKey: adminKeys.user(id),
    queryFn: () => fetchAdminUser(id),
    retry: retryUnlessClientError,
  });
}

export function useAuditPage(params: AuditParams) {
  return useQuery({
    queryKey: adminKeys.audit(params),
    queryFn: () => fetchAuditPage(params),
    placeholderData: keepPreviousData,
    retry: retryUnlessClientError,
  });
}

// Actions

export type AdminMethod = "GET" | "POST" | "DELETE";

/** Sends one admin request through the proxy and returns the response data. */
export async function adminRequest<T = unknown>(
  method: AdminMethod,
  path: string,
  body?: unknown
): Promise<T> {
  const response = await axios.request<T>({
    method,
    url: `/api/admin/${path.replace(/^\/+/, "")}`,
    data: body,
  });
  return response.data;
}

/**
 * Returns `adminAction(method, path, body?)`: sends the request, then
 * invalidates every admin query except `me` (an action on an agent also
 * changes user counts and the audit log), so lists and details refetch.
 *
 * `path` is relative to /admin, e.g. `agents/${encodeURIComponent(id)}/disable`;
 * use `adminPath` to build it. Errors are thrown for the caller to show.
 */
export function useAdminAction() {
  const queryClient = useQueryClient();
  return useCallback(
    async <T = unknown>(
      method: AdminMethod,
      path: string,
      body?: unknown
    ): Promise<T> => {
      const result = await adminRequest<T>(method, path, body);
      await queryClient.invalidateQueries({
        queryKey: adminKeys.all,
        predicate: (query) => query.queryKey[1] !== "me",
      });
      return result;
    },
    [queryClient]
  );
}

/** Joins path segments relative to /admin, encoding each one. */
export function adminPath(...segments: string[]): string {
  return segments.map(encodeURIComponent).join("/");
}

/** Read-only list of ragdoll-admin members; 502/503 when Keycloak is unavailable. */
export function useAdminAdmins() {
  return useQuery({
    queryKey: adminKeys.admins,
    queryFn: fetchAdmins,
    retry: false,
  });
}
