/* The part of JSON Schema that docs/*.schema.json use, so the tests need no package. An unknown keyword is an error, not a pass */
const KIND = { array: Array.isArray, object: x => x !== null && typeof x === 'object' && !Array.isArray(x), string: x => typeof x === 'string', number: x => typeof x === 'number', integer: Number.isInteger, boolean: x => typeof x === 'boolean', null: x => x === null };
export function valid(s, x, root = s) {
  if (s === false) return false;
  const obj = KIND.object(x), arr = Array.isArray(x), rule = {
    $ref: r => valid(r.slice(2).split('/').reduce((o, k) => o[k], root), x, root), type: t => [t].flat().some(t => KIND[t](x)),
    properties: p => !obj || Object.keys(p).every(k => !(k in x) || valid(p[k], x[k], root)), additionalProperties: () => !obj || Object.keys(x).every(k => k in s.properties), required: r => !obj || r.every(k => k in x),
    prefixItems: p => !arr || p.every((q, i) => i >= x.length || valid(q, x[i], root)), items: q => !arr || x.slice(s.prefixItems?.length ?? 0).every(y => valid(q, y, root)), minItems: n => !arr || x.length >= n,
    minLength: n => typeof x !== 'string' || x.length >= n, minimum: n => typeof x !== 'number' || x >= n, pattern: p => typeof x !== 'string' || new RegExp(p, 'u').test(x),
    oneOf: l => l.filter(q => valid(q, x, root)).length === 1, anyOf: l => l.some(q => valid(q, x, root)), $schema: () => true, title: () => true, description: () => true, $defs: () => true,
  };
  return Object.entries(s).every(([k, v]) => { if (!rule[k]) throw new Error(`Unknown keyword ${k}`); return rule[k](v) });
}
