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
  app.S.ses = [];
});

function session(data: string, dayExtra = 0, dayType = 'intera') {
  return { id: data + dayType + dayExtra, data, dayExtra, dayType };
}

it('counts calendar and extra sessions separately, weighting half days as 0.5', () => {
  const stats = app.dayStats([
    session('2026-11-06'),
    session('2026-11-07', 1, 'mezza'),
    session('2026-11-09', 1),
    session('2026-11-13', 0, 'mezza'),
  ]);

  expect(stats.total).toEqual({ n: 4, eq: 3, full: 2, half: 2 });
  expect(stats.calendar).toEqual({ n: 2, eq: 1.5, full: 1, half: 1 });
  expect(stats.extra).toEqual({ n: 2, eq: 1.5, full: 1, half: 1 });
});

it('counts Fridays separately, including their full and half-day values', () => {
  const stats = app.dayStats([
    session('2026-11-06'),
    session('2026-11-07', 1, 'mezza'),
    session('2026-11-13', 1, 'mezza'),
  ]);

  expect(stats.friday).toEqual({ n: 2, eq: 1.5, full: 1, half: 1 });
});

it('treats previously saved sessions as full calendar days', () => {
  const stats = app.dayStats([{ id: 'legacy', data: '2026-11-06' }]);
  expect(stats.total).toEqual({ n: 1, eq: 1, full: 1, half: 0 });
  expect(stats.calendar).toEqual({ n: 1, eq: 1, full: 1, half: 0 });
  expect(stats.extra.n).toBe(0);
  expect(stats.friday).toEqual({ n: 1, eq: 1, full: 1, half: 0 });
});

it('shows the duration choice only while the day is marked extra', () => {
  app.sel = '2026-11-13';
  app.openF(null);
  app.F.cat = 'Giovani';
  app.form();

  expect(document.getElementById('fextra')).toBeTruthy();
  expect(document.querySelectorAll('[data-daytype]')).toHaveLength(0);
  expect(document.getElementById('sheet')?.textContent).not.toContain('Durata');

  const extra = document.getElementById('fextra') as HTMLInputElement;
  extra.checked = true;
  extra.dispatchEvent(new Event('change', { bubbles: true }));

  expect(document.querySelectorAll('[data-daytype]')).toHaveLength(2);
  expect(document.getElementById('sheet')?.textContent).toContain('Durata');

  (document.querySelector('[data-daytype="mezza"]') as HTMLButtonElement).click();
  expect(app.F.dayType).toBe('mezza');

  const extra2 = document.getElementById('fextra') as HTMLInputElement;
  extra2.checked = false;
  extra2.dispatchEvent(new Event('change', { bubbles: true }));

  expect(document.querySelectorAll('[data-daytype]')).toHaveLength(0);
  expect(app.F.dayExtra).toBe(0);
  expect(app.F.dayType).toBe('intera');
});

it('saves the extra and half-day choices with the session and keeps them when editing', () => {
  app.sel = '2026-11-13';
  app.openF(null);
  app.F.cat = 'Giovani';
  app.form();

  const extra = document.getElementById('fextra') as HTMLInputElement;
  extra.checked = true;
  extra.dispatchEvent(new Event('change', { bubbles: true }));
  (document.querySelector('[data-daytype="mezza"]') as HTMLButtonElement).click();
  app.saveF();

  expect(app.S.ses).toHaveLength(1);
  expect(app.S.ses[0]).toMatchObject({ data: '2026-11-13', dayExtra: 1, dayType: 'mezza' });
  const stored = JSON.parse(localStorage.getItem('lt_v1') || '{}');
  expect(stored.ses[0]).toMatchObject({ dayExtra: 1, dayType: 'mezza' });

  app.openF(app.S.ses[0]);
  expect(app.F.dayExtra).toBe(1);
  expect(app.F.dayType).toBe('mezza');
  app.saveF();
  expect(app.S.ses[0]).toMatchObject({ dayExtra: 1, dayType: 'mezza' });
});
