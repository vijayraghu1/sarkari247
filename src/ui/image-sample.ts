// A reproducible, synthetic test chart with gradients, edges and small print.
export async function sampleImage(transparent = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  if (transparent) {
    ctx.beginPath();
    ctx.roundRect(26, 18, 908, 604, 55);
    ctx.clip();
  }
  const sky = ctx.createLinearGradient(0, 0, 0, 500);
  sky.addColorStop(0, '#3548aa');
  sky.addColorStop(0.45, '#c484bd');
  sky.addColorStop(0.8, '#ffb680');
  sky.addColorStop(1, '#ffdf9e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 960, 640);
  ctx.fillStyle = '#fff0b6';
  ctx.beginPath();
  ctx.arc(480, 325, 127, 0, Math.PI * 2);
  ctx.fill();
  let seed = 42;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [i, colour] of ['#bc6489', '#864a86', '#433878', '#212858'].entries()) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, 640);
    for (let x = 0; x <= 960; x += 2) {
      const edge = Math.abs(x - 480) / 480;
      ctx.lineTo(
        x,
        376 + i * 64 - edge * 125 + Math.cos(x / 51 + i) * 24 + Math.cos(x / 18) * 6 + random() * 7,
      );
    }
    ctx.lineTo(960, 640);
    ctx.fill();
  }
  ctx.fillStyle = '#142149';
  ctx.fillRect(0, 530, 960, 110);
  for (let x = 0; x < 960; x += 3) {
    ctx.fillStyle = 'rgba(255,192,157,' + random() * 0.38 + ')';
    ctx.fillRect(x, 530, 1, random() * 50);
  }
  ctx.fillStyle = 'white';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('Sarkari247', 44, 80);
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('Check fine print   0123456789', 44, 598);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = ['#f67860', '#ffbe48', '#faf386', '#66ddb4', '#78b4ff', '#d29ae9'][i]!;
    ctx.fillRect(690 + 38 * i, 581, 34, 20);
  }
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Sample unavailable'))), 'image/png'),
  );
  return new File([blob], 'sample-landscape.png', { type: blob.type });
}
