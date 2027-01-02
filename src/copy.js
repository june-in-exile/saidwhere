/* Copies of sentences on Cut Recording, which are heard once more. A copy has a number of its own, after those of all the sentences of the recording, and the list copies says for each which of them it is of. So nothing that goes by the numbers changes when one is made. Words, splits and what was taken out of the middle belong to the recording, so a sentence and its copies share them. count is how many there are with the copies. No DOM here, and nothing given is changed */

/* S: the sentences after the splits. A copy has everything of its sentence, and copy: the number of that */
export const withCopies = (S, copies = []) => copies.length ? [...S, ...copies.map(i => ({ ...S[i], copy: i }))] : S;
/* Only those of the recording */
export const recorded = S => S.at(-1)?.copy === undefined ? S : S.slice(0, S.findIndex(s => s.copy !== undefined));
/* Where a sentence is in the recording. -1 is what comes before the first, and count what comes after the last */
export const originIn = (count, copies) => { const n = count - copies.length; return i => i < n ? i : copies[i - n] ?? n };
export const originOf = S => { const n = recorded(S).length; return i => i < n ? i : S[i]?.copy ?? n };

/* ids: the sentences to copy. The copies go after the sentence after, which can also be of one that was deleted since, or else after the last of them in the list, in the same order, muted, merged and with the same edges as they are. lines: which of them were merged, where that was before one was deleted. Gives what is new of the edits */
export function addCopies({ gone, mute, order, moved, groups, copies }, count, ids, after, lines = groups) {
  const own = new Set(ids), out = new Set(gone), view = order ?? Array.from({ length: count }, (_, i) => i), L = view.filter(i => own.has(i) && (after !== undefined || !out.has(i))); if (!L.length) return null;
  const twin = new Map(L.map((i, k) => [i, count + k])), at = view.indexOf(after ?? L.at(-1)) + 1, twins = L => L.filter(i => twin.has(i)).map(i => twin.get(i));
  return {
    copies: [...copies, ...L.map(originIn(count, copies))], order: [...view.slice(0, at), ...twin.values(), ...view.slice(at)], mute: [...mute, ...twins(mute)].sort((a, b) => a - b), groups: [...groups, ...lines.filter(g => g.every(i => twin.has(i))).map(twins)],
    moved: [...moved.map(m => m.line === count ? { ...m, line: count + L.length } : m), ...moved.filter(m => twin.has(m.line)).map(m => ({ ...m, line: twin.get(m.line) }))].sort((a, b) => a.line - b.line),
  };
}
/* The same edits without the copies that were deleted: nothing but Undo brings them back, and that is not kept */
export function dropCopies(now) {
  const { gone, mute, order, moved, groups, copies } = now, out = new Set(gone); if (!copies.length) return now;
  const count = order.length, n = count - copies.length, kept = copies.map((_, k) => n + k).filter(i => !out.has(i)), to = new Map([...kept, count].map((i, k) => [i, n + k])), up = i => i < n ? i : to.get(i), all = L => L.map(up).filter(i => i !== undefined);
  return { ...now, copies: kept.map(i => copies[i - n]), gone: all(gone), mute: all(mute), order: all(order), groups: groups.map(all), moved: moved.map(m => ({ ...m, line: up(m.line) })).filter(m => m.line !== undefined) };
}
/* Sentence line of the recording is split in two, and its copies with it. Gives the new numbers of each sentence: two for those */
export function halvesOf(count, copies, line) {
  const n = count - copies.length, before = k => copies.slice(0, k).filter(c => c === line).length;
  return i => { if (i < n) return i < line ? [i] : i === line ? [i, i + 1] : [i + 1]; const at = i + 1 + before(i - n); return copies[i - n] === line ? [at, at + 1] : [at] };
}
