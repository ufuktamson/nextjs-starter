/** Upload rules shared by the form and the Route Handler. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export const ALLOWED_UPLOAD_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
] as const;

export type UploadType = (typeof ALLOWED_UPLOAD_TYPES)[number];

export interface UploadResult {
  name: string;
  size: number;
  type: UploadType;
  sha256: string;
}

export function isAllowedType(type: string): type is UploadType {
  return (ALLOWED_UPLOAD_TYPES as readonly string[]).includes(type);
}
