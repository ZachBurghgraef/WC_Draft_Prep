"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, ApiError, type LinkRequest } from "@/lib/access/api";
import { SESSION_COOKIE } from "@/lib/access/routes";
import { sessionToken } from "@/lib/access/session";
import { formText } from "@/lib/form-text";

export interface FormState {
  error?: string;
  request?: LinkRequest;
}

// Starts linking a Showdown name. Nothing is linked until the name's owner types the code on the
// battle server (ADR 0010), so the code is shown once, here.
export async function requestShowdownLink(_: FormState, form: FormData): Promise<FormState> {
  const name = formText(form, "name");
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

/** Deletes the signed-in Coach's account. Answers an error to show, or goes to the front page. */
export async function deleteAccount(): Promise<string | null> {
  try {
    await api("/me", { method: "DELETE", token: await sessionToken() });
  } catch (err) {
    return err instanceof ApiError ? err.message : "Couldn't delete your account.";
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}
