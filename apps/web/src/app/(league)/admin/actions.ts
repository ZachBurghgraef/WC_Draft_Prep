"use server";

import { refresh } from "next/cache";
import { api, ApiError, type CreatedInvite, type Slot } from "@/lib/access/api";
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
  await api<Slot>(`/admin/leagues/${leagueId}/slots`, {
    method: "POST",
    token: await sessionToken(),
    body: { label },
  });
  refresh();
}

export async function createInvite(slotId: number, origin: string): Promise<InviteState> {
  try {
    const invite = await api<CreatedInvite>(`/admin/slots/${slotId}/invite`, {
      method: "POST",
      token: await sessionToken(),
    });
    return { link: `${origin}/invite/${invite.token}`, expires: invite.expires_at };
  } catch (err) {
    return { error: message(err) };
  }
}

export async function removeCoach(slotId: number): Promise<string | null> {
  try {
    await api(`/admin/slots/${slotId}/coach`, { method: "DELETE", token: await sessionToken() });
  } catch (err) {
    return message(err);
  }
  refresh();
  return null;
}

export async function revokeInvite(slotId: number): Promise<InviteState> {
  try {
    await api(`/admin/slots/${slotId}/invite`, { method: "DELETE", token: await sessionToken() });
    return {};
  } catch (err) {
    return { error: message(err) };
  }
}
