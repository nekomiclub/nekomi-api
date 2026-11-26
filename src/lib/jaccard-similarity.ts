export default function weightedJaccard(
  a: string[],
  b: string[],
  weights: Map<string, number>,
) {
  const setA = new Set(a);
  const setB = new Set(b);
  const w = (g: string) => weights.get(g) ?? 1;

  let inter = 0;
  let union = 0;

  for (const g of setA) {
    union += w(g);
    if (setB.has(g)) inter += w(g);
  }
  for (const g of setB) if (!setA.has(g)) union += w(g);

  return union === 0 ? 0 : inter / union;
}