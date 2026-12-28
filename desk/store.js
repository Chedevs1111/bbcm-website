// Talks to api.php. The desk is one object on the server; each change is made here, then saved with the version it was based on.
// If someone else saved first, the server says 409: we take their version and make the same change again.
import { blank, handle, receive } from './desk.mjs';

let st, version;
export let unread = {}, wa = { on: false, open: [] };
export const session = { ended: () => {} };

export async function call(query, body) {
  const post = body !== undefined;
  let r;
  try { r = await fetch(`api.php?${new URLSearchParams(query)}`, post ? { method: 'POST', headers: { 'X-BBM': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); } catch { throw new Error('There is no internet connection. Nothing was saved.'); }
  const d = await r.json().catch(() => ({ error: 'The server gave no proper answer. Please try again.' }));
  if (r.ok) return d;
  if (r.status === 401 && query.do !== 'login') session.ended();
  throw Object.assign(new Error(d.error), { status: r.status });
}

/** The newest desk, with new website requests taken in. Answers what the screens show. */
export async function load(quiet) {
  for (let i = 0; ; i++) {
    const d = await call({ do: 'state', ...(quiet && { quiet: 1 }) });
    const next = d.state ? { ...blank(), ...JSON.parse(d.state) } : blank();
    for (const a of d.arrivals) receive(next, a);
    try {
      version = d.arrivals.length ? (await call({ do: 'state' }, { version: d.version, state: JSON.stringify(next), took: d.arrivals.map((a) => a.id) })).version : d.version;
      st = next; unread = d.unread; wa = d.wa;
      return Object.assign(handle(st, 'GET', 'state'), { arrived: d.arrivals.length, version });
    } catch (e) { if (e.status !== 409 || i === 4) throw e; }
  }
}

export async function change(method, path, body = {}) {
  for (let i = 0; ; i++) {
    const next = structuredClone(st), result = handle(next, method, path, body);
    try {
      version = (await call({ do: 'state' }, { version, state: JSON.stringify(next), took: [] })).version;
      st = next;
      return result;
    } catch (e) { if (e.status !== 409 || i === 4) throw e; await load(); }
  }
}
export const desk = () => st;
/** What the screens show, without asking the server again. */
export const seen = () => Object.assign(handle(st, 'GET', 'state'), { arrived: 0, version });
