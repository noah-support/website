import { getPrisma } from "@/lib/db";
import { fileIdFromToken } from "@/lib/fileLinks";
import { streamAsset } from "@/lib/storage";

export const runtime = "nodejs";

const INLINE = /^(application\/pdf|image\/(png|jpeg|webp|gif))$/;

// Public, but only with a valid signed token. The token expires.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const fileId = fileIdFromToken(token);
  const prisma = getPrisma();
  const file = fileId && prisma ? await prisma.submissionFile.findUnique({ where: { id: fileId } }) : null;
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
    console.error("[submission file link]", error);
    return new Response("Not found", { status: 404 });
  }
}
