// File upload rules for form fields. Shared by the builder, the form, and the upload route.

export const FILE_CATEGORIES = [
  { value: "pdf", label: "PDF", types: { pdf: "application/pdf" } },
  {
    value: "image",
    label: "Images (PNG, JPG, WebP, GIF)",
    types: { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" },
  },
  {
    value: "word",
    label: "Word",
    types: {
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
  },
  {
    value: "excel",
    label: "Excel and CSV",
    types: {
      xls: "application/vnd.ms-excel",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      csv: "text/csv",
    },
  },
  {
    value: "powerpoint",
    label: "PowerPoint",
    types: {
      ppt: "application/vnd.ms-powerpoint",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    },
  },
  { value: "text", label: "Plain text", types: { txt: "text/plain" } },
] as const;

export type FileCategory = (typeof FILE_CATEGORIES)[number]["value"];

export const DEFAULT_FILE_CATEGORIES: FileCategory[] = ["pdf", "image", "word"];
// Every file field has a limit. Editors can lower or raise it up to the ceiling.
export const DEFAULT_MAX_MB = 10;
export const MAX_FILE_MB = 25;

export function isFileCategory(value: unknown): value is FileCategory {
  return FILE_CATEGORIES.some((item) => item.value === value);
}

export function clampMaxMb(value: unknown) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 1) return DEFAULT_MAX_MB;
  return Math.min(n, MAX_FILE_MB);
}

// extension -> mime for the allowed categories
export function allowedTypes(accept: readonly string[]) {
  const map = new Map<string, string>();
  for (const category of FILE_CATEGORIES) {
    if (!accept.includes(category.value)) continue;
    for (const [ext, mime] of Object.entries(category.types)) map.set(ext, mime);
  }
  return map;
}

export function fileExtension(filename: string) {
  const match = filename.toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  return match ? match[1] : "";
}

// Value for <input accept>.
export function acceptAttribute(accept: readonly string[]) {
  return [...allowedTypes(accept).keys()].map((ext) => `.${ext}`).join(",");
}

export function acceptLabel(accept: readonly string[]) {
  return FILE_CATEGORIES.filter((item) => accept.includes(item.value))
    .map((item) => item.label.replace(/ \(.*\)$/, ""))
    .join(", ");
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
