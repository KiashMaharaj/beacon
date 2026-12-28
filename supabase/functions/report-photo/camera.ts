import "npm:@cwasm/jpeg-turbo@0.1.3/package.json" with { type: "json" };
// Legacy camera JPEGs only. Use scaled IDCT instead of allocating a 12 MP RGBA image.
// Reuse one isolated decoder for synchronous calls. No filesystem, network or other host imports.
import { PhotonImage } from "npm:@silvia-odwyer/photon@0.3.3/photon_rs.js";
const url = import.meta.resolve("npm:@cwasm/jpeg-turbo@0.1.3/jpeg-turbo.wasm");
const bytes = await Deno.readFile(new URL(url));
const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
if (
  Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !==
    "80ed55eef2d0ff276f837ef521fad8181ccdfa6f298f652f6e45aed7fbbbc871"
) throw Error("decoder");
const module = await WebAssembly.compile(bytes);
const reject = (): never => {
  throw Error("legacy jpeg");
};
const zero = () => 0;

function baseline(raw: Uint8Array) {
  // Accept only an 8-bit baseline frame with a single interleaved scan.
  let frame = false;
  for (let i = 2; i + 4 < raw.length;) {
    if (raw[i++] !== 255) reject();
    while (raw[i] === 255) i++;
    const marker = raw[i++];
    const size = raw[i] * 256 + raw[i + 1];
    if (size < 2 || i + size > raw.length) reject();
    if (marker === 0xda) {
      if (!frame || size !== 12 || raw[i + 2] !== 3) reject();
      return;
    }
    if (marker === 0xc0) {
      if (frame || size !== 17 || raw[i + 2] !== 8 || raw[i + 7] !== 3) {
        reject();
      }
      frame = true;
    } else if (
      !(marker >= 0xe0 && marker <= 0xef) &&
      ![0xc4, 0xdb, 0xdd, 0xfe].includes(marker)
    ) reject();
    i += size;
  }
  reject();
}

function createDecoder() {
  return new WebAssembly.Instance(module, {
    env: { setjmp: zero, longjmp: reject },
    wasi_snapshot_preview1: {
      environ_sizes_get: zero,
      environ_get: reject,
      proc_exit: reject,
      fd_close: reject,
      fd_seek: reject,
      fd_write: reject,
    },
  }).exports as unknown as {
    memory: WebAssembly.Memory;
    free: (ptr: number) => void;
    tjDestroy: (handle: number) => number;
    malloc: (n: number) => number;
    tjInitDecompress: () => number;
    tjDecompressHeader3: (...args: number[]) => number;
    tjDecompress2: (...args: number[]) => number;
  };
}

let decoder: ReturnType<typeof createDecoder> | undefined;
export function camera(raw: Uint8Array, width: number, height: number) {
  baseline(raw);
  const wasm = decoder ?? createDecoder();
  // Never reuse an instance after a trap or failed decode.
  decoder = undefined;
  const alloc = (n: number) => wasm.malloc(n) || reject();
  const src = alloc(raw.length),
    meta = alloc(16),
    handle = wasm.tjInitDecompress() || reject();
  new Uint8Array(wasm.memory.buffer, src, raw.length).set(raw);
  if (
    wasm.tjDecompressHeader3(
      handle,
      src,
      raw.length,
      meta,
      meta + 4,
      meta + 8,
      meta + 12,
    )
  ) reject();
  const [w, h] = new Uint32Array(wasm.memory.buffer, meta, 4);
  if (w !== width || h !== height) reject();
  const x = Math.ceil(w / 4),
    y = Math.ceil(h / 4),
    length = x * y * 4,
    dst = alloc(length);
  // TJPF_RGBA, TJFLAG_STOPONWARNING
  if (wasm.tjDecompress2(handle, src, raw.length, dst, x, x * 4, y, 7, 8192)) {
    reject();
  }
  const image = new PhotonImage(
    new Uint8Array(wasm.memory.buffer, dst, length),
    x,
    y,
  );
  wasm.tjDestroy(handle);
  for (const [ptr, size] of [[src, raw.length], [meta, 16], [dst, length]]) {
    new Uint8Array(wasm.memory.buffer, ptr, size).fill(0);
    wasm.free(ptr);
  }
  decoder = wasm;
  return { image, x, y };
}
