export function byteLimit(value: number, unit: number) {
  if (
    !Number.isFinite(value) ||
    value < 0.001 ||
    value > 1_000_000 ||
    ![1000, 1000000].includes(unit)
  )
    return null;
  // Check bytes before displaying a rounded value.
  const bytes = value * unit;
  return Math.floor(bytes + Number.EPSILON * bytes);
}
