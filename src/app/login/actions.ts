"use server";

import { z } from "zod";

import { signIn } from "@/auth";

const nextSchema = z
  .string()
  .startsWith("/")
  .refine((value) => !value.startsWith("//"), "Invalid redirect");

export async function signInWithKeycloak(formData: FormData) {
  const candidate = formData.get("next");
  const parsed = nextSchema.safeParse(candidate);
  const next = parsed.success ? parsed.data : "/";

  await signIn("keycloak", { redirectTo: next });
}
