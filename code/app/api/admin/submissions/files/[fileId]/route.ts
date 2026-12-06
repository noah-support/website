import { isAdmin } from "@/lib/adminAuth";
import { getPrisma } from "@/lib/db";
import { streamAsset } from "@/lib/storage";

export const runtime = "nodejs";

const INLINE = /^(application\/pdf|image\/(png|jpeg|webp|gif))$/;

export async function GET(_request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  if (!(await isAdmin())) return new Response("Sign in again.", { status: 401 });
  const { fileId } = await params;
  const prisma = getPrisma();
  const file = prisma ? await prisma.submissionFile.findUnique({ where: { id: fileId } }) : null;
  if (!file || !file.submissionId) return new Response("Not found", { status: 404 });
  try {
    const body = await streamAsset(file.key);
    if (!body) return new Response("Not found", { status: 404 });
    const name = file.filename.replace(/["\r\n]/g, "") || "file";
    return new Response(body, {
      headers: {
        "Content-Type": file.mime,
        "Content-Length": String(file.size),
        "Content-Disposition": `${INLINE.test(file.mime) ? "inline" : "attachment"}; filename="${name}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[submission file]", error);
    return new Response("Not found", { status: 404 });
  }
}
