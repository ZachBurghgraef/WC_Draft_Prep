import "server-only";

// The site's server talks to the API with the Coach's session token; browsers never call the
// API directly, so the token stays in an httpOnly cookie on the site's own domain.

export interface Slot {
  id: number;
  league_id: number;
  league_name: string;
  label: string;
  is_admin: boolean;
  coach_name: string | null;
}

export interface Coach {
  id: number;
  display_name: string;
  discord_username: string;
  showdown_userid: string | null;
  pending_showdown_link: { showdown_userid: string; expires_at: string } | null;
  slots: Slot[];
}

export interface LinkRequest {
  showdown_userid: string;
  code: string;
  expires_at: string;
}

export interface InvitePreview {
  status: "valid" | "used" | "expired" | "revoked";
  league_name: string;
  slot_label: string;
  expires_at: string;
}

export interface CreatedInvite {
  token: string;
  slot_id: number;
  expires_at: string;
}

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

export async function api<T>(
  path: string,
  init: { method?: string; token?: string | null; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${apiUrl()}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(503, "api-unavailable", "The league server didn't answer.");
  }
  if (res.status === 204) return undefined as T;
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
  return body as T;
}
