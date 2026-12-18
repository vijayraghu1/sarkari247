export const messages = {
  image: 'Choose an intact image with the correct extension.',
  decode: 'This image variant could not be opened. Export it as PNG or JPEG and try again.',
  vector: 'Use a simple SVG with embedded shapes only, or export it as PNG.',
  pixels: 'This preview accepts images up to 12 MB, 12 megapixels and 8,192 pixels per side.',
  codec: 'This browser cannot encode that format here. Try JPEG or another browser.',
  target:
    'We couldn’t meet this limit at the original dimensions. Raise the size limit or try another format.',
  invalid: 'These settings are not supported.',
  incompatible: 'These tools cannot use each other’s results.',
  unavailable: 'This tool is not available yet.',
  duplicate: 'A tool ID is already registered.',
  cancelled: 'Cancelled. Your previous result is unchanged.',
  timeout: 'This took too long. Try a smaller selection.',
  oversized: 'Choose a smaller text sample for this preview.',
  unreadable: 'Choose a plain UTF-8 text file without binary data.',
  failed: 'The operation could not finish. Your input is unchanged.',
} as const;
export type Code = keyof typeof messages;
export class ToolError extends Error {
  constructor(readonly code: Code) {
    super(messages[code]);
  }
}
export function problem(error: unknown) {
  return error instanceof ToolError ? error.message : messages.failed;
}
