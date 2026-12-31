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
  app = window as any;
  app.eval(script);
});
beforeEach(() => {
  localStorage.clear();
  app.closeF();
  app.CREADY = false;
  app.S.ses = [];
  app.REG.ath = '';
});

function select(name: string) {
  (document.querySelector(`[data-s="Pali"][data-x="${name}"]`) as HTMLButtonElement).click();
}
function fill(name: string, key: string, value: string) {
  (document.querySelector(`[data-disc="${name}"][data-pg="${key}"]`) as HTMLInputElement).value = value;
}
function start() {
  app.openF(null);
  app.F.cat = 'Giovani';
  app.F.tipo = ['Pali'];
  app.form();
}

it('saves Flipper and Gigante with independent laps and gates and restores them when editing', () => {
  start();
  select('Flipper');
  fill('Flipper', 'giri', '4');
  fill('Flipper', 'porte', '12');
  select('Gigante');
  fill('Gigante', 'giri', '6');
  fill('Gigante', 'porte', '25');
  app.saveF();
  const saved = app.S.ses[0];
  expect(saved.det.Pali.disciplines).toEqual([
    { sub: 'Flipper', giri: '4', porte: '12' },
    { sub: 'Gigante', giri: '6', porte: '25' },
  ]);
  expect(app.lab(saved)).toContain('Flipper · 4 giri, 12 porte; Gigante · 6 giri, 25 porte');
  app.openF(saved);
  expect((document.querySelector('[data-disc="Flipper"][data-pg="giri"]') as HTMLInputElement).value).toBe('4');
  expect((document.querySelector('[data-disc="Gigante"][data-pg="porte"]') as HTMLInputElement).value).toBe('25');
});

it('removes only the deselected discipline and preserves the other values', () => {
  start();
  select('Flipper');
  select('Gigante');
  fill('Gigante', 'giri', '7');
  select('Flipper');
  expect(app.F.det.Pali.disciplines).toEqual([{ sub: 'Gigante', giri: '7', porte: '' }]);
  expect(document.querySelector('[data-disc="Flipper"]')).toBeNull();
});

it('keeps the discipline, laps and gates from previously saved single-discipline sessions', () => {
  start();
  const legacy = { ...app.F, det: { Pali: { sub: 'Gigante', giri: '3', porte: '20' } } };
  app.openF(legacy);
  select('Flipper');
  expect(app.F.det.Pali.disciplines).toEqual([
    { sub: 'Gigante', giri: '3', porte: '20' },
    { sub: 'Flipper', giri: '', porte: '' },
  ]);
  app.saveF();
  expect(app.lab(app.S.ses[0])).toContain('Gigante · 3 giri, 20 porte');
});

it('counts both disciplines in analysis without counting the session as two days', () => {
  start();
  select('Flipper');
  select('Gigante');
  app.F.data = '2026-01-01';
  app.form();
  app.saveF();
  app.REG.cat = 'Giovani';
  const charts: Record<string, any> = {};
  app.pie = (title: string, values: any) => { charts[title] = values; return ''; };
  app.ana();
  expect(charts['Pali · disciplina']).toEqual({ Flipper: 1, Gigante: 1 });
  expect(app.dayStats(app.S.ses).total.n).toBe(1);
});