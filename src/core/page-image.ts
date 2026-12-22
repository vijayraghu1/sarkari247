// Raster limits keep one canvas below 12 million pixels, even on square pages.
export function imageScale(width: number, height: number, dpi: number, edge = 0) {
  const longest = Math.max(width, height);
  const desired = edge ? edge / longest : dpi / 72;
  const scale = Math.min(desired, 4000 / longest, Math.sqrt(12000000 / (width * height)));
  return { scale, limited: scale < desired };
}

export function imageName(index: number, format: string) {
  return 'page-' + String(index + 1).padStart(3, '0') + '.' + (format === 'jpeg' ? 'jpg' : format);
}
