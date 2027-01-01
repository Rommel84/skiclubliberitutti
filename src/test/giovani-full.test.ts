import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
let app: any;
beforeAll(() => {
  localStorage.clear();
  const html = readFileSync(path.resolve(__dirname, '../../public/app.html'), 'utf8');
  const body = /<body>([\s\S]*?)<\/body>/.exec(html)?.[1];
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!body || !script) throw new Error('Missing register document');
  document.body.innerHTML = body.replace(/<script>[\s\S]*?<\/script>/g, '');
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  app = window as any; app.eval(script);
});
beforeEach(() => {
  app.closeF(); app.CREADY = false; app.S.ses = [];
  app.S.ath = [{ id: 'normal', nome: 'Giovane normale', cat: 'Giovani' }, { id: 'full', nome: 'Giovane Full', cat: 'Giovani Full' }];
  app.openF(null); app.F.cat = 'Giovani'; app.F.pcol = false; app.form();
});
function check(selector: string, value: boolean) {
  const node = document.querySelector(selector) as HTMLInputElement;
  node.checked = value; node.dispatchEvent(new Event('change', { bubbles: true }));
}
it('keeps Full athletes in Giovani while filtering the subgroup separately', () => {
  expect(app.inC('Giovani', 'Giovani Full')).toBe(true);
  expect(app.inC('Giovani Full', 'Giovani')).toBe(false);
  expect(app.catsOf(app.S.ath[1])).toEqual(['Giovani', 'Giovani Full']);
});
it('registers second attendance only for Full and clears it when normal attendance is removed', () => {
  check('[data-fullp="full"]', true);
  expect(app.F.presenti).toEqual(['full']); expect(app.F.fullPresenti).toEqual(['full']);
  check('[data-p="full"]', false);
  expect(app.F.fullPresenti).toEqual([]);
  app.F.presenti = ['normal']; app.F.fullPresenti = ['normal']; app.fullNormalize(app.F);
  expect(app.F.fullPresenti).toEqual([]);
});
it('records both attendances from the Giovani screen without changing athlete membership', () => {
  expect(document.querySelector('[data-fullp="normal"]')).toBeNull();
  check('[data-fullp="full"]', true);
  expect(app.F.presenti).toEqual(['full']);
  expect(app.F.fullPresenti).toEqual(['full']);
  expect(app.S.ath[1].cat).toBe('Giovani Full');
  app.saveF();
  app.openF(app.S.ses[0]);
  expect((document.querySelector('[data-p="full"]') as HTMLInputElement).checked).toBe(true);
  expect((document.querySelector('[data-fullp="full"]') as HTMLInputElement).checked).toBe(true);
  check('[data-fullp="full"]', false);
  expect(app.F.presenti).toEqual(['full']);
  expect(app.F.fullPresenti).toEqual([]);
});
it('offers the second attendance only on the Giovani screens', () => {
  app.F.cat = 'Giovani Full'; app.form();
  expect(document.querySelectorAll('[data-fullp]')).toHaveLength(1);
  app.S.ath.push({ id: 'other', nome: 'Atleta Cuccioli', cat: 'Cuccioli Pro' });
  app.F.cat = 'Cuccioli Pro'; app.form();
  expect(document.querySelector('[data-p="other"]')).not.toBeNull();
  expect(document.querySelector('[data-fullp]')).toBeNull();
  app.F.presenti = ['other']; app.F.fullPresenti = ['other']; app.fullNormalize(app.F);
  expect(app.F.fullPresenti).toEqual([]);
});
it('saves and reopens an independent extra activity without replacing the common training', () => {
  check('[data-fullp="full"]', true);
  app.F.tipo = ['Campo libero']; app.F.det = { 'Campo libero': { sub: 'Sci da archi' } };
  app.F.fullActivity = { tipo: ['Pali'], det: { Pali: { disciplines: [{ sub: 'Gigante', giri: '4', porte: '20' }], focus: 'Focus Full' } } };
  app.form(); app.saveF(); const saved = app.S.ses[0];
  expect(saved.tipo).toEqual(['Campo libero']); expect(saved.fullPresenti).toEqual(['full']);
  app.openF(saved);
  expect(app.F.fullActivity.det.Pali.disciplines[0]).toEqual({ sub: 'Gigante', giri: '4', porte: '20' });
  expect(app.fullSummary(saved)).toContain('Gigante · 4 giri, 20 porte');
});
it('counts the second training separately without doubling the day or attributing it to non-Full athletes', () => {
  const session = { ...app.F, data: '2026-01-01', presenti: ['normal', 'full'], fullPresenti: ['full'], fullActivity: { tipo: ['Pali'], det: {} } };
  expect(app.fullAnalysis([session], 'full')).toContain('1 doppio allenamento');
  expect(app.fullAnalysis([session], 'normal')).toBe('');
  expect(app.dayStats([session]).total.n).toBe(1);
});
it('does not carry Full training over to other categories', () => {
  app.F.cat = 'Baby Race'; app.F.fullActivity = { tipo: ['Pali'], det: {} }; app.F.fullPresenti = ['full'];
  app.fullNormalize(app.F);
  expect(app.F.fullPresenti).toEqual([]); expect(app.F.fullActivity).toBeNull();
});

it('preserves Full attendance and activity through shared merging and restoration', () => {
  const session = { ...app.F, presenti: ['full'], fullPresenti: ['full'], fullActivity: { tipo: ['Pali'], det: { Pali: { sub: 'Gigante' } } } };
  const cloud = { ses: [session], ath: app.S.ath, seeded: 1 };
  const merged = app.merge3({ ses: [] }, cloud, { ses: [] });
  expect(merged.ses[0].fullPresenti).toEqual(['full']);
  app.cloudApply(merged);
  expect(app.S.ses[0].fullActivity.det.Pali.sub).toBe('Gigante');
});
