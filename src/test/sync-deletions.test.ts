import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';

let app: any;
beforeEach(() => {
  localStorage.clear();
  const html = readFileSync(path.resolve(__dirname, '../../public/app.html'), 'utf8');
  const body = /<body>([\s\S]*?)<\/body>/.exec(html)?.[1];
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!body || !script) throw new Error('Missing register document');
  document.body.innerHTML = body.replace(/<script>[\s\S]*?<\/script>/g, '');
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  app = window as any;
  app.eval(script);
  app.CREADY = false;
});

const ses = (id: string) => ({ id, data: '2026-12-15', cat: 'Cuccioli Pro', tipo: ['Pali'], presenti: [], det: {} });
const ids = (d: any) => d.ses.map((s: any) => s.id);

// Kept first: every app load adds its own click listeners to the shared test document.
it('deleting a session marks it as deleted and flags the change as unsent', () => {
  app.S.ses = [ses('a'), ses('b')];
  app.openF(app.S.ses[0]);
  (document.getElementById('del') as HTMLElement).click();
  expect(ids(app.S)).toEqual(['b']);
  expect(app.S.del.a).toBeTruthy();
  expect(localStorage.getItem('lt_pend')).toBe('1');
});

it('at startup the server wins: a phone with no unsent changes cannot bring back a deleted session', () => {
  const server = { ses: [ses('kept')], ath: [] };
  const stalePhone = { ses: [ses('kept'), ses('deleted-elsewhere')], ath: [] };
  expect(ids(app.firstMerge(server, stalePhone, false))).toEqual(['kept']);
});

it('a phone with unsent changes still adds its new sessions, but never a deleted one', () => {
  const server = { ses: [ses('kept')], ath: [], del: { gone: '2026-12-10' } };
  const phone = { ses: [ses('kept'), ses('gone'), ses('new-offline')], ath: [] };
  expect(ids(app.firstMerge(server, phone, true))).toEqual(['kept', 'new-offline']);
});

it('a deletion made on this phone before it reached the server is applied at startup', () => {
  const server = { ses: [ses('kept'), ses('x')], ath: [] };
  const phone = { ses: [ses('kept')], ath: [], del: { x: '2026-12-10' } };
  app.cloudApply(app.firstMerge(server, phone, true));
  expect(ids(app.S)).toEqual(['kept']);
});

it('when two phones conflict, a session deleted on the other phone stays deleted even if edited here', () => {
  const base = { ses: [ses('a')], ath: [] };
  const local = { ses: [{ ...ses('a'), note: 'modificata' }], ath: [] };
  const remote = { ses: [], ath: [], del: { a: '2026-12-10' } };
  app.cloudApply(app.merge3(base, local, remote));
  expect(ids(app.S)).toEqual([]);
});

it('automatic startup saves do not count as unsent changes', () => {
  expect(localStorage.getItem('lt_pend')).toBeNull();
});
