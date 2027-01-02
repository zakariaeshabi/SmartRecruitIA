export const resumeLimitMb = import.meta.env.VITE_RESUME_LIMIT_MB === "4" ? 4 : 10;
const MAX_SIZE = resumeLimitMb * 1024 * 1024;
export function validateResumeFile(file: File): string | null {
  if (!/\.(pdf|docx)$/i.test(file.name))
    return "Format non accepté : utilisez un fichier PDF ou DOCX.";
  if (file.size > MAX_SIZE) return `Le fichier dépasse ${resumeLimitMb} Mo.`;
  return null;
}

