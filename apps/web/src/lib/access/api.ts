import "server-only";
import type { components } from "./api-schema";
import { fillIn, type Answer, type ApiRequest, type Route } from "./api-routes";

// The site's server talks to the API with the Coach's session token; browsers never call the
// API directly, so the token stays in an httpOnly cookie on the site's own domain.

type Schemas = components["schemas"];

export type Slot = Schemas["SlotOut"];
export type Coach = Schemas["CoachOut"];
export type LinkRequest = Schemas["LinkRequestOut"];
export type InvitePreview = Schemas["InvitePreview"];

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function apiUrl(): string {
  return (process.env.WCD_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
}

/** Ask the API for one of its routes: `api("GET /seasons/{season_id}", { path: { season_id } })`.
 * The types come from the API itself, so a wrong address, body or answer fails the type check. */
export async function api<R extends Route>(
  route: R,
  request: ApiRequest<R> & { token?: string | null },
): Promise<Answer<R>> {
  const { method, address } = fillIn(route, request);
  const token = request.token;
  const sent: unknown = request.body;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (sent !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}${address}`, {
      method,
      headers,
      body: sent === undefined ? undefined : JSON.stringify(sent),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(503, "api-unavailable", "The league server didn't answer.");
  }
  if (res.status === 204) return undefined as Answer<R>;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = (body as { detail?: unknown } | null)?.detail;
    const d =
      typeof detail === "object" && detail !== null ? (detail as Record<string, unknown>) : {};
    const code =
      typeof d.code === "string" ? d.code : res.status === 503 ? "not-configured" : "error";
    const message = typeof d.message === "string" ? d.message : String(detail ?? res.statusText);
    throw new ApiError(res.status, code, message);
  }
  return body as Answer<R>;
}
