// Initiative regression test (added v1.120).
// Roll Initiative opens one dialog with three ways to start a fight: roll
// everyone (the old roll, still the default), roll monsters and type in the
// players, or type in everyone. The entry list must hold still while the table
// calls out rolls, handle blanks deliberately, and land as one undo step. Also
// pins two fixes that shipped with it: player characters never share a roll,
// and identical monsters added with a typed initiative all get exactly that
// number (they used to be spread ±1). v1.124: an open stat block follows the turn.
// Usage: node tests/run-initiative.js <file.html>
const { chromium } = require('playwright');
const path = require('path');
const target = process.argv[2] || 'tracker.html';

(async () => {
  const browser = require('./_consent')(await chromium.launch());   // answered the online notice (v1.124)
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(target), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(450);
  await page.evaluate(() => { try { dismissWelcome(); } catch (e) {} });

  const res = [];
  const t = (name, ok, extra) => res.push([name, !!ok, extra || '']);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const open = () => ev(() => document.getElementById('initModal').classList.contains('on'));

  // A fight with two players, an absent player, three identical goblins, an
  // ogre, an allied guard and a lair card pinned to 20.
  const build = () => ev(() => {
    const mk = (id, name, type, init, extra) => Object.assign({ id, name, type, initiative: init, ac: 12, maxHP: 10, currentHP: 10,
      tempHP: 0, conditions: [], deathSaves: { success: 0, failure: 0 }, statSlug: null }, extra || {});
    cbs = [mk(1, 'Lyra', 'player', 0), mk(2, 'Brakka', 'player', 0), mk(3, 'Cora', 'player', 5, { absent: true }),
           mk(4, 'Goblin 1', 'monster', 0), mk(5, 'Goblin 2', 'monster', 0), mk(6, 'Goblin 3', 'monster', 0),
           mk(7, 'Ogre', 'monster', 0), mk(8, 'Guard', 'npc', 0), mk(9, 'Lair', 'other', 20)];
    cbs.forEach(c => ensureCbDefaults(c));
    uid = 9; round = 1; active = -1; actionHistory = []; updateUndoBtn(); combatLog = [];
    setInitRollMode('group');
    try { localStorage.removeItem('enc_init_choice'); } catch (e) {}
    render();
  });
  const inits = () => ev(() => Object.fromEntries(cbs.map(c => [c.name, c.initiative])));

  // ── 1. No combatants: a nudge, no dialog
  await ev(() => { cbs = []; render(); rollAll(); });
  t('no combatants: no dialog', !(await open()));

  // ── 2. Fresh fight: dialog, no warning, "Roll everyone" focused
  await build();
  await page.click('[data-action="rollAll"]'); await page.waitForTimeout(80);
  t('Roll Initiative opens the dialog', await open());
  t('fresh fight: no reset warning', await ev(() => document.getElementById('initWarn').hidden));
  t('"Roll everyone" is focused by default', await ev(() => document.activeElement.dataset.choice === 'all'));
  await page.keyboard.press('ArrowDown');
  t('arrow keys move between choices', await ev(() => document.activeElement.dataset.choice === 'monsters'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(50);
  t('Escape closes the dialog and changes nothing', !(await open()) && JSON.stringify(await inits()) === JSON.stringify({ Lyra: 0, Brakka: 0, Cora: 5, 'Goblin 1': 0, 'Goblin 2': 0, 'Goblin 3': 0, Ogre: 0, Guard: 0, Lair: 20 }));

  // ── 3. Roll everyone = the old roll, now one undo step
  await ev(() => rollAll()); await page.waitForTimeout(50);
  await page.keyboard.press('Enter'); await page.waitForTimeout(80);
  let I = await inits();
  t('Roll everyone: every combatant rolled 1+, lair kept at 20',
    ['Lyra', 'Brakka', 'Goblin 1', 'Ogre', 'Guard'].every(n => I[n] >= 1) && I.Lair === 20, JSON.stringify(I));
  t('Roll everyone: identical goblins share one roll', I['Goblin 1'] === I['Goblin 2'] && I['Goblin 2'] === I['Goblin 3']);
  t('Roll everyone: round 1, no active turn', await ev(() => round === 1 && active === -1));
  t('Roll everyone: one undo step', await ev(() => actionHistory.length === 1));
  await ev(() => undo());
  t('Undo puts the old initiatives back', (await inits()).Lyra === 0);

  // ── 4. In progress: the dialog carries the reset warning
  await ev(() => { cbs.forEach((c, i) => { if (c.type !== 'other') c.initiative = 20 - i; }); sortInit(true); nextTurn(); rollAll(); });
  await page.waitForTimeout(50);
  t('in progress: the dialog warns about the reset', await ev(() => !document.getElementById('initWarn').hidden));
  await ev(() => closeInitDialog());

  // ── 5. Roll monsters, I'll enter players (grouped)
  await build();
  await ev(() => { rollAll(); initChoose('monsters'); }); await page.waitForTimeout(80);
  const rows = await ev(() => [...document.querySelectorAll('#initRows .init-row')].map(r => ({
    name: r.querySelector('.init-name').childNodes[0].textContent, tag: (r.querySelector('.init-tag') || {}).textContent || '',
    val: r.querySelector('input').value })));
  t('rows: players first (absent player left out), then one row per monster group',
    rows.map(r => r.name + r.tag).join(',') === 'Lyra,Brakka,Goblin×3,Ogre,Guard', JSON.stringify(rows));
  t('players blank, monsters pre-rolled', rows.slice(0, 2).every(r => r.val === '') && rows.slice(2).every(r => /^-?\d+$/.test(r.val)));
  t('count shows what is entered', await ev(() => document.getElementById('initCount').textContent === '3 of 5 entered'));
  t('first blank box is focused', await ev(() => document.activeElement && document.activeElement.id === 'initIn0'));
  const orderBefore = await ev(() => cbs.map(c => c.id).join());
  await page.keyboard.type('17'); await page.keyboard.press('Enter');
  t('Enter moves to the next box', await ev(() => document.activeElement.id === 'initIn1'));
  await page.fill('#initIn3', '99');
  t('nothing re-sorts while typing', (await ev(() => cbs.map(c => c.id).join())) === orderBefore && (await inits()).Lyra === 0);
  // Brakka left blank → asked; leave at the bottom
  const histBefore = await ev(() => actionHistory.length);
  await page.click('#initApplyBtn'); await page.waitForTimeout(80);
  const ask = await ev(() => document.getElementById('mtzModalBg').classList.contains('on') ? document.getElementById('mtzModalMsg').textContent : '');
  t('blank roll: asked, naming who is blank', /No roll yet for Brakka\./.test(ask), ask);
  await ev(() => mtzModalThird()); await page.waitForTimeout(80);
  I = await inits();
  t('leave at the bottom: Brakka 0, Lyra 17, the edited Ogre 99', I.Brakka === 0 && I.Lyra === 17 && I.Ogre === 99, JSON.stringify(I));
  t('goblin group: all three share the row value', I['Goblin 1'] === I['Goblin 2'] && I['Goblin 2'] === I['Goblin 3'] && I['Goblin 1'] === +rows[2].val);
  t('absent player and lair untouched', I.Cora === 5 && I.Lair === 20);
  // The goblins' roll is random and can beat the lair's 20, so only the ends of
  // the order are fixed; the rest must simply be in initiative order.
  t('sorted once at the end, round 1, no active turn', await ev(() => cbs[0].name === 'Ogre' && cbs.at(-1).name === 'Brakka' &&
    cbs.every((c, i) => !i || cbs[i - 1].initiative >= c.initiative) && round === 1 && active === -1));
  t('one undo step and one log line', (await ev(() => actionHistory.length)) === histBefore + 1 &&
    await ev(() => /^🎲 Initiative set — Lyra 17 · Brakka 0 · Goblin ×3 \d+ · Ogre 99 · Guard \d+ — round reset to 1$/.test(combatLog.at(-1).text)));
  t('dialog closed afterwards', !(await open()));

  // ── 6. Blank + "Roll for them"
  await build();
  await ev(() => { rollAll(); initChoose('monsters'); }); await page.waitForTimeout(50);
  await page.fill('#initIn0', '12');
  await page.click('#initApplyBtn'); await page.waitForTimeout(50);
  await ev(() => mtzModalClose(true)); await page.waitForTimeout(50);
  I = await inits();
  t('roll for them: the blank player gets a d20', I.Lyra === 12 && I.Brakka >= 1 && I.Brakka <= 20, JSON.stringify(I));

  // ── 7. Enter everyone myself, individual mode
  await build();
  await ev(() => { setInitRollMode('individual'); rollAll(); initChoose('manual'); }); await page.waitForTimeout(80);
  const n = await ev(() => document.querySelectorAll('#initRows .init-row').length);
  t('individual mode: one row per creature, all blank', n === 7 && await ev(() => [...document.querySelectorAll('#initRows input')].every(i => i.value === '')));
  const vals = [15, 3, 11, 10, 9, 18, 7];
  for (let i = 0; i < vals.length; i++) await page.fill('#initIn' + i, String(vals[i]));
  await page.click('#initApplyBtn'); await page.waitForTimeout(80);
  t('all entered: no blank prompt, order follows the typed rolls',
    !(await ev(() => document.getElementById('mtzModalBg').classList.contains('on'))) &&
    (await ev(() => cbs.map(c => c.name).join())) === 'Lair,Ogre,Lyra,Goblin 1,Goblin 2,Goblin 3,Guard,Cora,Brakka');
  await ev(() => { rollAll(); });
  t('the last choice is remembered', await ev(() => document.activeElement.dataset.choice === 'manual'));
  await ev(() => { closeInitDialog(); setInitRollMode('group'); });

  // ── 8. Player characters never share a roll in Grouped mode
  const shared = await ev(() => {
    const a = { id: 1, name: 'Hero 1', type: 'player', initiative: 0 }, b = { id: 2, name: 'Hero 2', type: 'player', initiative: 0 };
    let differ = 0;
    for (let i = 0; i < 40; i++) { rollInitFor([a, b], 'group'); if (a.initiative !== b.initiative) differ++; }
    return differ;
  });
  t('grouped mode: "Hero 1" and "Hero 2" roll separately', shared > 0, 'differed ' + shared + '/40');

  // ── 9. Add form: a typed initiative is used exactly for every copy
  const added = await ev(() => {
    cbs = []; uid = 0; render();
    document.getElementById('fName').value = 'Skeleton'; document.getElementById('fInit').value = '14';
    document.getElementById('fCount').value = '4'; addCb();
    return cbs.map(c => c.initiative);
  });
  t('Add form ×4 at initiative 14: all exactly 14', added.length === 4 && added.every(v => v === 14), JSON.stringify(added));

  // ── v1.124: an open stat block follows the turn (unless pinned) ──────
  const sb = await ev(() => {
    const out = {};
    const realFind = findMonster, realBuild = buildInlineSB;
    // Two stat blocks to switch between (no network here, so a stand-in DB).
    dbReady = true;
    findMonster = (slug) => ({ slug, name: slug });
    buildInlineSB = (m) => '<div class="sb-test">' + m.slug + '</div>';
    try {
      const mk = (id, name, type, init, slug) => Object.assign({ id, name, type, initiative: init, ac: 12, maxHP: 10, currentHP: 10,
        tempHP: 0, conditions: [], deathSaves: { success: 0, failure: 0 }, statSlug: slug || null });
      cbs = [mk(1, 'Hag', 'monster', 20, 'green-hag'), mk(2, 'Lyra', 'player', 15), mk(3, 'Knight', 'npc', 12, 'knight'), mk(4, 'Rat', 'monster', 5)];
      cbs.forEach(c => ensureCbDefaults(c)); round = 1; active = -1;
      if (!sbFollow) toggleSbFollow();
      nextTurn();                                       // the hag
      out.noneOpenStaysClosed = !cbs.some(c => c.showSB);
      toggleSB(1);                                      // open the hag's
      nextTurn();                                       // Lyra: a player
      out.playerKeeps = cbs.find(c => c.showSB) && cbs.find(c => c.showSB).name === 'Hag';
      nextTurn();                                       // the knight (NPC with a stat block)
      out.npcSwitches = cbs.find(c => c.showSB) && cbs.find(c => c.showSB).name === 'Knight';
      out.panelShowsIt = /knight/.test(document.getElementById('cbSBPanelBody').textContent);
      nextTurn();                                       // the rat: no stat block
      out.noBlockKeeps = cbs.find(c => c.showSB) && cbs.find(c => c.showSB).name === 'Knight';
      document.getElementById('sbFollowBtn').click();   // 📌 pin it
      out.pinPressed = document.getElementById('sbFollowBtn').getAttribute('aria-pressed') === 'true' && !sbFollow &&
                       localStorage.getItem('enc_sb_follow') === '0' && /: Off$/.test(document.getElementById('mSbFollowItem').textContent);
      nextTurn();                                       // round 2: the hag, but pinned
      out.pinnedStays = cbs.find(c => c.showSB) && cbs.find(c => c.showSB).name === 'Knight';
      document.querySelector('[data-action="mSbFollow"]').click();   // the More menu switch
      out.menuOn = sbFollow && /: On$/.test(document.getElementById('mSbFollowItem').textContent);
      nextTurn(); nextTurn(); nextTurn(); nextTurn();   // Lyra, Knight, Rat, then the hag again
      out.followsAgain = cbs.find(c => c.showSB) && cbs.find(c => c.showSB).name === 'Hag';
    } finally { findMonster = realFind; buildInlineSB = realBuild; dbReady = false; if (!sbFollow) toggleSbFollow(); }
    return out;
  });
  t('stat block: none open, none opened by a turn', sb.noneOpenStaysClosed);
  t('stat block: a player\'s turn leaves it as it is', sb.playerKeeps);
  t('stat block: an NPC with a stat block takes over the viewer', sb.npcSwitches && sb.panelShowsIt, JSON.stringify(sb));
  t('stat block: a creature without one leaves it as it is', sb.noBlockKeeps);
  t('stat block: 📌 pins it (remembered; menu says Off)', sb.pinPressed);
  t('stat block: pinned, it stays on its creature', sb.pinnedStays);
  t('stat block: the More menu switch turns following back on', sb.menuOn && sb.followsAgain, JSON.stringify(sb));

  // ── v1.150: +1 joins on the original's initiative, straight after it (a black pudding splits)
  const r1 = await page.evaluate(async () => {
    const mk = (id, name, type, init) => Object.assign({ id, name, type, initiative: init, ac: 10, maxHP: 85, currentHP: 85, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false });
    cbs = [mk(1, 'Paladin', 'player', 18), mk(2, 'Black Pudding', 'monster', 14), mk(3, 'Orc', 'monster', 14), mk(4, 'Wizard', 'player', 9)];
    uid = 10; cbs.forEach(c => ensureCbDefaults(c)); sortInit(); active = cbs.findIndex(c => c.name === 'Paladin'); render();
    const logBefore = combatLog.length;
    reinforceCb(2);
    const order = cbs.map(c => c.name + ':' + c.initiative);
    const out = { order, active: cbs[active] && cbs[active].name, log: combatLog.slice(logBefore).map(e => e.text || e.msg || JSON.stringify(e)).join(' | ') };
    // a second split of the copy lands after that copy
    reinforceCb(cbs.find(c => c.name === 'Black Pudding 2').id);
    out.order2 = cbs.map(c => c.name + ':' + c.initiative);
    cbs = []; active = -1; render();
    return out;
  });
  t('+1: the copy joins on the same initiative, straight after the original; the turn stays put',
    JSON.stringify(r1.order) === '["Paladin:18","Black Pudding 1:14","Black Pudding 2:14","Orc:14","Wizard:9"]' && r1.active === 'Paladin', JSON.stringify(r1));
  t('+1: it says so in the log', /Black Pudding 2 joined the encounter on initiative 14, after Black Pudding 1/.test(r1.log), r1.log);
  t('+1: a copy of the copy lands after that copy', JSON.stringify(r1.order2) === '["Paladin:18","Black Pudding 1:14","Black Pudding 2:14","Black Pudding 3:14","Orc:14","Wizard:9"]', JSON.stringify(r1.order2));

  // ── v1.151: a NEW pill on anyone added mid-fight
  const np = await page.evaluate(async (bad) => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const mk = (id, name, type, init) => Object.assign({ id, name, type, initiative: init, ac: 10, maxHP: 85, currentHP: 85, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false });
    const pills = () => [...document.querySelectorAll('#listArea .cb .new-pill')].map(b => b.closest('.cb').querySelector('.cb-name').textContent);
    cbs = [mk(1, 'Paladin', 'player', 18), mk(2, 'Black Pudding', 'monster', 14), mk(3, 'Wizard', 'player', 9)];
    uid = 10; round = 1; active = -1; cbs.forEach(c => ensureCbDefaults(c)); sortInit(); render();
    const out = {};
    reinforceCb(2); await w(30);                    // before the fight: no pill
    out.before = pills();
    cbs = cbs.filter(c => c.name !== 'Black Pudding 2'); cbs[1].name = 'Black Pudding'; sortInit();
    nextTurn(); await w(30);                         // the Paladin's turn: the fight is under way
    reinforceCb(cbs.find(c => c.name === 'Black Pudding').id); await w(30);
    out.after = pills();
    out.pillText = (document.querySelector('#listArea .new-pill') || {}).textContent;
    // a collapsed group opens for its new member, and its header says NEW
    const key = 'Black Pudding||14'; collapsedGroups.add(key); render();
    reinforceCb(cbs.find(c => c.name === 'Black Pudding 1').id); await w(30);
    out.groupOpen = !collapsedGroups.has(key);
    out.groupHdrNew = [...document.querySelectorAll('.group-hdr .new-pill')].length;
    out.three = pills();
    // the pill goes when that creature's turn ends
    // order now: Paladin, Black Pudding 1, Black Pudding 3 (split from 1, so straight after it), Black Pudding 2, Wizard
    nextTurn(); await w(20);                         // Black Pudding 1's turn
    nextTurn(); await w(20);                         // Black Pudding 3's turn
    out.during2 = pills();
    nextTurn(); await w(20);                         // 3's turn ends; Black Pudding 2's begins
    out.after2 = pills();
    // clicking it clears it
    document.querySelector('#listArea .new-pill').click(); await w(20);
    out.clicked = pills();
    // Monster DB adds, Add Combatant and groups mark too; Restart clears all
    document.getElementById('fName').value = 'Late Ogre'; document.getElementById('fInit').value = '7'; document.getElementById('fHP').value = '59'; addCb(); await w(20);
    out.addCb = pills();
    const m = { slug: 'x-np-goblin', name: 'Np Goblin', size: 'Small', type: 'humanoid', armor_class: 15, hit_points: 7, challenge_rating: '1/4' };
    monsterDB.push(m); quickAddMonster(m.slug); await w(20);
    out.quick = pills();
    // a defeated new arrival loses its pill when the turn moves on
    const og = cbs.find(c => c.name === 'Late Ogre'); og.dead = true; og.currentHP = 0; nextTurn(); await w(20);
    out.deadGone = !cbs.find(c => c.name === 'Late Ogre').isNew;
    restartEncounterConfirmed(); await w(20);
    out.restart = pills().length;
    // saved with the encounter, and a hostile value can't put markup on the card
    const c0 = cbs[0]; c0.isNew = bad; render();
    out.hostile = document.querySelectorAll('#listArea [data-xss]').length === 0 && (document.querySelector('#listArea .new-pill') || {}).textContent === 'NEW';
    monsterDB.splice(monsterDB.indexOf(m), 1); cbs = []; active = -1; render();
    return out;
  }, '<img src=x data-xss onerror="window.__npx=1">');
  t('NEW: nothing is marked before the fight starts', np.before.length === 0, JSON.stringify(np));
  t('NEW: a +1 mid-fight gets the pill', JSON.stringify(np.after) === '["Black Pudding 2"]' && np.pillText === 'NEW', JSON.stringify(np));
  t('NEW: a collapsed group opens for its new member, and its header says NEW', np.groupOpen && np.groupHdrNew === 1 && np.three.length === 2, JSON.stringify(np));
  t('NEW: the pill goes when that creature\'s turn ends, not before', np.during2.includes('Black Pudding 3') && np.during2.includes('Black Pudding 2') && JSON.stringify(np.after2) === '["Black Pudding 2"]', JSON.stringify(np));
  t('NEW: clicking the pill clears it', np.clicked.length === 0, JSON.stringify(np.clicked));
  t('NEW: Add Combatant and the Monster DB mark new arrivals too', np.addCb.includes('Late Ogre') && np.quick.includes('Np Goblin'), JSON.stringify([np.addCb, np.quick]));
  t('NEW: a new arrival that\'s defeated loses its pill; Restart clears them all', np.deadGone && np.restart === 0, JSON.stringify([np.deadGone, np.restart]));
  t('NEW: a stored value can only ever show the word NEW', np.hostile);

  // ── v1.152: the shortcuts answer plain presses only
  const ksetup = () => page.evaluate(() => {
    document.querySelectorAll('.modal-bg.on').forEach(m => m.classList.remove('on')); try { closeSBPanel(); } catch (e) {}
    const mk = (id, name, type, init) => Object.assign({ id, name, type, initiative: init, ac: 10, maxHP: 50, currentHP: 50, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false });
    cbs = [mk(1, 'Ka', 'player', 18), mk(2, 'Kb', 'monster', 14), mk(3, 'Kc', 'player', 9)]; uid = 10; cbs.forEach(c => ensureCbDefaults(c)); sortInit(); active = 0;
    hideDead = false; render(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });
  const kst = () => page.evaluate(() => ({ active: cbs[active] && cbs[active].name, hide: hideDead, hp: cbs.find(c => c.name === 'Kb').currentHP, db: document.getElementById('sbpanel').classList.contains('on') }));
  const fire = (o) => page.evaluate(o => document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, o))), o);
  const k = {};
  await ksetup(); await page.keyboard.press('Control+h'); await page.keyboard.press('Control+s'); await page.keyboard.press('Alt+n'); k.mods = await kst();
  await ksetup(); await page.keyboard.press('n'); await page.keyboard.press('h'); k.plain = await kst();
  await ksetup(); await fire({ key: 'n' }); await fire({ key: 'n', repeat: true }); await fire({ key: 'n', repeat: true }); k.held = await kst();
  await ksetup(); await page.evaluate(() => { const sel = document.createElement('select'); sel.id = '__ksel'; sel.innerHTML = '<option>fire</option><option>necrotic</option>'; document.body.appendChild(sel); sel.focus(); });
  k.selFocused = await page.evaluate(() => document.activeElement && document.activeElement.id);
  await page.keyboard.press('n'); k.select = await kst(); await page.evaluate(() => document.getElementById('__ksel').remove());
  await ksetup(); await page.evaluate(() => { pushHistory(); cbs.find(c => c.name === 'Kb').currentHP = 10; render(); }); await fire({ key: 'Z', ctrlKey: true }); k.caps = await kst();
  await ksetup(); await fire({ key: '/', ctrlKey: true }); k.ctrlSlash = await kst();
  await ksetup(); await fire({ key: '/', ctrlKey: true, altKey: true }); await page.waitForTimeout(80); k.altGrSlash = await kst();
  await page.evaluate(() => { try { closeSBPanel(); } catch (e) {} cbs = []; active = -1; hideDead = false; render(); });
  t('keys: Ctrl, Cmd or Alt combinations are left to the browser', k.mods.active === 'Ka' && k.mods.hide === false, JSON.stringify(k.mods));
  t('keys: a plain N and H still work', k.plain.active === 'Kb' && k.plain.hide === true, JSON.stringify(k.plain));
  t('keys: a held N counts once', k.held.active === 'Kb', JSON.stringify(k.held));
  t('keys: N does nothing while a dropdown has focus', k.selFocused === '__ksel' && k.select.active === 'Ka', JSON.stringify([k.selFocused, k.select]));
  t('keys: Ctrl+Z undoes with Caps Lock on', k.caps.hp === 50, JSON.stringify(k.caps));
  t('keys: Ctrl+/ is left alone; AltGr+/ (European keyboards) still opens the Monster DB', !k.ctrlSlash.db && k.altGrSlash.db, JSON.stringify([k.ctrlSlash, k.altGrSlash]));

  let pass = 0, fail = 0;
  res.forEach(([name, ok, extra]) => { if (ok) pass++; else { fail++; console.log('  ✗', name, extra); } });
  if (errs.length) { fail++; console.log('  ✗ page errors:', errs.slice(0, 2).join(' | ')); } else pass++;
  await browser.close();
  console.log(`Initiative: ${pass} passed, ${fail} failed (target: ${path.basename(target)})`);
  if (!fail) console.log('✓ initiative dialog clean');
  process.exit(fail ? 1 : 0);
})();
