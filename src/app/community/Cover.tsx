import { useEffect, useRef } from 'react';
const W = 240,
  H = 300;
// Check dimensions before requesting browser decode. Accept only static PNG or JPEG.
function dimensions(b: DataView) {
  if (
    b.getUint32(0) === 0x89504e47 &&
    b.getUint32(4) === 0x0d0a1a0a &&
    b.getUint32(12) === 0x49484452
  ) {
    for (let i = 8; i + 8 <= b.byteLength; i += 12 + b.getUint32(i))
      if (b.getUint32(i + 4) === 0x6163544c) throw Error();
    return [b.getUint32(16), b.getUint32(20)];
  }
  if (b.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 9 < b.byteLength && b.getUint8(i) === 255;) {
      const marker = b.getUint8(i + 1),
        size = b.getUint16(i + 2);
      if (size < 2 || marker === 218) break;
      if ([192, 193, 194].includes(marker))
        return [b.getUint16(i + 7), b.getUint16(i + 5)];
      i += size + 2;
    }
  }
  throw Error();
}
export async function coverPixels(f: File) {
  if (
    !['image/png', 'image/jpeg'].includes(f.type) ||
    !f.size ||
    f.size > 4194304
  )
    throw Error();
  const [w, h] = dimensions(new DataView(await f.arrayBuffer()));
  if (!w || !h || w * h > 16000000 || Math.max(w, h) > 8192) throw Error();
  const bmp = await createImageBitmap(f);
  try {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#103933';
    ctx.fillRect(0, 0, W, H);
    const scale = Math.min(W / bmp.width, H / bmp.height),
      x = bmp.width * scale,
      y = bmp.height * scale;
    ctx.drawImage(bmp, (W - x) / 2, (H - y) / 2, x, y);
    const bytes = ctx.getImageData(0, 0, W, H).data;
    let rgb = '';
    for (let i = 0; i < bytes.length; i += 4)
      rgb += String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2]);
    return btoa(rgb);
  } finally {
    bmp.close();
  }
}
export function Cover({ data }: { data: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    const image = ctx.createImageData(W, H),
      rgb = atob(data);
    for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
      image.data[j] = rgb.charCodeAt(i);
      image.data[j + 1] = rgb.charCodeAt(i + 1);
      image.data[j + 2] = rgb.charCodeAt(i + 2);
      image.data[j + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [data]);
  return (
    <canvas
      role="img"
      aria-label="Event cover"
      ref={ref}
      width={W}
      height={H}
      className="my-3 w-full max-w-[240px] rounded-xl"
    />
  );
}
