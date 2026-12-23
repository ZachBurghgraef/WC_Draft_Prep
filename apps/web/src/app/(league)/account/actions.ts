"use server";

import { refresh } from "next/cache";
import { api, ApiError, type LinkRequest } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";

export interface FormState {
  error?: string;
  request?: LinkRequest;
}

// Starts linking a Showdown name. Nothing is linked until the name's owner types the code on the
// battle server (ADR 0010), so the code is shown once, here.
export async function requestShowdownLink(_: FormState, form: FormData): Promise<FormState> {
  const name = String(form.get("name") ?? "").trim();
  try {
    const request = await api<LinkRequest>("/me/showdown-link", {
      method: "POST",
      token: await sessionToken(),
      body: { name },
    });
    refresh();
    return { request };
  } catch (err) {
    return { error: err instanceof ApiError ? err.message : "Couldn't start linking that name." };
  }
}
