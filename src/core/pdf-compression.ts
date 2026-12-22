export function targetBytes(amount: string, unit: string) {
  if (!amount.trim()) return 0;
  const kb = Number(amount) * (unit === 'MB' ? 1000 : 1);
  if (!Number.isFinite(kb) || kb < 1 || kb > 30000 || Math.abs(kb - Math.round(kb)) > 1e-8)
    throw new Error('Choose 1 KB to 30 MB in whole KB steps.');
  return Math.round(kb) * 1000;
}

type Setting = { quality: number; dpi: number };

// Compare complete PDF sizes, including unchanged pages and container overhead.
export async function fitScans(
  original: Blob,
  goal: number,
  start: Setting,
  protect: boolean,
  count: number,
  encode: (settings: Setting) => Promise<Blob>,
) {
  let blob = original,
    used: Setting | undefined;
  if (goal && blob.size <= goal) return { blob, used };
  const attempts = !goal || protect ? 1 : count > 25 ? 2 : count > 8 ? 3 : 5;
  let below = 0,
    above = 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const level = attempt === 0 ? 1 : attempt === 1 ? 0 : (below + above) / 2;
    const settings = {
      quality: Math.round(100 * (0.48 + (start.quality - 0.48) * level)) / 100,
      dpi: Math.round(72 + (start.dpi - 72) * level),
    };
    const candidate = await encode(settings);
    const fits = goal > 0 && candidate.size <= goal;
    if (fits || candidate.size < blob.size) {
      blob = candidate;
      used = settings;
    }
    if (fits) {
      if (attempt === 0) break;
      below = level;
    } else {
      if (attempt === 1) break;
      above = level;
    }
  }
  return { blob, used };
}
