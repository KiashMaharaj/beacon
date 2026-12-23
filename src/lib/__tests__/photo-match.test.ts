import { comparePhotos, similarity } from '../photo-match';
import type { ScoredMatch } from '../matching';
const item = (id: string, score = 60) => ({
  report: {id, photoUrl: id}, reasons: ['Same species'], score
} as ScoredMatch);
const vector = async (id: string) => {
  if (id === 'bad') throw new Error('offline');
  return new Float32Array(id === 'different' ? [0,1] : [1,0]);
};
const signal = new AbortController().signal;
test('preserves scores and unavailable slots without mutating initial order', async () => {
  const initial = [item('different', 70), item('bad'), item('similar')];
  const ranked = await comparePhotos('query', initial, signal, vector);
  expect(ranked.map(x => x.report.id)).toEqual(['similar','bad','different']);
  expect(ranked[0].score).toBe(60);
  expect(initial[0].report.id).toBe('different');
  expect(initial[2].reasons).toEqual(['Same species']);
});
test('stops after five attempts and leaves ties stable', async () => {
  const encode = jest.fn(vector);
  const initial = Array.from({length: 7}, (_, i) => item(String(i)));
  const ranked = await comparePhotos('query', initial, signal, encode);
  expect(encode).toHaveBeenCalledTimes(6);
  expect(ranked.map(x => x.report.id)).toEqual(initial.map(x => x.report.id));
  expect(ranked[5]).toBe(initial[5]);
});
test('fails closed on missing comparison, abort or invalid vector', async () => {
  await expect(comparePhotos('query',[item('bad'),item('ok')],signal,vector)).rejects.toThrow();
  const controller = new AbortController();
  controller.abort();
  await expect(comparePhotos('query',[item('a'),item('b')],controller.signal,vector)).rejects.toThrow();
  expect(() => similarity(new Float32Array([0]),new Float32Array([1]))).toThrow();
});
