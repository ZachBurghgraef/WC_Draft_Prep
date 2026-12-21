import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, ApiError, type Coach } from "./api";
import { SESSION_COOKIE } from "./routes";

export async function sessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** The signed-in Coach, checked with the API, or null when signed out or the session is stale. */
export async function currentCoach(): Promise<Coach | null> {
  const token = await sessionToken();
  if (!token) return null;
  try {
    return await api<Coach>("/me", { token });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

/** For private pages: the Coach, or a redirect to sign-in. */
export async function requireCoach(): Promise<Coach> {
  const coach = await currentCoach();
  if (!coach) redirect("/sign-in");
  return coach;
}

export function adminLeagues(coach: Coach) {
  return coach.slots.filter((s) => s.is_admin);
}
