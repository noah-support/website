import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { formBlock } from "@/lib/blocks";
import { getPrisma } from "@/lib/db";
import { allowedTypes, fileExtension } from "@/lib/fileTypes";
import { getPublishedFlow, readBlocks } from "@/lib/flows";
import { verifyRecaptchaToken } from "@/lib/recaptcha";
import { deleteObject, putAsset } from "@/lib/storage";

export const runtime = "nodejs";

const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;

// Removes uploads that were never attached to a submission.
async function sweepOrphans(prisma: NonNullable<ReturnType<typeof getPrisma>>) {
  const stale = await prisma.submissionFile.findMany({
    where: { submissionId: null, createdAt: { lt: new Date(Date.now() - ORPHAN_AGE_MS) } },
    take: 50,
  });
  for (const file of stale) {
    await deleteObject(file.key).catch(() => undefined);
    await prisma.submissionFile.delete({ where: { id: file.id } }).catch(() => undefined);
  }
}

// multipart: pageId, fieldId, file, recaptchaToken. Returns the upload id the form sends with its answers.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ flowSlug: string }> }
) {
  const { flowSlug } = await params;
  let data: FormData;
  try {
    data = await request.formData();
  } catch {
    return Response.json({ error: "Upload a file." }, { status: 400 });
  }
  const file = data.get("file");
  if (!(file instanceof File) || file.size === 0) return Response.json({ error: "Upload a file." }, { status: 400 });

  const flow = await getPublishedFlow(flowSlug);
  const page = flow?.pages.find((item) => item.id === String(data.get("pageId") ?? ""));
  const form = page ? formBlock(readBlocks(page.blocks)) : null;
  const field = form?.steps.flatMap((step) => step.fields).find((item) => item.id === String(data.get("fieldId") ?? ""));
  if (!flow || !field || field.type !== "file") return Response.json({ error: "This form is closed." }, { status: 404 });

  const captcha = await verifyRecaptchaToken(String(data.get("recaptchaToken") ?? ""), "upload");
  if (!captcha.ok) return Response.json({ error: captcha.error }, { status: 400 });

  const ext = fileExtension(file.name);
  const mime = allowedTypes(field.accept).get(ext);
  if (!mime) return Response.json({ error: "That file type is not allowed here." }, { status: 400 });
  if (file.size > field.maxMb * 1024 * 1024) {
    return Response.json({ error: `Files need to be under ${field.maxMb} MB.` }, { status: 400 });
  }

  const prisma = getPrisma();
  if (!prisma) return Response.json({ error: "We could not upload that just now." }, { status: 500 });
  const filename = file.name.replace(/[^\w.\- ]+/g, "").slice(0, 120) || `file.${ext}`;
  const key = `submissions/${randomBytes(16).toString("hex")}.${ext}`;
  try {
    await putAsset(key, Buffer.from(await file.arrayBuffer()), mime);
  } catch (error) {
    console.error("[form upload]", error);
    return Response.json({ error: "File storage is not available. Try again later." }, { status: 500 });
  }
  const record = await prisma.submissionFile.create({
    data: { key, filename, mime, size: file.size, flowId: flow.id },
  });
  after(() => sweepOrphans(prisma));
  return Response.json({ id: record.id, filename: record.filename, size: record.size });
}
