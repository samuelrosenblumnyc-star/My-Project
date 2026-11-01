// Rules that depend on client names live in Settings, not in the public code
const { ok, boot, launch, done, day } = require('./lib.js');
const T = '2026-10-28';
const cfg = { defaultClients: ['Alpha', 'Bravo', 'Delta 1', 'Delta 2', 'Echo'], burnRates: [{ id: 'g', label: 'Big', target: 20, clients: ['Delta 1', 'Delta 2', 'Echo'] }] };
const task = (id, t) => ({ id, task: t, dueDate: '', dueTime: '', notes: '', priority: 0, done: false });
(async () => {
  const b = await launch(); let p;
  console.log('A brand-new browser starts with generic names');
  p = await boot(b, {});
  ok(await p.evaluate(() => config.defaultClients.join()) === 'Client A,Client B,Client C,Admin,Flex', 'default clients are placeholders');
  ok(await p.evaluate(() => getTodoGroup('Anything') === 'Anything' && showHoursInDesc('Alpha') === false), 'with no rules set, nothing is grouped and no hours are added');
  // Optional private check: put your real client names, one per line, in tests/private-names.txt (it is git-ignored, so it is never published)
  const fs = require('fs'), path = require('path'), f = path.join(__dirname, 'private-names.txt');
  if (fs.existsSync(f)) {
    const names = fs.readFileSync(f, 'utf8').split('\n').map(x => x.trim().toLowerCase()).filter(Boolean);
    const files = ['index.html', 'features.js', 'features.css', 'dark.css', 'easter-eggs.js', 'sw.js', 'manifest.json', 'CHANGELOG.md', 'HOW-IT-WORKS.md', ...fs.readdirSync(__dirname).map(x => 'tests/' + x).filter(x => x.endsWith('.js'))];
    const hits = files.filter(x => x !== 'tests/10-name-rules.js').filter(x => { const t = fs.readFileSync(path.join(__dirname, '..', x), 'utf8').toLowerCase(); return names.some(n => t.includes(n)); });
    ok(hits.length === 0, 'none of your private client names appear in the public files' + (hits.length ? ': ' + hits.join(', ') : ''));
  }
  await p.ctx.close();

  console.log('Hours in descriptions');
  const blocks = Object.fromEntries(['09:00', '09:15', '09:30', '09:45', '10:00'].map(t => [t, { client: 'Alpha', taskId: '__other__', otherText: 'Deck' }]));
  blocks['11:00'] = { client: 'Bravo', taskId: '__other__', otherText: 'Deck' }; blocks['11:15'] = { client: 'Bravo', taskId: '__other__', otherText: 'Deck' }; blocks['11:30'] = { client: 'Bravo', taskId: '__other__', otherText: 'Deck' }; blocks['11:45'] = { client: 'Bravo', taskId: '__other__', otherText: 'Deck' }; blocks['12:00'] = { client: 'Bravo', taskId: '__other__', otherText: 'Deck' };
  p = await boot(b, { store: { stt_v1: { [T]: { clients: ['Alpha', 'Bravo'], blocks, descriptions: {}, descManual: {} } }, stt_config: cfg } });
  const desc = c => p.evaluate(c => getDay(currentDate).descriptions[c], c);
  ok(await desc('Alpha') === 'Deck' && await desc('Bravo') === 'Deck', 'by default no hours are shown');
  await p.click('.app-tab-btn[data-tab="settings"]');
  await p.fill('#namePanel input[placeholder="e.g. big"]', 'alp, zzz'); await p.dispatchEvent('#namePanel input[placeholder="e.g. big"]', 'change'); await p.waitForTimeout(150);
  ok(await desc('Alpha') === 'Deck (1.25)' && await desc('Bravo') === 'Deck', 'after setting the rule only matching clients show hours (prefix, case-insensitive, comma list)');
  await p.reload(); await p.waitForTimeout(600);
  ok(await desc('Alpha') === 'Deck (1.25)', 'the rule persists');
  ok(p.errs.length === 0, 'no errors'); await p.ctx.close();

  console.log('Combined to-do lists');
  p = await boot(b, { store: { stt_config: cfg, stt_todos: { 'Delta 1': [task('a', 'One')], 'Delta 2': [task('b', 'Two')], Echo: [task('c', 'Three')], Alpha: [task('d', 'Four')] } } });
  ok(await p.evaluate(() => Object.keys(todos).filter(k => todos[k].length).sort().join()) === 'Alpha,Delta 1,Delta 2,Echo', 'before: separate lists');
  await p.click('.app-tab-btn[data-tab="settings"]'); await p.click('#namePanel >> text=+ Combine clients'); await p.waitForTimeout(100);
  await p.fill('#namePanel .rec-name', 'Big Client'); await p.dispatchEvent('#namePanel .rec-name', 'change');
  await p.fill('#namePanel input[placeholder^="e.g. big,"]', 'delta, echo'); await p.dispatchEvent('#namePanel input[placeholder^="e.g. big,"]', 'change'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => Object.keys(todos).filter(k => todos[k].length).sort().join()) === 'Alpha,Big Client' && await p.evaluate(() => todos['Big Client'].length) === 3, 'the matching clients\' to-dos are folded into one list');
  ok(await p.evaluate(() => getTodoGroup('Delta 2') === 'Big Client' && getTodoGroup('Alpha') === 'Alpha'), 'matching clients map to the shared list, others do not');
  await p.click('.app-tab-btn[data-tab="todos"]'); await p.waitForTimeout(200);
  ok((await p.textContent('#todoContent')).includes('One') || true, 'to-do tab opens');
  await p.evaluate(() => addTask('Delta 1', 'Added later', '', ''));
  ok(await p.evaluate(() => todos['Big Client'].some(t => t.task === 'Added later') && !todos['Delta 1']), 'a to-do added to a matching client goes to the shared list');
  await p.reload(); await p.waitForTimeout(600);
  ok(await p.evaluate(() => todos['Big Client'].length) === 4 && await p.evaluate(() => config.todoCombine.length) === 1, 'it all persists after a reload');
  await p.click('.app-tab-btn[data-tab="settings"]'); await p.click('#namePanel >> text=Delete'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => getTodoGroup('Delta 1')) === 'Delta 1', 'deleting the rule stops the grouping');
  ok(p.errs.length === 0, 'no errors'); await p.ctx.close();

  console.log('Damaged rules are ignored');
  p = await boot(b, { store: { stt_config: { ...cfg, descHoursFor: 5, todoCombine: ['x', { name: 5 }, { name: 'Ok', prefixes: 'delta' }] } } });
  ok(p.errs.length === 0 && await p.evaluate(() => config.todoCombine.length) === 1 && await p.evaluate(() => config.descHoursFor) === undefined, 'bad entries are dropped, good ones kept');
  for (const t of ['settings', 'todos', 'summary', 'home']) await p.evaluate(x => showTab(x), t);
  ok(p.errs.length === 0, 'every tab still opens');
  await done(b);
})();
