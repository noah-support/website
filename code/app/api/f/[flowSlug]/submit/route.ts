import type { Prisma } from "@prisma/client";
import { after } from "next/server";
import { formBlock, validateAnswers } from "@/lib/blocks";
import { getPrisma } from "@/lib/db";
import { submissionFileUrl } from "@/lib/fileLinks";
import { grantFlowAccess } from "@/lib/flowAccess";
import { getPublishedFlow, readBlocks } from "@/lib/flows";
import { verifyRecaptchaToken } from "@/lib/recaptcha";
import { checkSpam, flowSpamInput, spamResponse } from "@/lib/spamCheck";
import { submitLandingForm, landingFormName } from "@/lib/submitForm";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ flowSlug: string }> }
) {
  const { flowSlug } = await params;
  let raw: {
    pageId?: unknown;
    website?: unknown;
    recaptchaToken?: unknown;
    utm?: unknown;
    answers?: unknown;
  };
  try {
    raw = (await request.json()) as typeof raw;
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  if (String(raw.website ?? "").trim()) {
    return Response.json({ ok: true, next: `/f/${flowSlug}` });
  }

  const flow = await getPublishedFlow(flowSlug);
  const page = flow?.pages.find((item) => item.id === String(raw.pageId ?? ""));
  if (!flow || !page) return Response.json({ error: "This form is closed." }, { status: 404 });

  const form = formBlock(readBlocks(page.blocks));
  if (!form) return Response.json({ error: "This form is closed." }, { status: 404 });
  const target = flow.pages.find((item) => item.id === form.targetPageId);
  if (!target) return Response.json({ error: "This form is not connected to a next page yet." }, { status: 400 });

  const checked = validateAnswers(form, raw.answers);
  if (!checked.ok) {
    return Response.json({ error: checked.error, fieldErrors: checked.fieldErrors }, { status: 400 });
  }

  const captcha = await verifyRecaptchaToken(String(raw.recaptchaToken ?? ""), "landing");
  if (!captcha.ok) return Response.json({ error: captcha.error }, { status: 400 });

  // Every flow form gets the same spam checks, whatever fields it has.
  const spamInput = flowSpamInput(form.formName.trim() || landingFormName(flow.slug), checked.answers);
  const spam = await checkSpam(spamInput.input);
  if (!spam.ok) return spamResponse(spam, spamInput.fieldIds);

  const prisma = getPrisma();
  if (!prisma) return Response.json({ error: "We could not send that just now. Try again." }, { status: 500 });

  // File answers carry an upload id. Each must be a fresh upload for this flow.
  const answers = checked.answers;
  const fileIds = answers.flatMap((answer) => (answer.fileId ? [answer.fileId] : []));
  if (new Set(fileIds).size !== fileIds.length) {
    return Response.json({ error: "Upload the file again." }, { status: 400 });
  }
  const uploads = fileIds.length
    ? await prisma.submissionFile.findMany({ where: { id: { in: fileIds }, flowId: flow.id, submissionId: null } })
    : [];
  const fieldErrors: Record<string, string> = {};
  for (const answer of answers) {
    if (!answer.fileId) continue;
    const upload = uploads.find((item) => item.id === answer.fileId);
    if (!upload) fieldErrors[answer.fieldId] = "Upload the file again.";
    else answer.value = upload.filename;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return Response.json({ error: "Check the highlighted fields.", fieldErrors }, { status: 400 });
  }

  const submission = await prisma.submission.create({
    data: {
      flowId: flow.id,
      pageId: page.id,
      answers: answers as unknown as Prisma.InputJsonValue,
    },
  });
  if (uploads.length > 0) {
    await prisma.submissionFile.updateMany({
      where: { id: { in: uploads.map((item) => item.id) } },
      data: { submissionId: submission.id },
    });
  }
  if (!form.skipWebhook) {
    // File answers go to n8n as a signed link instead of the file name.
    const files = answers.flatMap((item) =>
      item.fileId ? [{ label: item.label, filename: item.value, url: submissionFileUrl(item.fileId) }] : []
    );
    const webhookAnswers = answers.map((item) =>
      item.fileId ? { ...item, value: files.find((file) => file.label === item.label)?.url ?? "" } : item
    );
    after(() => submitLandingForm(flow.slug, webhookAnswers, raw.utm, form.formName, files));
  }
  await grantFlowAccess(flow.slug);

  return Response.json({ ok: true, next: `/f/${flow.slug}/${target.slug}` });
}
