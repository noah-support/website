// Signed links to submitted files, sent to n8n so it can fetch or share them.
import { SITE_URL } from "@/lib/company";
import { readToken, signToken } from "@/lib/signed";

const LINK_DAYS = 30;

function secret() {
  return process.env.ADMIN_SESSION_SECRET?.trim() || "";
}

export function submissionFileUrl(fileId: string) {
  const exp = Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000;
  return `${SITE_URL.replace(/\/$/, "")}/api/submission-files/${signToken({ id: fileId, exp }, secret())}`;
}

export function fileIdFromToken(token: string) {
  const data = readToken<{ id?: unknown; exp?: unknown }>(token, secret());
  if (!data || typeof data.id !== "string" || typeof data.exp !== "number" || data.exp < Date.now()) return "";
  return data.id;
}
