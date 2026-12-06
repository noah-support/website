"use client";

import { useState } from "react";
import { deleteSubmissionAction } from "@/lib/adminActions";

export default function DeleteSubmission({ id, hasFiles }: { id: string; hasFiles: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-noah-orange">
        Delete
      </button>
    );
  }
  return (
    <form action={deleteSubmissionAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={id} />
      <span className="font-body text-sm text-noah-ink-dim">
        Delete this submission{hasFiles ? " and its files" : ""}? This cannot be undone.
      </span>
      <button type="submit" className="h-9 rounded-full bg-noah-orange px-4 text-sm text-noah-cream">
        Delete
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-sm text-noah-ink-dim">
        Cancel
      </button>
    </form>
  );
}
