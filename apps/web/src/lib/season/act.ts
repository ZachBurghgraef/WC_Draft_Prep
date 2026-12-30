import "server-only";
import { api, ApiError } from "@/lib/access/api";
import type { ApiRequest, Route } from "@/lib/access/api-routes";
import { sessionToken } from "@/lib/access/session";

/** Ask the API for a change from a Server Action. Answers null, or what to tell the person. */
export async function act<R extends Route>(
  route: R,
  request: ApiRequest<R>,
): Promise<string | null> {
  try {
    await api(route, { ...request, token: await sessionToken() });
    return null;
  } catch (err) {
    return refusal(err);
  }
}

export function refusal(err: unknown): string {
  if (!(err instanceof ApiError)) throw err;
  // 422 is the API's own check of the form's values; it has no message for people.
  return err.status === 422 ? "One of those values isn't allowed." : err.message;
}
