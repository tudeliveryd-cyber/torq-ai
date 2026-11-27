// Limites e formatos de anexos (compartilhados entre navegador e servidor).

export const ATTACHMENTS_BUCKET = "attachments";

export const IMAGE_MAX_BYTES = 10 * 1024 * 1024; // arquivo original escolhido pelo usuário
export const IMAGE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024; // depois da compressão no navegador
export const IMAGE_MAX_DIMENSION = 2048;
export const IMAGE_JPEG_QUALITY = 0.85;
export const MAX_IMAGES_PER_MESSAGE = 4;

export const AUDIO_MAX_BYTES = 10 * 1024 * 1024;
export const AUDIO_MAX_SECONDS = 120;

export const IMAGE_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
export const AUDIO_MIME = ["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav", "audio/x-m4a", "audio/aac"] as const;

export const RETENTION_MONTHS = 12;

/** Remove parâmetros de codec: "audio/webm;codecs=opus" -> "audio/webm". */
export function baseMime(mime: string) {
  return mime.split(";")[0].trim().toLowerCase();
}

export function audioExtension(mime: string) {
  const m = baseMime(mime);
  if (m === "audio/mp4" || m === "audio/x-m4a" || m === "audio/aac") return "m4a";
  if (m === "audio/mpeg") return "mp3";
  if (m === "audio/ogg") return "ogg";
  if (m === "audio/wav") return "wav";
  return "webm";
}
