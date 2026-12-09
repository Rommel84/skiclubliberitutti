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
  app.S.rif = {};
  app.S.riflog = [];
  app.RIFD = '2026-11-10';
});

it('keeps existing ski-service data when creating the dated history', () => {
  app.S.rif = { athlete1: { o: ['Slalom', 'Gigante'], d: '2026-10-20' } };
  app.S.riflogm = 0;
  app.S.rifm = 1;
  app.mig();
  expect(app.S.riflog).toEqual([
    { id: 'rif_athlete1_2026-10-20', aid: 'athlete1', d: '2026-10-20', o: ['Slalom', 'Gigante'] },
  ]);
});

it('records separate interventions on different dates for the same athlete', () => {
  const athlete = app.S.ath[0];
  app.rifToggle(athlete.id, 'Gigante');
  app.RIFD = '2026-12-03';
  app.rifToggle(athlete.id, 'Slalom');
  expect(app.S.riflog).toHaveLength(2);
  expect(app.S.riflog.map((x: any) => x.d)).toEqual(['2026-11-10', '2026-12-03']);
  expect(app.S.rif[athlete.id]).toEqual({ o: ['Slalom'], d: '2026-12-03' });
});

it('updates one entry per athlete and date instead of duplicating it', () => {
  const athlete = app.S.ath[0];
  app.rifToggle(athlete.id, 'Gigante');
  app.rifToggle(athlete.id, 'Slalom');
  expect(app.S.riflog).toHaveLength(1);
  expect(app.S.riflog[0].o).toEqual(['Gigante', 'Slalom']);
});

it('restores the latest remaining intervention when a later one is removed', () => {
  const athlete = app.S.ath[0];
  app.rifToggle(athlete.id, 'Gigante');
  app.RIFD = '2026-12-03';
  app.rifToggle(athlete.id, 'Slalom');
  app.rifDelete(app.rifId(athlete.id, '2026-12-03'));
  expect(app.S.riflog).toHaveLength(1);
  expect(app.S.rif[athlete.id]).toEqual({ o: ['Gigante'], d: '2026-11-10' });
});

it('shows the selected day in the calendar register with its sequence number', () => {
  const athlete = app.S.ath[0];
  app.rifToggle(athlete.id, 'Gigante');
  app.RIFD = '2026-12-03';
  app.rifToggle(athlete.id, 'Slalom');
  app.RIFD = '2026-11-10';
  app.view = 'rif';
  app.REG.cat = athlete.cat;
  app.render();
  const text = document.getElementById('main')!.textContent || '';
  expect(text).toContain('Registro');
  expect(text).toContain('1ª volta');
  expect(text).toContain(athlete.nome);
  expect(document.querySelector('[data-rfd="2026-11-10"]')?.textContent).toContain('1');
});

it('merges and backs up interventions from different devices', () => {
  const left = { riflog: [{ id: 'rif_a_2026-11-10', aid: 'a', d: '2026-11-10', o: ['Gigante'] }] };
  const right = { riflog: [{ id: 'rif_b_2026-11-11', aid: 'b', d: '2026-11-11', o: ['Slalom'] }] };
  const merged = app.merge3({}, left, right);
  expect(merged.riflog.map((x: any) => x.id).sort()).toEqual(['rif_a_2026-11-10', 'rif_b_2026-11-11']);
  app.S.riflog = left.riflog;
  expect(app.bkPack().data.riflog).toEqual(left.riflog);
});
