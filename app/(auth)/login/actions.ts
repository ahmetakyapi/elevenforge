"use server";

import { AuthError } from "next-auth";
import { signIn, TooManySignIns } from "@/auth";
import { tooMany } from "@/lib/rate-limit";
import { emailSchema, validate, type ActionFailure } from "@/lib/validation";

export async function login(input: {
  email: string;
  password: string;
}): Promise<{ ok: true; userName: string } | ActionFailure> {
  const email = validate(emailSchema, input.email);
  if (!email.ok) return email;
  try {
    await signIn("credentials", {
      email: email.data,
      password: input.password,
      redirect: false,
    });
    return { ok: true, userName: email.data.split("@")[0] };
  } catch (err) {
    if (err instanceof TooManySignIns) return tooMany(err.retryAfterMs);
    if (err instanceof AuthError) {
      return {
        ok: false,
        error:
          err.type === "CredentialsSignin"
            ? "E-posta veya şifre hatalı."
            : "Giriş yapılamadı. Birazdan yeniden dene.",
      };
    }
    throw err;
  }
}
