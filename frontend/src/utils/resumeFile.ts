const MAX_SIZE = 10 * 1024 * 1024;
export function validateResumeFile(file: File): string | null {
  if (!/\.(pdf|docx)$/i.test(file.name))
    return "Format non accepté : utilisez un fichier PDF ou DOCX.";
  if (file.size > MAX_SIZE) return "Le fichier dépasse 10 Mo.";
  return null;
}

