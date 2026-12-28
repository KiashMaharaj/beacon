// Sample a small patch selected by the owner, not the background or whole image.
export function coatColour(pixels: Uint8ClampedArray) {
  const channels = [0, 1, 2].map((c) => {
    const values: number[] = [];
    for (let i = c; i < pixels.length; i += 4) values.push(pixels[i]);
    return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  });
  const [r, g, b] = channels;
  const high = Math.max(...channels),
    low = Math.min(...channels);
  if (high < 48) return 'Black';
  if (high - low < 24)
    return low > 211 ? 'White' : low > 157 ? 'Silver' : 'Grey';
  if (r >= g && g >= b) {
    if (b > 164) return 'Cream';
    if (r < 146) return 'Brown';
    if (r - g > 70) return 'Ginger';
    return g > 162 ? 'Golden' : 'Tan';
  }
  return null;
}
export function sampleCoat(img: HTMLImageElement, x: number, y: number) {
  if (!img.src.startsWith('data:image/') || !img.naturalWidth) return null;
  const scale = Math.max(
    img.clientWidth / img.naturalWidth,
    img.clientHeight / img.naturalHeight,
  );
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 11;
  const ctx = canvas.getContext('2d');
  if (!ctx || !scale) return null;
  ctx.drawImage(
    img,
    5 -
      Math.max(5, Math.min(img.clientWidth - 6, x * img.clientWidth)) +
      (img.clientWidth - img.naturalWidth * scale) / 2,
    5 -
      Math.max(5, Math.min(img.clientHeight - 6, y * img.clientHeight)) +
      (img.clientHeight - img.naturalHeight * scale) / 2,
    img.naturalWidth * scale,
    img.naturalHeight * scale,
  );
  return coatColour(ctx.getImageData(0, 0, 11, 11).data);
}
