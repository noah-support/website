import { redirect } from "next/navigation";
import LoginForm from "@/components/admin/LoginForm";
import { isAdmin } from "@/lib/adminAuth";
import { captchaDisabled } from "@/lib/recaptcha";

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  const siteKey = captchaDisabled() ? "" : process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim() || "";
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <LoginForm recaptchaSiteKey={siteKey} />
    </main>
  );
}
