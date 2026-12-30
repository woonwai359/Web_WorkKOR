"use client";

import { useState } from "react";

/** ข้อความที่กดแล้วแก้ได้ตรงนั้น Enter หรือกดที่อื่นเพื่อบันทึก Esc เพื่อยกเลิก */
export default function InlineText({ value, label, placeholder = "กดเพื่อใส่", type = "text", required = false, className = "", onSave }: { value: string; label: string; placeholder?: string; type?: string; required?: boolean; className?: string; onSave: (value: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null);

  async function save() {
    const next = draft?.trim() ?? "";
    setDraft(null);
    if (draft !== null && next !== value && (next || !required)) await onSave(next);
  }

  if (draft === null) {
    return (
      <button type="button" onClick={() => setDraft(value)} aria-label={`แก้${label}: ${value || "ยังไม่ใส่"}`} className={`cursor-text rounded-md border-b border-dashed border-brand/40 px-1 text-left hover:bg-tint ${value ? "" : "text-muted"} ${className}`}>
        {value || placeholder}
      </button>
    );
  }
  return (
    <input
      autoFocus
      aria-label={label}
      type={type}
      step="any"
      maxLength={200}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(null);
      }}
      className={`field !min-h-0 !w-auto max-w-full !px-1 !py-0 ${className}`}
    />
  );
}
