"use client";

import Script from "next/script";
import { useActionState } from "react";
import { login } from "@/lib/adminActions";

type RecaptchaApi = {
  ready: (cb: () => void) => void;
  execute: (siteKey: string, options: { action: string }) => Promise<string>;
};

async function recaptchaToken(siteKey: string) {
  const api = () => (window as Window & { grecaptcha?: RecaptchaApi }).grecaptcha;
  const started = Date.now();
  while (!api()?.ready) {
    if (Date.now() - started > 8000) throw new Error("Captcha could not load. Refresh and try again.");
    await new Promise((resolve) => window.setTimeout(resolve, 80));
  }
  await new Promise<void>((resolve) => api()!.ready(resolve));
  return api()!.execute(siteKey, { action: "admin_login" });
}

export default function LoginForm({ recaptchaSiteKey }: { recaptchaSiteKey: string }) {
  const [state, action, pending] = useActionState(
    async (previous: { error: string }, formData: FormData) => {
      if (recaptchaSiteKey) {
        try {
          formData.set("recaptchaToken", await recaptchaToken(recaptchaSiteKey));
        } catch (error) {
          return { error: error instanceof Error ? error.message : "Captcha failed. Try again." };
        }
      }
      return login(previous, formData);
    },
    { error: "" }
  );

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-5">
      {recaptchaSiteKey ? (
        <Script
          id="admin-recaptcha"
          src={`https://www.google.com/recaptcha/api.js?render=${recaptchaSiteKey}`}
          strategy="afterInteractive"
        />
      ) : null}
      <h1 className="font-display text-4xl text-noah-ink">Admin</h1>
      {state.error ? (
        <p role="alert" className="font-body text-sm text-noah-orange">
          {state.error}
        </p>
      ) : null}
      <label className="flex flex-col gap-2 font-body text-sm text-noah-ink">
        Password
        <input name="password" type="password" autoComplete="current-password" required className="contact-input" />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="contact-submit glass glass-pill glass-orange flex h-12 items-center justify-center text-sm font-medium text-noah-cream disabled:opacity-60"
      >
        {pending ? "Checking" : "Continue"}
      </button>
    </form>
  );
}
