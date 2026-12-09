import { after } from "next/server";
import {
  parsePartnerPayload,
  validatePartnerPayload,
} from "@/lib/partner";
import { verifyRecaptchaToken } from "@/lib/recaptcha";
import { checkSpam, spamResponse } from "@/lib/spamCheck";
import { sendPartnerEmail } from "@/lib/sendContactEmail";
import { submitForm } from "@/lib/submitForm";

export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const payload = parsePartnerPayload(raw);

  if (payload.website) {
    return Response.json({ ok: true });
  }

  const fieldErrors = validatePartnerPayload(payload);
  if (Object.keys(fieldErrors).length > 0) {
    return Response.json({ fieldErrors }, { status: 400 });
  }

  const captcha = await verifyRecaptchaToken(payload.recaptchaToken, "contact");
  if (!captcha.ok) {
    return Response.json({ error: captcha.error }, { status: 400 });
  }

  const spam = await checkSpam({
    formName: "partner_application",
    email: payload.workEmail,
    firstName: payload.firstName,
    lastName: payload.lastName,
    fields: {
      "First name": payload.firstName,
      "Last name": payload.lastName,
      "Work email": payload.workEmail,
      Company: payload.companyName,
      Consultants: payload.consultants,
      Country: payload.country,
      Services: payload.services,
      "Anything else": payload.extra,
    },
  });
  if (!spam.ok) {
    return spamResponse(spam, { email: "workEmail", firstName: "firstName", lastName: "lastName" });
  }

  after(() =>
    submitForm(
      "partner_application",
      payload,
      (raw as { utm?: unknown } | null)?.utm
    )
  );

  const emailed = await sendPartnerEmail(payload);
  if (!emailed.ok) {
    return Response.json(
      { error: "We could not send that just now. Try again." },
      { status: 502 }
    );
  }

  return Response.json({ ok: true });
}
