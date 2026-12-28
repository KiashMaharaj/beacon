import type { ScoredMatch } from './matching';
import type { Tensor } from '@tensorflow/tfjs';

async function load() {
  const tf = await import('@tensorflow/tfjs');
  await tf.ready();
  const base = await tf.loadLayersModel('/mobilenet/model.json');
  const encoder = tf.model({ inputs: base.inputs, outputs: base.getLayer('global_average_pooling2d_1').output });
  return { tf, encoder };
}

let model: ReturnType<typeof load> | undefined;
async function embed(url: string, signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const response = await fetch(url, { signal, credentials: 'same-origin', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('Image unavailable');
  const blob = await response.blob();
  if (blob.size > 10000000 || !blob.type.startsWith('image/')) throw new Error('Unsupported image');
  const bitmap = await createImageBitmap(blob, { resizeWidth: 224, resizeHeight: 224 });
  try {
    const { tf, encoder } = await (model ??= load().catch(error => {
      model = undefined;
      throw error;
    }));
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const features = tf.tidy(() => {
      const pixels = tf.browser.fromPixels(bitmap).toFloat().div(127.5).sub(1).expandDims();
      return encoder.predict(pixels) as Tensor;
    });
    try {
      return Float32Array.from(await features.data());
    } finally {
      features.dispose();
    }
  } finally {
    bitmap.close();
  }
}

export function similarity(a: Float32Array, b: Float32Array) {
  if (a.length !== b.length) throw new Error('Incompatible features');
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] ** 2;
    bb += b[i] ** 2;
  }
  const value = dot / Math.sqrt(aa * bb);
  if (!Number.isFinite(value)) throw new Error('Invalid features');
  return value;
}

// Preserve the slots of unexamined reports. The pilot weight is experimental.
export async function comparePhotos(foundUrl: string, matches: ScoredMatch[], signal: AbortSignal, encode = embed) {
  const query = await encode(foundUrl, signal);
  const slots: number[] = [];
  const scored: { match: ScoredMatch; visual: number; combined: number }[] = [];
  let tried = 0;
  for (const [index, match] of matches.entries()) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (tried === 5) break;
    if (!match.report.photoUrl) continue;
    tried++;
    try {
      const visual = similarity(query, await encode(match.report.photoUrl, signal));
      slots.push(index);
      scored.push({ match, visual, combined: 0.6 * match.score + 40 * visual });
    } catch {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    }
  }
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (slots.length < 2) throw new Error('Too few comparable photos');
  const best = Math.max(...scored.map(s => s.visual));
  const result = matches.slice();
  scored.sort((a,b) => b.combined - a.combined).forEach(({ match, visual }, i) => {
    const reason = visual === best ? 'Closest visual similarity in this comparison' : 'Photo compared';
    result[slots[i]] = { ...match, reasons: [reason, ...match.reasons] };
  });
  return result;
}
