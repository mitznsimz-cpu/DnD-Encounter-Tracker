// Session log and quick notes regression test (added v1.120).
// The combat log now runs for the whole session: starting or loading an
// encounter adds a divider instead of wiping it, and only Clear (or a deliberate
// "fresh log" when yesterday's entries are still there) empties it. Quick notes
// is a floating, non-blocking notes box that writes into the same log. This
// pins both, including the parts that are easy to break later: the shortcuts
// still working with the notes open, notes shown as text, the box keeping clear
// of the bulk-actions bar on phones, and its state surviving a reload.
// Usage: node tests/run-log.js <file.html>
const { chromium } = require('playwright');
const path = require('path');
const target = process.argv[2] || 'tracker.html';
const url = 'file://' + path.resolve(target);

(async () => {
  const browser = require('./_consent')(await chromium.launch());   // answered the online notice (v1.124)
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(450);
  await page.evaluate(() => { try { dismissWelcome(); } catch (e) {} });

  const res = [];
  const t = (name, ok, extra) => res.push([name, !!ok, extra || '']);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const modalOn = () => ev(() => document.getElementById('mtzModalBg').classList.contains('on'));
  const seed = () => ev(() => {
    const mk = (id, name, type, init) => ({ id, name, type, initiative: init, ac: 12, maxHP: 10, currentHP: 10, tempHP: 0,
      conditions: [], deathSaves: { success: 0, failure: 0 }, statSlug: null });
    cbs = [mk(1, 'Lyra', 'player', 18), mk(2, 'Goblin 1', 'monster', 12)];
    cbs.forEach(c => ensureCbDefaults(c));
    uid = 2; round = 1; active = 0; render();
    combatLog = [{ type: 'damage', text: 'Goblin 1 took 5 damage', round: 1, ts: Date.now() }];
  });

  // ── 1. New Encounter keeps the log and adds a divider
  await seed();
  await ev(() => newEncounterConfirmed()); await page.waitForTimeout(50);
  let L = await ev(() => combatLog.map(e => e.type + ':' + e.text));
  t('New Encounter keeps the log', L.length === 2 && L[0] === 'damage:Goblin 1 took 5 damage', JSON.stringify(L));
  t('…and adds an encounter divider', L[1] === 'encounter:⚔ New encounter started');
  t('no fresh-log question on the same day', !(await modalOn()));
  t('the New Encounter confirmation says the log carries on',
    await ev(() => { cbs = [{ id: 1, name: 'X', type: 'monster', initiative: 1, ac: 10, maxHP: 1, currentHP: 1, tempHP: 0, conditions: [], deathSaves: { success: 0, failure: 0 } }];
      clearAll(); const m = document.getElementById('mtzModalMsg').textContent; mtzModalClose(false); return /combat log carries on/.test(m); }));

  // ── 2. Library load and Quick Load add dividers too
  await seed();
  await ev(() => { localStorage.setItem('enc_library', JSON.stringify([{ name: 'Goblin Ambush', date: Date.now(), data: { cbs: [{ id: 1, name: 'Wolf', type: 'monster', initiative: 9, ac: 13, maxHP: 11, currentHP: 11, tempHP: 0, conditions: [], deathSaves: { success: 0, failure: 0 } }], round: 1, active: -1, uid: 1 } }])); cbs = []; loadFromLibrary(0); });
  await page.waitForTimeout(80);
  L = await ev(() => combatLog.map(e => e.type + ':' + e.text));
  t('library load keeps the log, divider names the encounter',
    L.length === 2 && /^encounter:📂 Goblin Ambush loaded from the library — 1 combatants, round 1$/.test(L[1]), JSON.stringify(L));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), ev(() => loadEnc())]);
  await chooser.setFiles({ name: 'enc.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ cbs: [{ id: 1, name: 'Bear', type: 'monster', initiative: 7, ac: 11, maxHP: 19, currentHP: 19, tempHP: 0, conditions: [], deathSaves: { success: 0, failure: 0 } }], round: 2, active: 0, uid: 1 })) });
  await page.waitForTimeout(250);
  L = await ev(() => combatLog.map(e => e.type + ':' + e.text));
  t('Quick Load keeps the log and adds a divider', L.length === 3 && L[2] === 'encounter:📂 Encounter loaded — 1 combatants, round 2', JSON.stringify(L));

  // ── 3. Yesterday's log: asked once, three answers
  const stale = () => ev(() => { combatLog = [{ type: 'note', text: 'old', round: 3, ts: Date.now() - 36 * 3600 * 1000 }]; });
  await stale(); await ev(() => newEncounterConfirmed()); await page.waitForTimeout(50);
  const q = await ev(() => document.getElementById('mtzModalMsg').textContent);
  t('a previous day\'s log: asked whether to start fresh', await modalOn() && /still holds entries from .+\. Start a fresh log/.test(q), q);
  await ev(() => mtzModalClose(true)); await page.waitForTimeout(50);
  L = await ev(() => combatLog.map(e => e.type + ':' + e.text));
  t('Fresh log: only the new divider remains', L.length === 1 && L[0] === 'encounter:⚔ New encounter started', JSON.stringify(L));
  await stale(); await ev(() => newEncounterConfirmed()); await page.waitForTimeout(50);
  await ev(() => mtzModalClose(false, true)); await page.waitForTimeout(50);
  t('Keep going: old entries kept, divider added', (await ev(() => combatLog.length)) === 2);
  await stale(); await ev(() => newEncounterConfirmed()); await page.waitForTimeout(50);
  const [dl] = await Promise.all([page.waitForEvent('download'), ev(() => mtzModalThird())]);
  await page.waitForTimeout(50);
  t('Export, then fresh: a log file downloads and the log starts fresh',
    /^session_log_.+\.txt$/.test(dl.suggestedFilename()) && (await ev(() => combatLog.length)) === 1, dl.suggestedFilename());
  await stale(); await ev(() => newEncounterConfirmed()); await page.waitForTimeout(50);
  await page.keyboard.press('Escape'); await page.waitForTimeout(50);
  t('Escape on the question still leaves the divider', (await ev(() => combatLog.at(-1).type)) === 'encounter' && (await ev(() => combatLog.length)) === 2);

  // ── 4. Clear is saved
  await ev(() => { clearLog(); mtzModalClose(true); });
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(450);
  await ev(() => { try { dismissWelcome(); } catch (e) {} });
  t('Clear Log survives a reload', (await ev(() => combatLog.length)) === 0);

  // ── 5. Quick notes
  await seed();
  t('quick notes start closed, as a pill', await ev(() => !qnIsOpen() && getComputedStyle(document.getElementById('qnotesPill')).display !== 'none'));
  await page.keyboard.press('l'); await page.waitForTimeout(80);
  t('L opens the notes and focuses the box', await ev(() => qnIsOpen() && document.activeElement.id === 'qnotesIn'));
  await page.keyboard.type('crit on Lyra, low roll'); await page.keyboard.press('Enter'); await page.waitForTimeout(50);
  const note = await ev(() => combatLog.at(-1));
  t('Enter logs a DM note stamped with whose turn it is', note.type === 'note' && note.dm === true && note.text === '📝 Lyra’s turn: crit on Lyra, low roll', JSON.stringify(note));
  t('typing "l" in the box did not toggle anything', await ev(() => qnIsOpen()));
  t('the box is ready for the next note', await ev(() => document.activeElement.id === 'qnotesIn' && document.getElementById('qnotesIn').value === ''));
  t('the list shows the note', await ev(() => /Lyra’s turn: crit on Lyra, low roll/.test(document.getElementById('qnotesList').textContent)));
  t('"Notes only" hides automatic events', await ev(() => !/took 5 damage/.test(document.getElementById('qnotesList').textContent)));
  await ev(() => qnFilterToggle());
  t('"Everything" shows them', await ev(() => /took 5 damage/.test(document.getElementById('qnotesList').textContent)));
  await ev(() => qnFilterToggle());
  await ev(() => { document.getElementById('qnotesIn').value = '<img src=x onerror=window.__qx=1>'; qnAdd(); });
  t('a note is shown as text, never markup', await ev(() => !document.querySelector('#qnotesList img') && !window.__qx && /<img src=x/.test(document.getElementById('qnotesList').textContent)));
  await ev(() => document.activeElement.blur());
  const a0 = await ev(() => active); await page.keyboard.press('n'); const a1 = await ev(() => active);
  t('with the notes open (not typing), N still advances the turn', a1 !== a0);
  await page.focus('#qnotesIn'); await page.keyboard.press('Escape'); await page.waitForTimeout(50);
  t('Esc in the box closes the notes and returns focus to the pill', await ev(() => !qnIsOpen() && document.activeElement.id === 'qnotesPill'));
  t('the pill counts the session\'s notes', await ev(() => document.getElementById('qnotesCount').textContent === '2'));
  await ev(() => { qnSetOpen(true); openLogPanel(); });
  t('hidden while the full log panel is open', await ev(() => getComputedStyle(document.getElementById('qnotes')).display === 'none'));
  await ev(() => closeLogPanel());
  t('back when the log panel closes', await ev(() => getComputedStyle(document.getElementById('qnotes')).display !== 'none'));
  t('the log panel shows the same notes', await ev(() => { openLogPanel(); const ok = /crit on Lyra/.test(document.getElementById('logBody').textContent); closeLogPanel(); return ok; }));
  // drag by the title bar, then reload: open state and position remembered
  const bar = await page.locator('#qnotesBar').boundingBox();
  await page.mouse.move(bar.x + 40, bar.y + 10); await page.mouse.down();
  await page.mouse.move(bar.x + 340, bar.y - 290, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(50);
  const moved = await page.locator('#qnotes').boundingBox();
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(450);
  const back = await page.locator('#qnotes').boundingBox();
  t('dragging moves it', Math.abs(moved.x - (bar.x - 16 + 300 + 16)) < 40 || moved.x > bar.x + 200, JSON.stringify(moved));
  t('open state and position survive a reload', await ev(() => qnIsOpen()) && Math.abs(back.x - moved.x) < 3 && Math.abs(back.y - moved.y) < 3, JSON.stringify([moved, back]));
  await page.dblclick('#qnotesBar .qnotes-title'); await page.waitForTimeout(50);
  t('double-clicking the title bar sends it home', await ev(() => { const r = document.getElementById('qnotes').getBoundingClientRect(); return r.left < 30 && innerHeight - r.bottom < 40; }));
  // v1.121: never partly off screen. Drag the box mostly off the left edge,
  // collapse it, and the pill must still be wholly on screen.
  const inView = () => ev(() => { const r = document.getElementById('qnotes').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 0; });
  const bar2 = await page.locator('#qnotesBar .qnotes-title').boundingBox();
  await page.mouse.move(bar2.x + 10, bar2.y + 6); await page.mouse.down();
  await page.mouse.move(bar2.x - 600, bar2.y - 200, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(50);
  t('a box dragged off the edge snaps back fully on screen', await inView());
  await page.click('#qnotesPanel [data-action="qnToggle"]'); await page.waitForTimeout(80);
  t('collapsed after a drag: the pill is wholly on screen', !(await ev(() => qnIsOpen())) && await inView() && await page.locator('#qnotesPill').isVisible());
  // The collapsed pill drags too; a plain click still opens the box.
  const pb = await page.locator('#qnotesPill').boundingBox();
  await page.mouse.move(pb.x + 20, pb.y + 10); await page.mouse.down();
  await page.mouse.move(pb.x + 420, pb.y + 260, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(80);
  const pb2 = await page.locator('#qnotesPill').boundingBox();
  t('the collapsed pill can be dragged (and stays collapsed)', pb2.x > pb.x + 300 && pb2.y > pb.y + 150 && !(await ev(() => qnIsOpen())), JSON.stringify([pb, pb2]));
  t('…and its new spot is remembered', await ev(() => { const p = JSON.parse(localStorage.getItem('enc_qnotes_pos')); const r = document.getElementById('qnotes').getBoundingClientRect(); return Math.abs(p.left - r.left) < 2 && Math.abs(p.top - r.top) < 2; }));
  await page.click('#qnotesPill'); await page.waitForTimeout(80);
  t('a plain click on the pill still opens the box, fully on screen', await ev(() => qnIsOpen()) && await inView());
  await page.click('#qnotesPanel [data-action="qnHome"]'); await page.waitForTimeout(50);
  t('⌂ sends it back to the corner and forgets the spot', await ev(() => { const r = document.getElementById('qnotes').getBoundingClientRect(); return r.left < 30 && innerHeight - r.bottom < 40 && !localStorage.getItem('enc_qnotes_pos') && document.getElementById('qnotes').dataset.dragged === undefined; }));
  // v1.123: a notes box moved low on the screen floats above the bulk bar, and
  // dialogs cover both (the bar used to sit at layer 9999, over everything).
  const layers = await ev(async () => {
    loadSampleEncounter(); qnSetOpen(true);
    toggleSelect(cbs[0].id); toggleSelect(cbs[1].id);
    await new Promise(r => setTimeout(r, 200));
    const q = document.getElementById('qnotes'), bar = document.getElementById('bulkBar').getBoundingClientRect();
    _applyPopPos(q, { left: 300, top: innerHeight - q.getBoundingClientRect().height - 8 });   // its bottom over the bar, wholly on screen
    const i = document.getElementById('qnotesIn').getBoundingClientRect();
    const onTop = !!document.elementFromPoint(i.left + i.width / 2, i.top + i.height / 2).closest('#qnotes');
    mtzAlert('Layer check', 'x');
    const b2 = document.getElementById('bulkBar').getBoundingClientRect();
    const dimmed = !!document.elementFromPoint(b2.left + 20, b2.bottom - 10).closest('#mtzModalBg');
    mtzModalClose(true);
    clearSelection(); resetPopPos(q, 'enc_qnotes_pos'); qnSetOpen(false);
    return { onTop, dimmed, barOn: bar.height > 0 };
  });
  t('the notes box floats above the bulk-actions bar', layers.barOn && layers.onTop, JSON.stringify(layers));
  t('a dialog covers the bulk-actions bar too', layers.dimmed, JSON.stringify(layers));

  // ── 6. Phone: full width, above the bulk-actions bar
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pp = await ph.newPage(); pp.on('pageerror', e => errs.push('phone: ' + e.message));
  await pp.goto(url, { waitUntil: 'domcontentloaded' }); await pp.waitForTimeout(450);
  const phone = await pp.evaluate(async () => {
    try { dismissWelcome(); } catch (e) {}
    loadSampleEncounter(); qnSetOpen(true);
    await new Promise(r => setTimeout(r, 100));
    const before = document.getElementById('qnotes').getBoundingClientRect();
    toggleSelect(cbs[0].id); toggleSelect(cbs[1].id);   // the bar appears from two selected
    await new Promise(r => setTimeout(r, 250));
    const q = document.getElementById('qnotes').getBoundingClientRect(), bar = document.getElementById('bulkBar').getBoundingClientRect();
    return { width: before.width, vw: innerWidth, qBottom: q.bottom, barTop: bar.top, barOn: document.getElementById('bulkBar').classList.contains('on') };
  });
  t('phone: the notes span the width', Math.abs(phone.width - (phone.vw - 16)) < 2, JSON.stringify(phone));
  t('phone: the notes sit above the bulk-actions bar', phone.barOn && phone.qBottom <= phone.barTop + 1, JSON.stringify(phone));
  await ph.close();

  let pass = 0, fail = 0;
  res.forEach(([name, ok, extra]) => { if (ok) pass++; else { fail++; console.log('  ✗', name, extra); } });
  if (errs.length) { fail++; console.log('  ✗ page errors:', errs.slice(0, 2).join(' | ')); } else pass++;
  await browser.close();
  console.log(`Log and notes: ${pass} passed, ${fail} failed (target: ${path.basename(target)})`);
  if (!fail) console.log('✓ session log and quick notes clean');
  process.exit(fail ? 1 : 0);
})();
