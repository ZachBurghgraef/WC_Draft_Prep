"use server";

import { refresh } from "next/cache";
import { api, ApiError } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";
import { formText } from "@/lib/form-text";

// Each action re-checks the session through the API, which enforces Admin rights.

export interface InviteState {
  link?: string;
  expires?: string;
  error?: string;
}

function message(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong.";
}

export async function addSlot(leagueId: number, form: FormData): Promise<void> {
  const label = formText(form, "label");
  if (!label) return;
  await api("POST /admin/leagues/{league_id}/slots", {
    path: { league_id: leagueId },
    token: await sessionToken(),
    body: { label },
  });
  refresh();
}

export async function createInvite(slotId: number, origin: string): Promise<InviteState> {
  try {
    const invite = await api("POST /admin/slots/{slot_id}/invite", {
      path: { slot_id: slotId },
      token: await sessionToken(),
    });
    return { link: `${origin}/invite/${invite.token}`, expires: invite.expires_at };
  } catch (err) {
    return { error: message(err) };
  }
}

export async function removeCoach(slotId: number): Promise<string | null> {
  try {
    await api("DELETE /admin/slots/{slot_id}/coach", {
      path: { slot_id: slotId },
      token: await sessionToken(),
    });
  } catch (err) {
    return message(err);
  }
  refresh();
  return null;
}

export async function revokeInvite(slotId: number): Promise<InviteState> {
  try {
    await api("DELETE /admin/slots/{slot_id}/invite", {
      path: { slot_id: slotId },
      token: await sessionToken(),
    });
    return {};
  } catch (err) {
    return { error: message(err) };
  }
}
