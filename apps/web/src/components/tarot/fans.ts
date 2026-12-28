// These are positions in the server's permutation, never card identities.
export function dealFans(choices: number[]) {
  const deck = Array.from({ length: 78 }, (_, i) => i).filter(
    (i) => !choices.includes(i)
  );
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  // Keep reserved slots addressable if the last pick is undone.
  deck.push(...choices);
  return Array.from({ length: 13 }, (_, i) => deck.slice(i * 6, i * 6 + 6));
}
