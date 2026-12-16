/**
 * The error text in a backend or proxy response body, or undefined if there is none.
 *
 * FastAPI puts a string in `detail` for most errors, but a list of
 * `{type, loc, msg, input}` objects for validation errors (422). The Next.js
 * proxy routes use `error`. Rendering the list itself crashes React, so
 * always turn it into text first.
 */
export function errorDetailText(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const body = data as { detail?: unknown; error?: unknown };
  const detail = body.detail ?? body.error;
  if (typeof detail === "string") return detail || undefined;
  if (Array.isArray(detail)) {
    const text = detail
      .map((item) =>
        typeof item === "object" && item && "msg" in item
          ? String((item as { msg: unknown }).msg)
          : String(item)
      )
      .join("; ");
    return text || undefined;
  }
  if (detail !== undefined && detail !== null) return JSON.stringify(detail);
  return undefined;
}
