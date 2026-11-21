const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;
const DOCUMENT_TYPES: Record<string, { mime: string; format: "PDF" | "Word" }> = {
  pdf: { mime: "application/pdf", format: "PDF" },
  doc: { mime: "application/msword", format: "Word" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", format: "Word" },
};

/** PDF or Word only, up to 50 MB (the documents storage accepts exactly these). */
export function documentType(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = DOCUMENT_TYPES[extension];
  if (!type) return { error: "يسمح بملفات PDF أو Word فقط (pdf أو doc أو docx)." } as const;
  if (file.size > MAX_DOCUMENT_BYTES) return { error: "الحد الأقصى لحجم الملف 50 ميجابايت." } as const;
  if (file.size === 0) return { error: "الملف فارغ." } as const;
  return { ...type, extension } as const;
}
