"use client";

import { useRouter } from "next/navigation";

export default function PublishedFilter({ checked }: { checked: boolean }) {
  const router = useRouter();
  return (
    <label className="flex w-fit items-center gap-2 font-body text-sm text-noah-ink">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => router.replace(event.target.checked ? "/admin/flows?published=1" : "/admin/flows")}
      />
      Only published flows
    </label>
  );
}
