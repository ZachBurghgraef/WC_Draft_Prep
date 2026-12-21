"use server";

import { refresh } from "next/cache";
import { api, ApiError } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";

export interface FormState {
  error?: string;
  ok?: string;
}

export async function linkShowdownName(_: FormState, form: FormData): Promise<FormState> {
  const name = String(form.get("name") ?? "").trim();
  try {
    await api("/me/showdown-username", {
      method: "PUT",
      token: await sessionToken(),
      body: { name },
    });
  } catch (err) {
    return { error: err instanceof ApiError ? err.message : "Couldn't save that name." };
  }
  refresh();
  return { ok: `Linked. Log in to the battle server as ${name}.` };
}
