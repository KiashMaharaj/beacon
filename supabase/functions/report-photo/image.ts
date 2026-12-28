import {
  fliph,
  flipv,
  initSync,
  PhotonImage,
  resize,
  rotate,
  SamplingFilter,
} from 'npm:@silvia-odwyer/photon@0.3.3/photon_rs.js';
import { imageSize } from 'npm:image-size@2.4.0';
const path = import.meta.resolve('npm:@silvia-odwyer/photon@0.3.3/photon_rs_bg.wasm');
initSync({ module: await Deno.readFile(new URL(path)) });

export function clean(raw: Uint8Array) {
  const known = raw[0] === 255 && raw[1] === 216 && raw[2] === 255 ||
    raw[0] === 137 && raw[1] === 80 && raw[2] === 78 && raw[3] === 71 ||
    String.fromCharCode(...raw.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...raw.slice(8, 12)) === 'WEBP';
  if (!known) throw Error('format');
  const { width, height, orientation = 1, type } = imageSize(raw);
  if (
    !['jpg', 'jpeg', 'png', 'webp'].includes(type ?? '') || !width || !height ||
    width * height > 5000000 || Math.max(width, height) > 4096
  ) throw Error('dimensions');
  let img = PhotonImage.new_from_byteslice(raw);
  function replace(next: PhotonImage) {
    img.free();
    img = next;
  }
  try {
    if (img.get_width() !== width || img.get_height() !== height) throw Error('dimensions');
    const scale = 1200 / Math.max(width, height);
    if (scale < 1) {
      replace(
        resize(
          img,
          Math.max(1, Math.round(width * scale)),
          Math.max(1, Math.round(height * scale)),
          SamplingFilter.Triangle,
        ),
      );
    }
    if (orientation === 2 || orientation === 7) fliph(img);
    if (orientation === 4 || orientation === 5) flipv(img);
    if (orientation === 3) replace(rotate(img, 180));
    if ([5, 6, 7].includes(orientation)) replace(rotate(img, 90));
    if (orientation === 8) replace(rotate(img, 270));
    return img.get_bytes_jpeg(85);
  } finally {
    img.free();
  }
}
