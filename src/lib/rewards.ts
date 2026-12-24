export function level(points: number) {
  const start = points >= 5 ? 5 : points >= 3 ? 3 : points >= 1 ? 1 : 0;
  const next = start === 0 ? 1 : start === 1 ? 3 : start === 3 ? 5 : null;
  return {
    name: start === 0 ? 'Welcome' : start === 1 ? 'Level 1' : start === 3 ? 'Level 2' : 'Level 3',
    next,
  };
}
