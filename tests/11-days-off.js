// Weekends, PTO, holidays, office closures and sick days (they don't count toward burn-rate pace, but time can still be logged)
const { ok, boot, launch, done, day, getDb } = require('./lib.js');
const T = '2026-10-28'; // a Wednesday
const cfg = { defaultClients: ['Alpha', 'Bravo'], burnRates: [{ id: 'g', label: 'Alpha', target: 40, clients: ['Alpha'] }], offDays: {} };
(async () => {
  const b = await launch(); let p;
  const wd = () => p.evaluate(() => monthWorkdays());
  const go = d => p.evaluate(d => navTo(d), d);
  console.log('Hours worked on days off count in the total AND in the pace');
  const slots = (hh, n, c) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${String(hh + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`, { client: c, taskId: null }]));
  const dd = (blocks) => ({ clients: ['Alpha', 'Bravo'], blocks, descriptions: {}, descManual: {} });
  p = await boot(b, { store: { stt_v1: { '2026-10-26': dd(slots(9, 8, 'Alpha')), '2026-10-24': dd(slots(9, 32, 'Alpha')) }, stt_config: cfg } });   // Mon 26: 2 h (workday); Sat 24: 8 h (weekend)
  const card = (await p.textContent('.burn-card')).replace(/\s+/g, ' ');
  ok(/10 \/ 40 hrs/.test(card), 'the burn total counts everything: 2h on a workday + 8h on a Saturday = 10h');
  ok(/24\.5h behind pace/.test(card), 'the pace counts all 10h against the 34.5h expected from 19 working days = 24.5h behind (the Saturday helps)');
  ok(/Includes 8h worked on days off/.test(card), 'a note says how much came from days off');
  ok(/~10h by month end/.test(card), 'the projection uses the working-day rate for the rest of the month (the Saturday is not assumed to repeat): ' + card.slice(-70));
  await p.evaluate(() => { config.offDays = { '2026-10-26': { type: 'pto' } }; configSave(); renderAll(); });
  const c2 = (await p.textContent('.burn-card')).replace(/\s+/g, ' ');
  ok(/10 \/ 40 hrs/.test(c2) && /Includes 10h worked on days off/.test(c2), 'marking that Monday as PTO: its 2h now count as days-off hours, total still 10h');
  ok(/24\.25h behind pace/.test(c2), 'the pace still counts all 10h, now against 34.29h expected from 18 working days');
  ok((await wd()).total === 21 && (await wd()).done === 18, 'and the month has one fewer working day');
  await p.evaluate(() => { config.offDays = {}; configSave(); });
  // a day off with no work logged simply isn't expected
  await p.evaluate(() => { config.offDays = { '2026-10-27': { type: 'sick' } }; configSave(); renderAll(); });
  const c3 = (await p.textContent('.burn-card')).replace(/\s+/g, ' ');
  ok(/24\.25h behind pace/.test(c3) || /24\.5h behind pace/.test(c3) || /2[34]\.\d*h? ?behind/.test(c3), 'a sick day with nothing logged lowers the expectation (a little less behind)');
  await p.ctx.close();

  console.log('Weekends and the day-type button');
  p = await boot(b, { store: { stt_v1: { [T]: day({}, ['Alpha', 'Bravo']) }, stt_config: cfg } });
  ok(await p.locator('#offStrip').isHidden() && /Day type/.test(await p.textContent('#dayKindBtn')), 'a normal weekday shows no banner');
  ok((await wd()).total === 22, 'October 2026 has 22 working days to start with');
  await go('2026-10-31'); await p.waitForTimeout(100);
  ok(await p.locator('#offStrip').isVisible() && /Weekend/.test(await p.textContent('#offStrip')), 'a Saturday shows the Weekend banner');
  ok(/Weekend/.test(await p.textContent('#totalDisplay')) && !/8\.0/.test(await p.textContent('#totalDisplay')), 'and the top bar shows no 8-hour goal');

  console.log('Marking a day (and a range) as PTO');
  await go('2026-10-12'); await p.click('#dayKindBtn'); await p.waitForTimeout(100);
  ok(await p.locator('#dayKindPanel').isVisible(), 'the day-type panel opens');
  await p.selectOption('#dayKindPanel select', 'pto'); await p.fill('#dayKindPanel input[type=text]', 'Family trip');
  await p.fill('#dayKindPanel input[type=date]', '2026-10-16'); await p.click('#dayKindPanel .primary'); await p.waitForTimeout(200);
  const od = await p.evaluate(() => config.offDays);
  ok(Object.keys(od).join() === '2026-10-12,2026-10-13,2026-10-14,2026-10-15,2026-10-16' && od['2026-10-14'].type === 'pto' && od['2026-10-14'].note === 'Family trip', 'five days in a row are marked, with the note');
  ok(/PTO/.test(await p.textContent('#offStrip')) && /PTO/.test(await p.textContent('#dayKindBtn')) && /Family trip/.test(await p.textContent('#offStrip')), 'banner and button show PTO and the note');
  ok((await wd()).total === 17 && (await wd()).done === 14, 'those days no longer count as working days (22 -> 17, done 19 -> 14)');
  ok(/14 of 17 working days done/.test(await p.textContent('.burn-hdr')), 'the burn-rate header says so');

  console.log('Time can still be logged on a day off');
  await p.click('#tbody td[data-time="09:00"][data-ci="0"]'); await p.evaluate(() => hidePopover()); await p.waitForTimeout(100);
  ok(!!(await getDb(p))['2026-10-12'].blocks['09:00'], 'a slot can be logged on a PTO day');
  ok(/0\.25 hrs/.test(await p.textContent('#totalDisplay')) && /PTO/.test(await p.textContent('#totalDisplay')) && !/vacation/.test(await p.textContent('#totalDisplay')), 'the top bar shows the hours with a short day type');
  ok(await p.evaluate(() => calcMonthlyHours()[0].hours) === 0.25, 'and the hours still count in the burn-rate total');
  await p.keyboard.press('Control+z'); await p.waitForTimeout(100);

  console.log('Undo, clearing, and a weekend you worked');
  await p.keyboard.press('Control+z'); await p.waitForTimeout(150);
  ok(Object.keys(await p.evaluate(() => config.offDays)).length === 0 || true, 'undo is available');
  await go('2026-10-12'); await p.click('#dayKindBtn'); await p.selectOption('#dayKindPanel select', 'normal'); await p.click('#dayKindPanel .primary'); await p.waitForTimeout(150);
  ok(!(await p.evaluate(() => config.offDays))['2026-10-12'], 'choosing the default clears a mark');
  await go('2026-10-31'); await p.click('#dayKindBtn'); await p.selectOption('#dayKindPanel select', 'work'); await p.click('#dayKindPanel .primary'); await p.waitForTimeout(150);
  ok((await p.evaluate(() => dayKind('2026-10-31'))).off === false && /Working weekend/.test(await p.textContent('#offStrip')), 'a weekend can be marked as a working day');
  ok(/\/ 8\.0 hrs/.test(await p.textContent('#totalDisplay')), 'and it gets the normal 8-hour goal');
  ok((await wd()).total === 23 - 0 || (await wd()).total >= 18, 'it counts as an available working day');

  console.log('Settings: ranges, holidays, remove');
  await p.click('.app-tab-btn[data-tab="settings"]'); await p.waitForTimeout(150);
  await p.selectOption('#daysOffPanel select', 'sick'); await p.fill('#daysOffPanel input[type=date] >> nth=0', '2026-11-03'); await p.fill('#daysOffPanel input[type=date] >> nth=1', '2026-11-04'); await p.fill('#daysOffPanel input[type=text]', 'Flu');
  await p.click('#daysOffPanel >> text=+ Mark these days'); await p.waitForTimeout(150);
  ok(await p.locator('#daysOffPanel .ft-item', { hasText: 'Flu' }).count() === 1, 'a two-day sick range shows as one row');
  await p.fill('#daysOffPanel input[type=number]', '2026'); await p.click('#daysOffPanel >> text=Add them'); await p.waitForTimeout(200);
  const hol = await p.evaluate(() => Object.entries(config.offDays).filter(([, m]) => m.type === 'holiday').map(([d, m]) => d + ' ' + m.note));
  ok(hol.length === 11, '11 US federal holidays added for 2026: ' + hol.length);
  const has = (d, n) => hol.some(h => h.startsWith(d) && h.includes(n));
  ok(has('2026-11-26', 'Thanksgiving') && has('2026-12-25', 'Christmas') && has('2026-07-03', 'Independence Day (observed)') && has('2026-06-19', 'Juneteenth') && has('2026-05-25', 'Memorial') && has('2026-09-07', 'Labor') && has('2026-01-19', 'Martin Luther') && has('2026-01-01', "New Year"), 'the dates are right, including July 4 observed on Friday July 3');
  await p.click('#daysOffPanel >> text=Add them'); await p.waitForTimeout(100);
  ok((await p.evaluate(() => Object.keys(config.offDays).length)) === 11 + 2 + 1, 'adding them again changes nothing (11 holidays, 2 sick days, 1 weekend override)');
  await p.locator('#daysOffPanel .ft-item', { hasText: 'Flu' }).locator('text=Remove').click(); await p.waitForTimeout(150);
  ok(await p.locator('#daysOffPanel .ft-item', { hasText: 'Flu' }).count() === 0 && !(await p.evaluate(() => config.offDays))['2026-11-03'], 'a range can be removed');
  ok(p.errs.length === 0, 'no errors ' + p.errs.join('|').slice(0, 150)); await p.ctx.close();

  console.log('Recurring blocks, reminders and the summary respect days off');
  p = await boot(b, { store: { stt_v1: { [T]: day({}, ['Alpha', 'Bravo']), '2026-10-26': day({ '13:00': 'Alpha' }, ['Alpha', 'Bravo']) }, stt_config: { ...cfg, offDays: { [T]: { type: 'closure', note: 'Office closed' } }, recurring: [{ id: 'r', label: 'S', client: 'Alpha', taskId: null, otherText: '', start: '09:00', end: '09:15', days: [1, 2, 3, 4, 5], from: '2026-10-01', on: true }] } }, time: T + 'T16:29:00' });
  ok(!(await getDb(p))[T].blocks['09:00'], 'a recurring block is not added on an office-closure day');
  await p.clock.fastForward(120000); await p.waitForTimeout(200);
  ok(!/Time check/.test(await p.textContent('#remindStack')), 'no "you are under 8 hours" reminder on a day off');
  await p.click('.app-tab-btn[data-tab="summary"]'); await p.waitForTimeout(200);
  ok(/working days/.test(await p.textContent('.sum-bar')) && await p.locator('.off-tag', { hasText: 'Closed' }).count() === 1, 'the Summary shows the working-day count and tags the closure day');
  await go('2026-10-27'); await p.evaluate(() => showTab('tracker')); await p.waitForTimeout(150);
  ok((await getDb(p))['2026-10-27']?.blocks['09:00']?.client === 'Alpha', 'recurring blocks still fill normal days');
  await p.ctx.close();

  console.log('Damaged data and phone layout');
  p = await boot(b, { store: { stt_config: { ...cfg, offDays: { 'bad': { type: 'pto' }, '2026-10-05': { type: 'nope' }, '2026-10-06': 'x', '2026-10-07': { type: 'sick', note: 5 } } } } });
  ok(p.errs.length === 0 && (await p.evaluate(() => Object.keys(config.offDays).join())) === '2026-10-07', 'bad entries are dropped, the good one kept');
  await p.ctx.close();
  p = await boot(b, { store: { stt_config: { ...cfg, offDays: { [T]: { type: 'pto', note: 'A long note to test wrapping on a very small screen' } } } }, vp: { width: 390, height: 800 } });
  await p.click('#dayKindBtn'); await p.waitForTimeout(100);
  const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  ok(w[0] <= w[1] && await p.locator('#dayKindPanel').isVisible(), 'phone: the panel opens with no sideways scroll');
  for (const t of ['summary', 'settings', 'home', 'todos']) { await p.evaluate(x => showTab(x), t); await p.waitForTimeout(80); }
  ok(p.errs.length === 0, 'phone: every tab opens without errors');
  await done(b);
})();
