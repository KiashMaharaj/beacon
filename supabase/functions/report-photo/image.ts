import { camera } from "./camera.ts";
import {
  fliph,
  flipv,
  initSync,
  PhotonImage,
  resize,
  rotate,
  SamplingFilter,
} from "npm:@silvia-odwyer/photon@0.3.3/photon_rs.js";
import { imageSize } from "npm:image-size@2.4.0";
const path = import.meta.resolve(
  "npm:@silvia-odwyer/photon@0.3.3/photon_rs_bg.wasm",
);
initSync({ module: await Deno.readFile(new URL(path)) });

export function clean(raw: Uint8Array, edge: 480 | 1200 = 1200) {
  const known = raw[0] === 255 && raw[1] === 216 && raw[2] === 255 ||
    raw[0] === 137 && raw[1] === 80 && raw[2] === 78 && raw[3] === 71 ||
    String.fromCharCode(...raw.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...raw.slice(8, 12)) === "WEBP";
  if (!known || raw.length > 8 * 1024 * 1024) throw Error("format");
  const { width, height, orientation = 1, type } = imageSize(raw);
  const legacy = type === "jpg" && width * height > 5000000;
  // This common 16 MP camera frame decodes at 1/4 to 867 × 1156.
  // Keep every other input on its existing pixel and side limits.
  const phone16 = legacy && Math.max(width, height) === 4624 &&
    Math.min(width, height) === 3468;
  if (
    !["jpg", "jpeg", "png", "webp"].includes(type ?? "") || !width || !height ||
    (!phone16 && (width * height > (legacy ? 12500000 : 5000000) ||
      Math.max(width, height) > 4096))
  ) throw Error("dimensions");
  const scaled = legacy ? camera(raw, width, height) : null;
  let img = scaled?.image ?? PhotonImage.new_from_byteslice(raw);
  function replace(next: PhotonImage) {
    img.free();
    img = next;
  }
  try {
    if (
      img.get_width() !== (scaled?.x ?? width) ||
      img.get_height() !== (scaled?.y ?? height)
    ) throw Error("dimensions");
    const scale = edge / Math.max(img.get_width(), img.get_height());
    if (scale < 1 && (!scaled || edge === 480)) {
      replace(
        resize(
          img,
          Math.max(1, Math.round(img.get_width() * scale)),
          Math.max(1, Math.round(img.get_height() * scale)),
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
