// Table display runner (v1.121). Two real browser windows: the tracker and the
// player-facing display it opens, talking over BroadcastChannel (and, in one
// pass, over the direct window link alone).
//
// The guarantees it checks, from the plan:
//  * The display window never runs the tracker: no state is loaded, nothing is
//    written to storage, and the tracker's own markup never shows.
//  * Never sent: every message the tracker posts is inspected, and it fails if
//    AC, notes, unchosen monster HP, hidden creatures or real names under an
//    alias appear — by key or by value.
//  * Live updates with no turn change, the hidden-turn rule, reveals, health
//    options, Curtain, Hold, re-sync after either window reloads, the timer
//    mirror, the initiative call-out, the banner, escaping, and auto-fit at
//    several screen sizes with 4 to 24 combatants.
//  * On the live build the entry points are hidden.
//
// Usage: node tests/run-display.js <file.html> [dev|prod]
const { chromium } = require('playwright');
const path = require('path');
const target = path.resolve(process.argv[2] || 'tracker.html');
const url = 'file://' + target;
let pass = 0, fail = 0;
const t = (name, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok || extra === undefined ? '' : '  → ' + String(extra).slice(0, 300))); };
const wait = (p, ms) => p.waitForTimeout(ms);

// One combatant, with everything the card needs.
const MK = `(o) => Object.assign({ id: ++uid, type: 'monster', initiative: 10, ac: 13, maxHP: 10, currentHP: 10, tempHP: 0,
  conditions: [], concentrating: false, note: '', dead: false, absent: false, deathSaves: { success: 0, failure: 0 },
  deathSavesEnabled: false, statSlug: null, showSB: false }, o)`;

async function setup(dm, list) {
  await dm.evaluate(({ MK, list }) => {
    const mk = eval(MK);
    cbs = list.map(o => mk(o));
    cbs.forEach(c => ensureCbDefaults(c));
    round = 1; active = -1; sortInit(true); render(); save();
  }, { MK, list });
}

const SCENE = [
  { name: 'Lyra', type: 'player', initiative: 18, maxHP: 24, currentHP: 24, ac: 17, deathSavesEnabled: true, note: 'SECRET-NOTE-LYRA' },
  { name: 'Brakka', type: 'player', initiative: 12, maxHP: 31, currentHP: 31, ac: 16, deathSavesEnabled: true },
  { name: 'Goblin 1', initiative: 14, maxHP: 7, currentHP: 7, ac: 15, note: 'SECRET-GOBLIN-TACTICS' },
  { name: 'Goblin 2', initiative: 14, maxHP: 7, currentHP: 7, ac: 15 },
  { name: 'Goblin 3', initiative: 14, maxHP: 7, currentHP: 7, ac: 15 },
  { name: 'Ogre Ambusher', initiative: 9, maxHP: 59, currentHP: 59, ac: 11, td: { off: true } },
  { name: 'Green Hag', initiative: 16, maxHP: 82, currentHP: 82, ac: 17, td: { alias: 'Old woman', imgHidden: true, ph: 'hooded' } },
  { name: 'Harn Jarl — Lair', type: 'other', initiative: 20, statSlug: 'lair-harn-jarl', maxHP: 1, currentHP: 1 }
];

// Everything the display must never be sent, as keys and as text.
const FORBIDDEN_KEYS = ['ac', 'note', 'statSlug', 'maxHP', 'currentHP', 'tempHP', 'conditions', 'td', 'avatar', 'deathSaves',
                        'initiative', 'legendaryMax', 'spellSlots', 'rechargeState', 'readyAction', 'type'];
const FORBIDDEN_TEXT = ['SECRET', 'Ogre', 'Green Hag', 'Harn Jarl'];
function scan(msgs, texts) {
  const bad = [];
  texts = texts || FORBIDDEN_TEXT;
  const walk = (v, where) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, where + '[' + i + ']'));
    else if (v && typeof v === 'object') Object.keys(v).forEach(k => { if (FORBIDDEN_KEYS.includes(k)) bad.push(where + '.' + k); walk(v[k], where + '.' + k); });
    else if (typeof v === 'string' && !/^data:image\//.test(v)) texts.forEach(f => { if (v.includes(f)) bad.push(where + ' = ' + v); });
  };
  msgs.forEach((m, i) => walk(m, '#' + i));
  return bad;
}

async function openPair(ctx) {
  const dm = await ctx.newPage();
  await dm.goto(url); await wait(dm, 500);
  // Record every message the tracker sends towards a display.
  await dm.evaluate(() => {
    window.__sent = [];
    const orig = _tdPost;
    _tdPost = function (m) { window.__sent.push(JSON.parse(JSON.stringify(m))); return orig(m); };
  });
  return dm;
}
async function openDisplay(ctx, dm) {
  const [disp] = await Promise.all([ctx.waitForEvent('page'), dm.evaluate(() => tdOpenWindow())]);
  await disp.waitForLoadState(); await wait(dm, 450);
  return disp;
}
const txt = (disp) => disp.evaluate(() => { const r = document.getElementById('tdRoot'); return r ? r.innerText.replace(/\s+/g, ' ') : 'NO ROOT'; });
const rowText = (disp, name) => disp.evaluate((n) => {
  const r = [...document.querySelectorAll('#tddList .tdd-row')].find(x => x.querySelector('.tdd-name').textContent === n);
  return r ? r.innerText.replace(/\s+/g, ' ') : null;
}, name);
const nowName = (disp) => disp.evaluate(() => document.getElementById('tddNow').textContent);

(async () => {
  const build = process.argv[3] || 'dev';
  const browser = require('./_consent')(await chromium.launch());   // answered the online notice (v1.124)

  // ── Live build: the entry points stay hidden ─────────────────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const errs = []; ctx.on('weberror', e => errs.push(e.error().message));
    const dm = await ctx.newPage();
    await dm.goto(url); await wait(dm, 400);
    const st = await dm.evaluate(() => ({ ns: STORAGE_NS, on: TD_ENABLED, cls: document.documentElement.classList.contains('td-on') }));
    if (!st.ns) {
      console.log('Live build: entry points');
      await dm.click('#moreMenuBtn'); await wait(dm, 150);
      t('More ▸ Table Display is not shown', !(await dm.locator('[data-action="mTableDisplay"]').isVisible()));
      t('feature flag off on the live build', st.on === false && st.cls === false);
      t('no toolbar dock and no quick-notes 📺', !(await dm.locator('#tdDock').isVisible()) && !(await dm.locator('#qnotesTable').isVisible()));
      t('no channel is opened', await dm.evaluate(() => _tdChan === null && _tdSid === ''));
      await setup(dm, SCENE);
      t('cards carry no 📺 chip', await dm.evaluate(() => !document.querySelector('.td-chip')));
      t('no page errors', errs.length === 0, errs.join(' | '));
      await ctx.close(); await browser.close();
      console.log(`Display: ${pass} passed, ${fail} failed (${path.basename(target)} as ${build})`);
      if (fail) process.exit(1);
      console.log('✓ table display hidden on the live build');
      return;
    }
    await ctx.close();
  }

  // ── The display window on its own: no tracker runs there ──────────────
  console.log('Display window alone');
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const errs = []; ctx.on('weberror', e => errs.push(e.error().message));
    const seed = await ctx.newPage();
    await seed.goto(url); await wait(seed, 300);
    await seed.evaluate(({ MK }) => { const mk = eval(MK); cbs = [mk({ name: 'Stored Goblin' })]; save(); }, { MK });
    await wait(seed, 300);
    const disp = await ctx.newPage();                    // the tracker page stays open meanwhile
    await disp.goto(url + '#table-display');
    // Read storage raw (named access skips the tracker's key prefixing), and
    // wait for the saved encounter to reach this window: the browser shares a
    // just-written entry with a new window a moment later (v1.124).
    const snap = () => disp.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage[k]])));
    let before = await snap();
    for (let i = 0; i < 30 && !/Stored Goblin/.test(before); i++) { await wait(disp, 100); before = await snap(); }
    await seed.close();
    before = await snap();
    await wait(disp, 1800);
    t('waiting screen when no tracker answers', /Waiting for the tracker/.test(await txt(disp)));
    t('the tracker script stopped: its state was never created', await disp.evaluate(() => { try { return typeof cbs === 'undefined' ? 'undef' : 'ran'; } catch (e) { return 'stopped'; } }) === 'stopped');
    t('the tracker\'s own screen is hidden', await disp.evaluate(() => getComputedStyle(document.getElementById('appHeader')).display === 'none' && !!document.getElementById('tdRoot')));
    t('nothing written to storage', /Stored Goblin/.test(before) && (await snap()) === before);
    t('the stop is silent: no page errors', errs.length === 0, errs.join(' | '));
    t('window title names the display', (await disp.title()).startsWith('Table Display'));
    await ctx.close();
  }

  // ── Live sync ─────────────────────────────────────────────────────────
  console.log('Live sync');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
  const errs = []; ctx.on('weberror', e => errs.push(e.error().message));
  const dm = await openPair(ctx);
  await setup(dm, SCENE);
  const disp = await openDisplay(ctx, dm);
  let d = await txt(disp);
  t('display shows the party, the goblins and the lair', /Lyra/.test(d) && /Brakka/.test(d) && /Goblin/.test(d) && /Lair actions/.test(d), d);
  t('alias shown instead of the real name', /Old woman/.test(d) && !/Green Hag/.test(d), d);
  t('hidden creature left off', !/Ogre/.test(d), d);
  t('grouped goblins share a row with a survivor count', /3 of 3 standing/.test(d), d);
  t('placeholder picture for the aliased monster', await disp.evaluate(() => {
    const r = [...document.querySelectorAll('.tdd-row')].find(x => /Old woman/.test(x.textContent)); return !!r && !!r.querySelector('.tdd-img.ph svg'); }));
  t('party HP exact by default, monster status by default', /Lyra 24 \/ 24/.test(d) && /Old woman Healthy/.test(d), d);
  t('toolbar dock shows Live', /Live/.test(await dm.locator('#tdDock').innerText()) && await dm.locator('#tdDock').isVisible());
  t('cards gain a 📺 chip; hidden and aliased ones say so', await dm.evaluate(() => {
    const chips = [...document.querySelectorAll('.td-chip')].map(x => x.textContent);
    return chips.length === cbs.length && chips.some(x => /Hidden/.test(x)) && chips.some(x => /Old woman/.test(x)); }));

  // A change with no turn change shows straight away.
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Green Hag'); c.currentHP = 30; render(); save(); });
  await wait(dm, 150);
  t('live update: damage shows without a turn change', /Old woman Bloodied/.test(await txt(disp)), await txt(disp));
  // The real damage path too.
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Lyra'); document.getElementById('dmg_' + c.id).value = '5'; quickDmg(c.id, false); });
  await wait(dm, 150);
  t('live update: DMG button on a card', /Lyra 19 \/ 24/.test(await txt(disp)), await txt(disp));

  // Turns: Lair 20 → Lyra 18 → Old woman 16 → Goblins 14 → Brakka 12 → Ogre 9 (hidden)
  await dm.evaluate(() => nextTurn()); await wait(dm, 150);
  t('first turn: the lair, under its generic name', (await nowName(disp)) === 'Lair actions');
  await dm.evaluate(() => nextTurn()); await wait(dm, 150);
  t('turn banner: Lyra now, Old woman up next', (await nowName(disp)) === 'Lyra' && await disp.evaluate(() => document.getElementById('tddNext').textContent) === 'Old woman');
  t('turn announcement splash with the name', await disp.evaluate(() => !document.getElementById('tddSplash').hidden && /Lyra’s turn/.test(document.getElementById('tddSplash').textContent)));
  t('current row marked', await disp.evaluate(() => /Lyra/.test(document.querySelector('.tdd-row.cur').textContent)));
  for (let i = 0; i < 6; i++) { await dm.evaluate(() => nextTurn()); await wait(dm, 60); }
  const activeName = await dm.evaluate(() => cbs[active].name);
  await wait(dm, 120);
  t('hidden creature\'s turn: the display stays on the last one shown', activeName === 'Ogre Ambusher' && (await nowName(disp)) === 'Brakka', activeName + ' / ' + await nowName(disp));
  t('…and the hidden creature is still nowhere on the display', !/Ogre/.test(await txt(disp)));
  await dm.evaluate(() => nextTurn()); await wait(dm, 150);
  t('round 2 begins on the display', /Round 2/i.test(await txt(disp)) && (await nowName(disp)) === 'Lair actions');

  // Reveals: name and picture separately.
  await dm.evaluate(() => tdRevealName(cbs.find(x => x.name === 'Green Hag').id, true)); await wait(dm, 150);
  d = await txt(disp);
  t('reveal name: the real name shows, picture still hidden', /Green Hag/.test(d) && await disp.evaluate(() => {
    const r = [...document.querySelectorAll('.tdd-row')].find(x => /Green Hag/.test(x.textContent)); return !!r && !!r.querySelector('.tdd-img.ph'); }), d);
  t('reveal is logged', await dm.evaluate(() => combatLog.some(e => /Revealed to the table: Green Hag/.test(e.text))));
  // Undo takes back the damage but not the reveal.
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Brakka'); pushHistory(); c.currentHP = 20; render(); save(); undo(); });
  await wait(dm, 150);
  t('undo keeps display choices (the reveal stays)', /Green Hag/.test(await txt(disp)) && await dm.evaluate(() => cbs.find(x => x.name === 'Green Hag').td.nameShown === true));

  // The panel's name choice, with real clicks: both names side by side, and a
  // click straight after editing the name is not lost (it used to be).
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Green Hag'); tdRevealName(c.id, false); tdOpenPanel(c.id); });
  await wait(dm, 150);
  const hagId = await dm.evaluate(() => cbs.find(x => x.name === 'Green Hag').id);
  const pick = (v) => dm.locator(`.td-cr[data-id="${hagId}"] [data-action="tdNameSet"][data-val="${v}"]`);
  t('panel shows both names; the alias is the one players see', (await pick('alias').textContent()) === 'Old woman' && (await pick('real').textContent()) === 'Green Hag' &&
    (await pick('alias').getAttribute('aria-pressed')) === 'true');
  const aliasIn = dm.locator(`.td-cr[data-id="${hagId}"] input[data-on-change="tdAlias"]`);
  await aliasIn.click(); await aliasIn.fill('Crone');
  await pick('real').click(); await wait(dm, 200);
  t('edit the name, then click the real name at once: both land', /Green Hag/.test(await txt(disp)) && await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Green Hag'); return c.td.alias === 'Crone' && c.td.nameShown === true; }) &&
    (await pick('real').getAttribute('aria-pressed')) === 'true', await txt(disp));
  await pick('alias').click(); await wait(dm, 150);
  t('clicking the alias hides the name again', /Crone/.test(await txt(disp)) && !/Green Hag/.test(await txt(disp)));
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Green Hag'); tdSetAlias(c.id, 'Old woman'); tdRevealName(c.id, true); tdClosePanel(); });
  await wait(dm, 150);
  t('rewording an alias keeps a reveal', await dm.evaluate(() => cbs.find(x => x.name === 'Green Hag').td.nameShown === true));

  // Show a hidden creature; hidden-creature numbering.
  await dm.evaluate(() => { const g = cbs.find(x => x.name === 'Goblin 2'); tdEdit(g.id, { off: true }); initRollMode = 'individual'; render(); });
  await wait(dm, 150);
  d = await txt(disp);
  t('numbered set with one hidden: the rest renumbered 1, 2 (no gap)', /Goblin 1/.test(d) && /Goblin 2/.test(d) && !/Goblin 3/.test(d), d);
  await dm.evaluate(() => { initRollMode = 'group'; render(); });
  // Identical monsters: one row with a count, or a row each.
  await dm.evaluate(() => { tdEdit(cbs.find(x => x.name === 'Goblin 2').id, { off: false }); const g = cbs.find(x => x.name === 'Goblin 3'); g.currentHP = 2; render(); save(); tdSetSetting('groups', 'separate'); });
  await wait(dm, 150);
  d = await txt(disp);
  t('"A row each": every goblin by name, with its own health', /Goblin 1 Healthy/.test(d) && /Goblin 2 Healthy/.test(d) && /Goblin 3 Bloodied/.test(d) && !/standing/.test(d), d);
  t('…and the setting is remembered', await dm.evaluate(() => JSON.parse(localStorage.getItem('enc_td')).groups === 'separate'));
  await dm.evaluate(() => { tdSetSetting('groups', 'grouped'); const g = cbs.find(x => x.name === 'Goblin 3'); g.currentHP = 7; render(); save(); });
  await wait(dm, 150);
  t('back to one row with a count', /3 of 3 standing/.test(await txt(disp)), await txt(disp));
  // Conditions on grouped monsters: counted on the group row, and the acting
  // one's conditions under its name at the top.
  await dm.evaluate(() => { cbs.find(x => x.name === 'Goblin 1').conditions = [{ n: 'Poisoned' }]; cbs.find(x => x.name === 'Goblin 2').conditions = [{ n: 'Prone' }];
    cbs.find(x => x.name === 'Goblin 3').conditions = [{ n: 'Prone' }]; render(); save(); });
  await wait(dm, 150);
  const grp = await disp.evaluate(() => { const r = [...document.querySelectorAll('.tdd-row')].find(x => /standing/.test(x.textContent)); return r ? r.innerText.replace(/\s+/g, ' ') : ''; });
  t('group row tallies its members\' conditions', /Prone ×2/.test(grp) && /Poisoned/.test(grp), grp);
  const wasActive = await dm.evaluate(() => active);
  await dm.evaluate(() => { active = cbs.findIndex(x => x.name === 'Goblin 2'); render(); save(); });
  await wait(dm, 150);
  t('the acting creature\'s conditions show under its name at the top', (await nowName(disp)) === 'Goblin 2' &&
    await disp.evaluate(() => !document.getElementById('tddNowConds').hidden && /Prone/.test(document.getElementById('tddNowConds').textContent)));
  await dm.evaluate((a) => { cbs.filter(x => /^Goblin/.test(x.name)).forEach(x => { x.conditions = []; }); active = a; render(); save(); }, wasActive);
  await wait(dm, 150);
  t('…and none shown when it has none', await disp.evaluate(() => document.getElementById('tddNowConds').hidden));
  await dm.evaluate(() => tdSetSetting('hiddenAs', 'unknown')); await wait(dm, 150);
  t('"???" preset: the hidden creature appears as ??? only', /\?\?\?/.test(await txt(disp)) && !/Ogre/.test(await txt(disp)));
  await dm.evaluate(() => tdSetSetting('hiddenAs', 'off'));

  // Health options.
  const goblinRow = () => disp.evaluate(() => { const r = [...document.querySelectorAll('.tdd-row')].find(x => /Old woman|Green Hag/.test(x.textContent)); return r ? r.innerText.replace(/\s+/g, ' ') : ''; });
  await dm.evaluate(() => tdSetSetting('foes', 'damage')); await wait(dm, 150);
  t('monster health: damage taken ("52 damage")', /52 damage/.test(await goblinRow()), await goblinRow());
  await dm.evaluate(() => tdSetSetting('foes', 'exact')); await wait(dm, 150);
  t('monster health: exact ("30 / 82")', /30 \/ 82/.test(await goblinRow()), await goblinRow());
  await dm.evaluate(() => tdSetSetting('foes', 'hidden')); await wait(dm, 150);
  t('monster health: hidden', !/Healthy|Bloodied|damage|\d+ \/ \d+/.test(await goblinRow()), await goblinRow());
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Green Hag'); tdEdit(c.id, { hp: 'exact' }); }); await wait(dm, 150);
  t('per-creature health override beats the setting', /30 \/ 82/.test(await goblinRow()), await goblinRow());
  await dm.evaluate(() => { tdEdit(cbs.find(x => x.name === 'Green Hag').id, { hp: '' }); tdSetSetting('foes', 'status'); tdSetSetting('party', 'bar'); });
  await wait(dm, 150);
  const lyra = await rowText(disp, 'Lyra');
  t('party health: bar, no numbers', lyra !== null && !/\d+ \/ \d+/.test(lyra) && await disp.evaluate(() => !!document.querySelector('.tdd-row.k-party .tdd-bar')), lyra);
  await dm.evaluate(() => tdSetSetting('party', 'exact'));
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Brakka'); c.currentHP = 0; c.deathSaves = { success: 1, failure: 2 }; render(); save(); });
  await wait(dm, 150);
  t('party at 0 HP: Down, with death saves', /Brakka .*Down/.test(await rowText(disp, 'Brakka')) && await disp.evaluate(() => !!document.querySelector('.tdd-ds')));
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Brakka'); c.currentHP = 31; c.deathSaves = { success: 0, failure: 0 }; c.concentrating = true; render(); save(); });
  await wait(dm, 150);
  t('concentration hidden by default', !/Concentrating/.test(await txt(disp)));
  await dm.evaluate(() => tdSetSetting('conc', true)); await wait(dm, 150);
  t('concentration shown when switched on', /Concentrating/.test(await rowText(disp, 'Brakka')));
  await dm.evaluate(() => tdSetSetting('init', true)); await wait(dm, 150);
  t('initiative numbers when switched on', await disp.evaluate(() => document.querySelectorAll('.tdd-init').length > 0));
  await dm.evaluate(() => { tdSetSetting('init', false); tdSetSetting('conc', false); });

  // Public note and banner.
  await dm.evaluate(() => tdEdit(cbs.find(x => x.name === 'Lyra').id, { pub: 'Blessed until round 5' })); await wait(dm, 150);
  t('note for the table under the name', /Blessed until round 5/.test(await rowText(disp, 'Lyra')));
  await dm.evaluate(() => { qnSetOpen(true); qnTableToggle(); document.getElementById('qnotesIn').value = 'The ceiling starts to crack'; qnAdd(); });
  await wait(dm, 150);
  t('quick note with 📺: banner on the display and a note in the log', await disp.evaluate(() => document.getElementById('tddBanner').textContent) === 'The ceiling starts to crack' &&
    await dm.evaluate(() => /ceiling/.test(combatLog.at(-1).text) && _tdQnTable === false));
  await dm.click('#tdDockBanner'); await wait(dm, 150);
  t('banner cleared from the toolbar dock', await disp.evaluate(() => document.getElementById('tddBanner').hidden));

  // Curtain and Hold.
  await dm.click('#tdDockCurtain'); await wait(dm, 150);
  t('curtain: "Prepare for battle" covers the display', /Prepare for battle/.test(await txt(disp)) && await disp.evaluate(() => document.getElementById('tddStage').hidden));
  t('curtain message carries no rows at all', await dm.evaluate(() => { const m = __sent.filter(x => x.k === 'state').at(-1); return m.s.curtain === true && !m.s.rows && !m.s.now; }));
  await dm.click('#tdDockCurtain'); await wait(dm, 150);
  t('curtain lifted: the fight shows again', !/Prepare for battle/.test(await txt(disp)) && /Lyra/.test(await txt(disp)));
  t('…with no turn announcement (nothing in the fight changed)', await disp.evaluate(() => document.getElementById('tddSplash').hidden));
  t('…and the tracker\'s turn and round untouched', await dm.evaluate(() => round === 2 && /Lair/.test(cbs[active].name)));

  // The DM's own curtain: words and a picture (v1.121), now slide 1 of up to 10 (v1.127).
  const CURTAIN_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const png = (name) => ({ name, mimeType: 'image/png', buffer: CURTAIN_PNG });
  await dm.evaluate(() => tdOpenPanel()); await wait(dm, 100);
  await dm.evaluate(() => tdOpenSec('curtain'));
  await dm.fill('#tdCurtainTitle', 'Curse of Strahd'); await dm.locator('#tdCurtainTitle').press('Tab');
  await dm.fill('#tdCurtainSub', '<b>Session 12</b>'); await dm.locator('#tdCurtainSub').press('Tab');
  await dm.setInputFiles('#tdCurtainFile', png('art.png'));
  await wait(dm, 500);
  t('curtain picture redrawn on a canvas and kept, outside the mini-photo library', await dm.evaluate(async () => {
    const S = _tdS(), x = S.slides[0], uri = x && _tdSlideImgs.get(x.id);
    return S.slides.length === 1 && /^data:image\/(webp|jpeg);base64,/.test(uri || '') && (await _photoTx('readonly', st => st.get('td:slide:' + x.id))) === uri &&
      !Object.keys(miniIndex).some(k => k.startsWith('td:')) && document.getElementById('tdCurtainThumb').classList.contains('custom'); }));
  t('adding a picture switches the curtain to Your pictures', await dm.evaluate(() => _tdS().curtainMode === 'pictures'));
  t('curtain words remembered with the other settings', await dm.evaluate(() => { const v = JSON.parse(localStorage.getItem('enc_td')); return v.curtainTitle === 'Curse of Strahd' && v.curtainSub === '<b>Session 12</b>'; }));
  await dm.evaluate(() => { tdClosePanel(); tdToggleCurtain(); }); await wait(dm, 450);
  const cov = () => disp.evaluate(() => { const c = document.getElementById('tddCover'); const on = c.querySelector('.tdd-slide.on'); const im = on && on.querySelector('.tdd-curtain-img');
    return { pic: !!im && /url\("data:image\//.test(im.style.backgroundImage), whole: c.classList.contains('fit-whole'), n: c.querySelectorAll('.tdd-slide').length,
             text: (on || c).innerText.replace(/\s+/g, ' '), b: !!c.querySelector('b:not(.tdd-rules b)'), logo: !!c.querySelector('.tdd-logo'), timer: !!_tdd.slideTimer, idx: _tdd.slideIdx }; });
  let cv = await cov();
  t('the curtain shows your picture with your words over it (as text)', cv.pic && /Curse of Strahd/.test(cv.text) && /<b>Session 12<\/b>/.test(cv.text) && !cv.b, JSON.stringify(cv));
  t('one picture stays put: no slideshow timer', cv.n === 1 && !cv.timer);
  await dm.evaluate(() => tdSetSetting('curtainFit', 'contain')); await wait(dm, 150);
  t('"Show them whole" fits the picture inside the screen', (await cov()).whole);
  await dm.evaluate(() => tdSetSetting('curtainWords', false)); await wait(dm, 150);
  cv = await cov();
  t('the words can be left off the picture', cv.pic && !/Curse/.test(cv.text));
  await dm.evaluate(() => { tdSetSetting('curtainWords', true); tdSetSetting('curtainFit', 'cover'); tdSetSetting('curtainSub', ''); }); await wait(dm, 150);
  cv = await cov();
  t('your own words with no second line: the standard line doesn\'t creep back', /Curse of Strahd/.test(cv.text) && !/Encounter Tracker/.test(cv.text), cv.text);
  await dm.setInputFiles('#tdCurtainFile', { name: 'evil.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>') });
  await wait(dm, 250);
  t('an SVG is refused, and the picture you had is kept', await dm.evaluate(() => document.getElementById('mtzModalBg').classList.contains('on') &&
    /Unsupported image type/.test(document.getElementById('mtzModalMsg').textContent) && _tdS().slides.length === 1));
  await dm.evaluate(() => mtzModalClose(false, true));

  // ── Slideshow (v1.127) ──
  console.log('Curtain slideshow');
  await dm.setInputFiles('#tdCurtainFile', [png('forest.png'), png('volcano.png')]);
  await wait(dm, 600);
  const ids = await dm.evaluate(() => _tdS().slides.map(x => x.id));
  t('several pictures at once: three slides', ids.length === 3, String(ids.length));
  await dm.evaluate((ids) => {
    tdSlideEdit(ids[0], { cap: 'The Yawning Portal' });
    tdSlideEdit(ids[1], { cap: 'The Misty Forest', pos: 'top' });
    tdSlideEdit(ids[2], { cap: '<img src=x onerror="window.__pwned=1">', pos: 'middle' });
    tdSetSetting('curtainInterval', '5');
  }, ids); await wait(dm, 250);
  const dshow = () => disp.evaluate(() => [...document.querySelectorAll('#tddCover .tdd-slide')].map(el => ({
    pic: el.classList.contains('pic'), cap: (el.querySelector('.tdd-cap') || {}).className || '', capText: (el.querySelector('.tdd-cap') || {}).textContent || '',
    h: (el.querySelector('.tdd-rules-h') || {}).textContent || '', on: el.classList.contains('on') })));
  let sl = await dshow();
  t('display: three picture slides, captions where the DM put them', sl.length === 3 && sl.every(x => x.pic) && sl[0].cap === 'tdd-cap bottom' &&
    sl[1].cap === 'tdd-cap top' && sl[2].cap === 'tdd-cap middle' && sl.filter(x => x.on).length === 1, JSON.stringify(sl));
  t('a caption with markup shows as text', await disp.evaluate(() => !document.querySelector('#tddCover img') && !window.__pwned) && /<img src=x/.test(sl[2].capText));
  t('the interval reaches the display', await dm.evaluate(() => __sent.filter(m => m.k === 'state').at(-1).s.cint === 5) && (await cov()).timer);
  const i0 = (await cov()).idx;
  const imgCount = () => dm.evaluate(() => { const keys = new Set(_tdCurtainShow().map(x => x.img)); return __sent.filter(m => m.k === 'img' && keys.has(m.key)).length; });
  const sentBefore = await imgCount();
  await wait(disp, 5600);
  t('slides change on their own after the interval', (await cov()).idx === (i0 + 1) % 3, String((await cov()).idx));
  // Each picture is sent once per route (channel and window link), and not again as slides change.
  t('pictures are sent once, not again on every slide change', sentBefore > 0 && sentBefore <= 6 && (await imgCount()) === sentBefore, String(sentBefore));
  await dm.evaluate((id) => tdSlideMove(id, -1), ids[2]); await wait(dm, 200);
  t('◀ moves a picture earlier', await dm.evaluate((ids) => { const o = _tdS().slides.map(x => x.id); return o[1] === ids[2] && o[2] === ids[1]; }, ids));
  await dm.evaluate((id) => tdSlideDel(id), ids[1]); await wait(dm, 250);
  t('✕ removes a picture from the curtain and the photo store', await dm.evaluate(async (id) => _tdS().slides.length === 2 &&
    !_tdSlideImgs.has(id) && (await _photoTx('readonly', st => st.get('td:slide:' + id))) == null, ids[1]) && (await dshow()).length === 2);

  // Rules reminders, and the mix
  await dm.evaluate(() => tdSetSetting('curtainMode', 'rules')); await wait(dm, 250);
  sl = await dshow();
  t('Rules reminders: ten slides with paw bullets', sl.length === 10 && sl.every(x => !x.pic && x.h) && await disp.evaluate(() => document.querySelectorAll('#tddCover .tdd-paw').length >= 20), String(sl.length));
  t('…worded for 2014 by default', await disp.evaluate(() => /advantage on one roll/.test(document.getElementById('tddCover').textContent) && !/Heroic Inspiration/.test(document.getElementById('tddCover').textContent)));
  await dm.evaluate(() => setXPRuleset('2024')); await wait(dm, 250);
  t('…and reworded when the rules setting changes to 2024', await disp.evaluate(() => /Heroic Inspiration/.test(document.getElementById('tddCover').textContent) && /roll initiative with disadvantage/.test(document.getElementById('tddCover').textContent)));
  await dm.evaluate(() => { setXPRuleset('2014'); tdRuleTick('damage', false); }); await wait(dm, 250);
  t('an unticked reminder slide is left out', (await dshow()).length === 9 && !(await dshow()).some(x => x.h === 'Damage'));
  await dm.evaluate(() => tdSetSetting('curtainMode', 'mix')); await wait(dm, 250);
  sl = await dshow();
  t('Pictures and reminders: alternating, every reminder shown each loop', sl.length === 18 && sl.every((x, i) => x.pic === (i % 2 === 0)) &&
    new Set(sl.filter(x => !x.pic).map(x => x.h)).size === 9, JSON.stringify(sl.map(x => x.pic ? 'p' : 'r').join('')));
  await disp.emulateMedia({ reducedMotion: 'reduce' }); await wait(disp, 50);
  t('reduced motion: slides switch without fading', await disp.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#tddCover .tdd-slide')).transitionDuration) < 0.01));
  await disp.emulateMedia({ reducedMotion: 'no-preference' });
  await dm.evaluate(() => tdToggleCurtain()); await wait(dm, 200);
  t('lifting the curtain stops the slideshow', await disp.evaluate(() => !_tdd.slideTimer));
  const idxBefore = (await disp.evaluate(() => _tdd.slideIdx));
  await dm.evaluate(() => tdToggleCurtain()); await wait(dm, 250);
  t('dropping it again carries on from the next slide', (await cov()).idx === (idxBefore + 1) % 18, String((await cov()).idx));

  // Backup: the pictures travel, and a restore replaces the device's
  console.log('Curtain pictures in the backup');
  const bk = await dm.evaluate(async () => {
    let text = null;
    const orig = URL.createObjectURL;
    URL.createObjectURL = (b) => { b.text().then(t => { text = t; }); return 'blob:x'; };
    const origClick = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () {};
    await exportFullBackup();
    await new Promise(r => setTimeout(r, 200));
    URL.createObjectURL = orig; HTMLAnchorElement.prototype.click = origClick;
    const data = JSON.parse(text);
    const td = data.tableDisplay;
    // As if on another device: different pictures, then restore
    const keep = _tdS().slides.map(x => ({ cap: x.cap, pos: x.pos }));
    await tdSlideDel(_tdS().slides[0].id);
    tdSlideEdit(_tdS().slides[0].id, { cap: 'Something else' });
    const n0 = await _restoreCurtain({ slides: [] });          // a backup with none leaves the device's alone
    const after0 = _tdS().slides.length;
    const n = await _restoreCurtain(td);
    const S = _tdS();
    return { has: !!td, slides: td && td.slides.length, caps: td && td.slides.map(x => x.cap), keep, n0, after0, n,
             now: S.slides.map(x => ({ cap: x.cap, pos: x.pos })), loaded: S.slides.every(x => _tdSlideImgs.has(x.id)), mode: S.curtainMode, ruleOff: S.rulesOff };
  });
  t('Full Backup includes the curtain pictures, captions and settings', bk.has && bk.slides === 2 && JSON.stringify(bk.caps) === JSON.stringify(bk.keep.map(x => x.cap)), JSON.stringify(bk));
  t('a backup without curtain pictures leaves the device\'s alone', bk.n0 === 0 && bk.after0 === 1);
  t('restoring replaces the device\'s pictures with the backup\'s, in order', bk.n === 2 && JSON.stringify(bk.now) === JSON.stringify(bk.keep) && bk.loaded && bk.mode === 'mix' && bk.ruleOff.includes('damage'), JSON.stringify(bk));

  // Upgrading: the one picture from before v1.127 becomes slide 1
  const up = await dm.evaluate(async () => {
    for (const x of _tdS().slides) await _photoTx('readwrite', st => st.delete(_tdSlideKey(x.id)));
    await _photoTx('readwrite', st => st.put('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'td:curtain'));
    localStorage.setItem('enc_td', JSON.stringify({ curtainTitle: 'Old words', curtainFit: 'cover', curtainWords: true }));
    tdSettings = null;
    await _tdLoadCurtainImg();
    const S = _tdS();
    return { slides: S.slides.map(x => x.id), mode: S.curtainMode, img: _tdSlideImgs.has('curtain'), title: S.curtainTitle, saved: 'slides' in JSON.parse(localStorage.getItem('enc_td')) };
  }).catch(e => ({ err: e.message }));
  t('upgrading: the old curtain picture becomes slide 1, still shown', JSON.stringify(up.slides) === '["curtain"]' && up.mode === 'pictures' && up.img && up.title === 'Old words' && up.saved, JSON.stringify(up));

  await dm.evaluate(async () => { tdSetSetting('curtainTitle', ''); await tdClearCurtain(); }); await wait(dm, 250);
  cv = await cov();
  t('back to the standard curtain: logo and the standard words, pictures kept', !cv.pic && cv.logo && /Prepare for battle/.test(cv.text) && /MitzNSimz Encounter Tracker/.test(cv.text) &&
    await dm.evaluate(() => _tdS().curtainMode === 'standard' && _tdS().slides.length === 1), JSON.stringify(cv));
  await dm.evaluate(() => tdToggleCurtain()); await wait(dm, 150);
  await dm.click('#tdDockHold'); await wait(dm, 100);
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Green Hag'); c.currentHP = 82; render(); save(); });
  await wait(dm, 150);
  t('hold: the display stays as it was', /Green Hag Bloodied/.test(await txt(disp)), await txt(disp));
  await dm.evaluate(() => tdSetSetting('size', 150)); await wait(dm, 150);
  t('hold: size changes still apply', await disp.evaluate(() => document.getElementById('tdRoot').style.getPropertyValue('--s')) === '1.500');
  await dm.click('#tdDockHold'); await wait(dm, 150);
  t('let go: everything catches up in one update', /Green Hag Healthy/.test(await txt(disp)), await txt(disp));
  await dm.evaluate(() => tdSetSetting('size', 0));

  // The display keys: + asks the tracker to change the remembered size.
  await disp.bringToFront(); await disp.keyboard.press('+'); await wait(dm, 150);
  const sz = await dm.evaluate(() => _tdS().size);
  t('+ on the display sets the size in the tracker (remembered)', sz >= 75 && sz <= 250 && await dm.evaluate(() => JSON.parse(localStorage.getItem('enc_td')).size) === sz, sz);
  await disp.keyboard.press('0'); await wait(dm, 150);
  t('0 on the display goes back to auto-fit', await dm.evaluate(() => _tdS().size) === 0);

  // Theme follows the main screen.
  const themeBefore = await disp.evaluate(() => document.documentElement.getAttribute('data-theme'));
  await dm.evaluate(() => toggleTheme()); await wait(dm, 150);
  t('theme follows the main screen', await disp.evaluate(() => document.documentElement.getAttribute('data-theme')) !== themeBefore);
  await dm.evaluate(() => toggleTheme());

  // Timer mirror.
  await dm.evaluate(() => { timerEnabled = true; timerDuration = 30; nextTurn(); }); await wait(dm, 1300);
  t('turn timer mirrored', await disp.evaluate(() => !document.getElementById('tddTimer').hidden && /\d+s/.test(document.getElementById('tddTimerTxt').textContent)));
  await dm.evaluate(() => pauseResumeTimer()); await wait(dm, 150);
  t('paused shows as Paused', /Paused/.test(await disp.evaluate(() => document.getElementById('tddTimerTxt').textContent)));
  await dm.evaluate(() => { pauseResumeTimer(); timerEnabled = false; stopTurnTimer(); }); await wait(dm, 150);
  t('timer gone when switched off', await disp.evaluate(() => document.getElementById('tddTimer').hidden));

  // Initiative call-out from the Roll Initiative list.
  await dm.evaluate(() => { openInitDialog(); initChoose('monsters'); }); await wait(dm, 150);
  d = await txt(disp);
  t('call-out: "Roll for initiative!" waiting on both players', /Roll for initiative/.test(d) && /Lyra/.test(d) && /Brakka/.test(d), d);
  await dm.fill('#initIn0', '15'); await wait(dm, 150);
  d = await disp.evaluate(() => document.getElementById('tddCover').innerText.replace(/\s+/g, ' '));
  t('call-out: a player drops off the list as their roll is typed', /Roll for initiative/.test(d) && !/Lyra/.test(d) && /Brakka/.test(d), d);
  await dm.evaluate(() => closeInitDialog()); await wait(dm, 150);
  t('call-out ends when the dialog closes', !/Roll for initiative/.test(await txt(disp)));

  // Re-sync: reload the display, then reload the tracker.
  const stageTxt = () => disp.evaluate(() => document.getElementById('tddStage').innerText.replace(/\s+/g, ' '));
  const before = await stageTxt();
  await disp.reload(); await disp.waitForFunction(() => typeof _tdd !== 'undefined' && _tdd && _tdd.got, null, { timeout: 8000 }).catch(() => {}); await wait(disp, 300);
  t('display reload: back in sync at once', (await stageTxt()) === before && !/Waiting/.test(await txt(disp)), before + ' ≠ ' + await stageTxt());
  await dm.reload();
  await dm.waitForFunction(() => typeof _tdLive !== 'undefined' && _tdLive && _tdDisplays.size === 1, null, { timeout: 8000 }).catch(() => {});
  await wait(dm, 300);
  t('tracker reload: the open display reconnects by itself', await dm.evaluate(() => _tdLive && _tdDisplays.size === 1) && /Lyra/.test(await txt(disp)));
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Lyra'); c.currentHP = 7; render(); save(); });
  await wait(dm, 200);
  t('…and keeps it updated', /Lyra .*7 \/ 24/.test(await txt(disp)), await txt(disp));
  t('per-creature choices were saved with the encounter', await dm.evaluate(() => JSON.parse(localStorage.getItem('enc_state')).cbs.find(c => c.name === 'Green Hag').td.nameShown === true));

  // Record again: the tracker window was reloaded above.
  await dm.evaluate(() => {
    window.__sent = []; const orig = _tdPost; _tdPost = function (m) { window.__sent.push(JSON.parse(JSON.stringify(m))); return orig(m); };
  });
  // Pictures: a player's portrait travels once, on request, and only by key.
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await dm.evaluate((png) => { const c = cbs.find(x => x.name === 'Lyra'); c.avatar = png; render(); save(); }, PNG);
  await wait(dm, 300);
  t('portrait reaches the display', await disp.evaluate((png) => {
    const r = [...document.querySelectorAll('.tdd-row')].find(x => /Lyra/.test(x.textContent));
    const im = r && r.querySelector('.tdd-img[data-img]'); return !!im && im.style.backgroundImage.includes(png.slice(0, 40)); }, PNG));
  t('the summary names pictures by key only', await dm.evaluate(() => {
    const st = __sent.filter(m => m.k === 'state'); const last = st.at(-1);
    return !JSON.stringify(last).includes('data:image') && __sent.some(m => m.k === 'img' && /^data:image\/png/.test(m.uri)); }));
  t('Now shows the acting creature\'s portrait; Up next shows a disguised one\'s placeholder', (await nowName(disp)) === 'Lyra' && await disp.evaluate((png) => {
    const nf = document.getElementById('tddNowFace'), xf = document.getElementById('tddNextFace'), im = nf.querySelector('[data-img]');
    return !nf.hidden && !!im && im.style.backgroundImage.includes(png.slice(0, 40)) && !xf.hidden && !!xf.querySelector('.tdd-img.ph svg'); }, PNG));
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Lyra'); tdSetAlias(c.id, 'Masked stranger'); });
  await wait(dm, 200);
  t('…and the placeholder too once the portrait is hidden', await disp.evaluate(() => !!document.querySelector('#tddNowFace .tdd-img.ph') && !document.querySelector('#tddNowFace [data-img]')));
  t('a new alias hides the portrait as well', await disp.evaluate(() => {
    const r = [...document.querySelectorAll('.tdd-row')].find(x => /Masked stranger/.test(x.textContent)); return !!r && !!r.querySelector('.tdd-img.ph') && !r.querySelector('[data-img]'); }));
  await dm.evaluate(() => { const c = cbs.find(x => x.name === 'Lyra'); tdSetAlias(c.id, ''); tdRevealPicture(c.id, true); delete c.avatar; render(); save(); });
  await wait(dm, 150);
  t('no picture, no face at the top (initials aren\'t repeated there)', await disp.evaluate(() => document.getElementById('tddNowFace').hidden));

  // A mini photo is a choice in the Picture list, and can show while the name is hidden.
  await dm.evaluate(async (png) => {
    await setMiniPhoto('test-mini-wolf', png);
    const mk = (o) => Object.assign({ id: ++uid, type: 'monster', initiative: 4, ac: 13, maxHP: 11, currentHP: 11, tempHP: 0, conditions: [], concentrating: false,
      note: '', dead: false, absent: false, deathSaves: { success: 0, failure: 0 }, deathSavesEnabled: false, statSlug: 'test-mini-wolf', showSB: false }, o);
    const w = mk({ name: 'Dire Wolf' }); ensureCbDefaults(w); cbs.push(w); sortInit(); render(); save();
    tdSetAlias(w.id, 'Something in the trees'); tdOpenPanel(w.id);
  }, PNG);
  await wait(dm, 300);
  const wolfId = await dm.evaluate(() => cbs.find(x => x.name === 'Dire Wolf').id);
  const wolfPic = dm.locator(`.td-cr[data-id="${wolfId}"] select[data-on-change="tdPic"]`);
  t('Picture list offers "Mini photo" when the monster has one', (await wolfPic.locator('option').first().textContent()) === 'Mini photo' && (await wolfPic.inputValue()) === 'hooded');
  await wolfPic.selectOption(''); await wait(dm, 300);
  t('choosing it shows the mini photo while the name stays hidden', await disp.evaluate((png) => {
    const r = [...document.querySelectorAll('.tdd-row')].find(x => /Something in the trees/.test(x.textContent));
    const im = r && r.querySelector('.tdd-img[data-img]'); return !!im && im.style.backgroundImage.includes(png.slice(0, 40)); }, PNG) && !/Dire Wolf/.test(await txt(disp)));
  t('…and the picture reveal is logged', await dm.evaluate(() => /Picture revealed to the table: Dire Wolf/.test(combatLog.at(-1).text)));
  await dm.evaluate(() => { tdClosePanel(); cbs = cbs.filter(c => c.name !== 'Dire Wolf'); render(); save(); });

  // Escaping: names, aliases, notes and the banner are text on the display.
  await dm.evaluate(({ MK }) => {
    const mk = eval(MK);
    cbs.push(mk({ name: '<img src=x onerror="window.__pwn=1">', initiative: 3 }));
    cbs.push(mk({ name: 'Imp', initiative: 2, conditions: [{ n: 'Other', label: '<b onmouseover=alert(1)>x</b>' }], td: { alias: '<svg onload="window.__pwn=2">', pub: '<script>window.__pwn=3</script>' } }));
    sortInit(); render(); save(); tdSetBanner('<img src=y onerror="window.__pwn=4">');
  }, { MK });
  await wait(dm, 250);
  t('markup in names, aliases, notes and the banner stays text', await disp.evaluate(() => window.__pwn === undefined &&
    !document.querySelector('#tddStage img, #tddStage script, #tddStage b') && /<img src=x/.test(document.getElementById('tddList').textContent) &&
    /<svg onload/.test(document.getElementById('tddList').textContent)));
  await dm.evaluate(() => { cbs = cbs.filter(c => c.name !== 'Imp' && !/^<img/.test(c.name)); tdSetBanner(''); render(); save(); });

  // Never sent: inspect everything that crossed to the display.
  const sent = await dm.evaluate(() => __sent);
  const allSent = sent.length;
  await wait(dm, 50);
  const firstBatch = await (async () => {
    // Re-run the whole scene from scratch and capture every message from the start.
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const dm2 = await openPair(c2);
    await setup(dm2, SCENE);
    const disp2 = await openDisplay(c2, dm2);
    // Step through two full rounds and every health option, one publish at a time.
    for (let i = 0; i < 18; i++) {
      await dm2.evaluate((i) => { nextTurn(); const g = cbs.find(x => x.name === 'Goblin ' + (1 + i % 3)); if (g && g.currentHP > 1) { g.currentHP -= 1; render(); save(); } }, i);
      await wait(dm2, 40);
    }
    for (const [k, v] of [['groups', 'separate'], ['foes', 'status'], ['foes', 'damage'], ['foes', 'hidden'], ['party', 'bar'], ['party', 'hidden'], ['hiddenAs', 'unknown'], ['conc', true], ['init', true]]) {
      await dm2.evaluate(([k, v]) => tdSetSetting(k, v), [k, v]); await wait(dm2, 40);
    }
    await dm2.evaluate(() => { openInitDialog(); initChoose('manual'); }); await wait(dm2, 60);
    const msgs = await dm2.evaluate(() => __sent);
    await c2.close();
    return msgs;
  })();
  // The fresh scene never reveals anything, so every forbidden name applies; the
  // messages from the main run come after the hag was revealed by name.
  const bad = scan(firstBatch).concat(scan(sent, ['SECRET', 'Ogre', 'Harn Jarl']));
  t('never sent: no AC, notes, raw HP, stat links, hidden or aliased real names (' + (firstBatch.length + allSent) + ' messages)', bad.length === 0, bad.slice(0, 6).join(' | '));
  const statusLeaks = firstBatch.filter(m => m.k === 'state' && m.s.rows).flatMap(m => m.s.rows)
    .filter(r => r.kind === 'foe' && r.hp && /\d/.test(r.hp.t || '') && !/damage/.test(r.hp.t || ''));
  t('never sent: monster HP numbers while monster health is not "exact"', statusLeaks.length === 0, JSON.stringify(statusLeaks[0]));
  t('no page errors in either window', errs.length === 0, errs.join(' | '));
  await ctx.close();

  // ── v1.128: AC reveal, foes on their first turn, condition lines, spotlight ──
  console.log('AC reveal, first turn, condition lines (v1.128)');
  {
    const c6 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const e6 = []; c6.on('weberror', e => e6.push(e.error().message));
    const dm6 = await openPair(c6);
    await setup(dm6, SCENE);
    const disp6 = await openDisplay(c6, dm6);
    const last = () => dm6.evaluate(() => __sent.filter(m => m.k === 'state').at(-1).s);
    const idOf = (n) => dm6.evaluate((n) => cbs.find(x => x.name === n).id, n);
    t('no AC is sent until the DM reveals one', !/"ac":/.test(await dm6.evaluate(() => JSON.stringify(__sent))));

    // AC reveal
    await dm6.evaluate((id) => tdRevealAC(id, true), await idOf('Goblin 2')); await wait(dm6, 200);
    t('Show the AC on one goblin marks every goblin with that AC, nobody else', await dm6.evaluate(() =>
      cbs.filter(x => /^Goblin/.test(x.name)).every(x => x.td && x.td.acShown) && cbs.filter(x => !/^Goblin/.test(x.name)).every(x => !(x.td && x.td.acShown))));
    let st = await last();
    t('…the goblins\' row carries AC 15 and no other row has an AC', st.rows.filter(r => r.ac != null).length === 1 && st.rows.find(r => r.ac != null).ac === 15 && st.rows.find(r => r.ac != null).name === 'Goblin',
      JSON.stringify(st.rows.map(r => [r.name, r.ac])));
    t('display: an AC 15 badge on that row', /AC 15/.test(await rowText(disp6, 'Goblin') || ''), await rowText(disp6, 'Goblin'));
    t('the reveal is logged once', (await dm6.evaluate(() => combatLog.filter(e => /AC revealed to the table: Goblin ×3 \(AC 15\)/.test(e.text)).length)) === 1);
    await dm6.evaluate((id) => tdRevealAC(id, true), await idOf('Green Hag')); await wait(dm6, 200);
    st = await last();
    t('an aliased creature shows its AC under its alias', st.rows.some(r => r.name === 'Old woman' && r.ac === 17) && !/Green Hag/.test(JSON.stringify(st)));
    await dm6.evaluate((id) => tdRevealAC(id, true), await idOf('Ogre Ambusher')); await wait(dm6, 200);
    t('a hidden creature\'s AC is never sent', !(await last()).rows.some(r => r.ac === 11));
    t('a lair card has no AC to show', await dm6.evaluate(() => !_tdAcAllowed(cbs.find(x => /Lair/.test(x.name)))));
    await dm6.evaluate((id) => { tdOpenPop(id, document.querySelector('.td-chip[data-id="' + id + '"]')); }, await idOf('Goblin 1')); await wait(dm6, 100);
    t('the 📺 chip offers Hide the AC once shown', /Hide the AC/.test(await dm6.locator('#tdPop').innerText()));
    await dm6.evaluate(() => { tdClosePop(); cbs.forEach(c => { if (c.td && c.td.acShown) tdRevealAC(c.id, false); }); }); await wait(dm6, 200);
    t('hiding it again takes every AC off the display', !(await last()).rows.some(r => r.ac != null) && !(await disp6.evaluate(() => /AC \d/.test(document.getElementById('tddList').textContent))));

    // Foes appear on their first turn
    await dm6.evaluate(() => tdSetSetting('firstTurn', true)); await wait(dm6, 200);
    const names = async () => (await last()).rows.map(r => r.name);
    t('first turn: before the fight starts, only the party shows', JSON.stringify(await names()) === JSON.stringify(['Lyra', 'Brakka']), JSON.stringify(await names()));
    t('…and the cards say they are waiting (⏳)', await dm6.evaluate(() => [...document.querySelectorAll('.td-chip')].filter(x => /⏳/.test(x.textContent)).length === 5));
    await dm6.evaluate(() => nextTurn()); await wait(dm6, 150);
    t('the lair card joins on its turn', (await names()).includes('Lair actions') && !(await names()).includes('Old woman'), JSON.stringify(await names()));
    await dm6.evaluate(() => nextTurn()); await wait(dm6, 150);
    st = await last();
    t('Up next skips a foe that hasn\'t acted (no reading ahead)', st.now.name === 'Lyra' && st.next.name === 'Brakka', JSON.stringify([st.now.name, st.next && st.next.name]));
    await dm6.evaluate(() => nextTurn()); await wait(dm6, 150);
    t('the next foe appears when its turn comes, and is Now', (await names()).includes('Old woman') && (await last()).now.name === 'Old woman' && !(await names()).some(n => /Goblin/.test(n)));
    await dm6.evaluate((id) => tdShowEarly(id), await idOf('Goblin 3')); await wait(dm6, 150);
    t('Show it now brings one in early, without numbering away the others', (await names()).includes('Goblin') && !(await names()).some(n => /Goblin \d/.test(n)), JSON.stringify(await names()));
    await dm6.evaluate(() => tdSetSetting('hiddenAs', 'unknown')); await wait(dm6, 150);
    t('with Shown as ???, waiting foes are ??? rows', (await last()).rows.filter(r => r.kind === 'unknown').length === 3, JSON.stringify(await names()));
    await dm6.evaluate(() => { tdSetSetting('hiddenAs', 'off'); nextTurn(); }); await wait(dm6, 150);
    t('a group acts together: all three goblins show on their turn', /3 of 3 standing/.test(await txt(disp6)), await txt(disp6));
    await dm6.evaluate(() => { let k = 0; while (round < 2 && k++ < 20) nextTurn(); }); await wait(dm6, 150);
    t('from round 2 everything not hidden shows', await dm6.evaluate(() => round === 2) && (await names()).length === 5 && !(await names()).includes('Ogre Ambusher'), JSON.stringify(await names()));
    await dm6.evaluate(() => { round = 1; active = -1; cbs.find(x => x.name === 'Goblin 1').currentHP = 0; render(); save(); }); await wait(dm6, 150);
    t('a foe that falls before acting shows (defeated)', (await last()).rows.some(r => /Goblin/.test(r.name)));
    await dm6.evaluate(() => { cbs.find(x => x.name === 'Goblin 1').currentHP = 7; tdSetSetting('firstTurn', false); render(); save(); }); await wait(dm6, 150);
    t('turning it off shows everyone again', (await names()).length === 5, JSON.stringify(await names()));

    // What the acting creature's conditions do
    await dm6.evaluate(() => { const b = cbs.find(x => x.name === 'Brakka'); b.conditions = [{ n: 'Prone' }, { n: 'Grappled' }, { n: 'Hasted' }]; active = cbs.indexOf(b); render(); save(); }); await wait(dm6, 200);
    t('condition lines are off by default', !(await last()).now.tips && await disp6.evaluate(() => document.getElementById('tddNowTips').hidden));
    await dm6.evaluate(() => tdSetSetting('condTips', true)); await wait(dm6, 200);
    st = await last();
    t('on: one line per official condition (markers like Hasted left out)', st.now.tips && st.now.tips.map(x => x.n).join(',') === 'Prone,Grappled', JSON.stringify(st.now.tips));
    t('…worded for 2014 by default', /no speed bonuses/.test(st.now.tips[1].t));
    t('display: the lines sit under Now', await disp6.evaluate(() => { const el = document.getElementById('tddNowTips'); return !el.hidden && el.querySelectorAll('.tdd-tip').length === 2 && /Can only crawl/.test(el.textContent); }));
    await dm6.evaluate(() => setXPRuleset('2024')); await wait(dm6, 200);
    t('…and reworded for 2024', /anyone but the grappler/.test((await last()).now.tips[1].t));
    await dm6.evaluate(() => { setXPRuleset('2014'); tdSetSetting('condTips', false); }); await wait(dm6, 150);

    // Spotlight
    console.log('Spotlight (v1.128)');
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await dm6.evaluate(() => tdOpenPanel()); await wait(dm6, 100);
    await dm6.setInputFiles('#tdSpotFile', [{ name: 'dragon.png', mimeType: 'image/png', buffer: PNG }, { name: 'letter.png', mimeType: 'image/png', buffer: PNG }]);
    await wait(dm6, 700);
    const sids = await dm6.evaluate(() => encSpots.map(x => x.id));
    t('two spotlight pictures added, redrawn and kept in the photo store', sids.length === 2 && await dm6.evaluate(async (ids) =>
      (await Promise.all(ids.map(id => _photoTx('readonly', st => st.get('td:spot:' + id))))).every(u => /^data:image\/(webp|jpeg);base64,/.test(u || '')), sids));
    t('…and saved with the encounter', await dm6.evaluate(() => (JSON.parse(localStorage.getItem('enc_state')).spots || []).length === 2));
    t('the toolbar gains a ✨ button', await dm6.evaluate(() => !document.getElementById('tdDockSpot').hidden));
    await dm6.evaluate((id) => { tdSpotEdit(id, { cap: 'The dragon swoops in!' }); tdSpotShow(id); }, sids[0]); await wait(dm6, 400);
    st = await last();
    t('the spotlight is sent with its caption and the picture by key', st.spot && st.spot.k === 'p' && /^i\d+$/.test(st.spot.img) && st.spot.cap === 'The dragon swoops in!' && st.spot.t === 0, JSON.stringify(st.spot));
    const spotState = () => disp6.evaluate(() => { const el = document.getElementById('tddSpot'); return { shown: !el.hidden && el.classList.contains('on'), full: el.classList.contains('full'), card: el.classList.contains('card'),
      text: el.textContent, img: !!(el.querySelector('.tdd-spot-img') && el.querySelector('.tdd-spot-img').style.backgroundImage) }; });
    let ss = await spotState();
    t('display: the picture fills the screen with its caption', ss.shown && ss.full && ss.img && /dragon swoops/.test(ss.text), JSON.stringify(ss));
    t('the toolbar ✨ becomes Clear while it\'s up', await dm6.evaluate(() => /Clear/.test(document.getElementById('tdDockSpot').textContent)));
    t('the spotlight is logged', await dm6.evaluate(() => combatLog.some(e => e.text === '📺 Spotlight: The dragon swoops in!')));
    await disp6.evaluate(() => { document.querySelector('#tddSpot .tdd-spot-img')._keep = 1; });
    await dm6.evaluate(() => { const c = cbs.find(x => x.name === 'Lyra'); c.currentHP = 20; render(); save(); }); await wait(dm6, 200);
    t('the fight updating underneath leaves the spotlight be', await disp6.evaluate(() => document.querySelector('#tddSpot .tdd-spot-img')._keep === 1) && /Lyra 20 \/ 24/.test(await txt(disp6)));
    await disp6.emulateMedia({ reducedMotion: 'reduce' }); await wait(disp6, 50);
    t('reduced motion: no zoom on the picture', await disp6.evaluate(() => { const a = getComputedStyle(document.querySelector('#tddSpot .tdd-spot-img')); return a.animationName === 'none' || parseFloat(a.animationDuration) < 0.01; }));
    await disp6.emulateMedia({ reducedMotion: 'no-preference' });
    await dm6.evaluate(() => tdSpotClear()); await wait(dm6, 700);
    t('Clear takes it away', !(await spotState()).shown && await disp6.evaluate(() => document.getElementById('tddSpot').hidden) && !(await last()).spot);
    await dm6.evaluate((id) => { tdSpotEdit(id, { cap: '<img src=x onerror="window.__pw2=1">' }); tdSetSetting('spotTime', '5'); tdSpotShow(id); }, sids[1]); await wait(dm6, 400);
    t('a caption with markup shows as text', await disp6.evaluate(() => !document.querySelector('#tddSpot img') && !window.__pw2) && /<img src=x/.test((await spotState()).text));
    t('timed: it goes out with its time', (await last()).spot.t === 5 && (await spotState()).shown);
    await wait(dm6, 5700);
    t('…and is gone after 5 s, on the display and the DM\'s side', !(await spotState()).shown && await dm6.evaluate(() => _tdSpot === null));
    await dm6.evaluate((id) => { tdSetSetting('spotTime', 0); tdToggleCurtain(); tdSpotShow(id); }, sids[0]); await wait(dm6, 400);
    t('it shows over the curtain', (await spotState()).shown && await disp6.evaluate(() => !document.getElementById('tddCover').hidden));
    await dm6.evaluate((id) => { tdSpotClear(); tdToggleCurtain(); tdToggleHold(); tdSpotShow(id); }, sids[0]); await wait(dm6, 400);
    t('…and while the display is held', (await spotState()).shown);
    await dm6.evaluate(() => { tdSpotClear(); tdToggleHold(); }); await wait(dm6, 600);

    // A creature's own picture, under the name the players know
    const AV = 'data:image/png;base64,' + PNG.toString('base64');
    await dm6.evaluate((av) => { const h = cbs.find(x => x.name === 'Green Hag'); h.avatar = av; render(); save(); }, AV); await wait(dm6, 150);
    const hagId = await idOf('Green Hag');
    await dm6.evaluate((id) => tdOpenPop(id, document.querySelector('.td-chip[data-id="' + id + '"]')), hagId); await wait(dm6, 100);
    t('the 📺 chip offers ✨ Spotlight the portrait (reveals it)', /Spotlight the portrait \(reveals it\)/.test(await dm6.locator('#tdPop').innerText()));
    await dm6.evaluate((id) => tdSpotCreature(id), hagId); await wait(dm6, 400);
    st = await last();
    t('creature spotlight: framed, under the name the players know', st.spot && st.spot.k === 'c' && st.spot.cap === 'Old woman' && (await spotState()).card && /Old woman/.test((await spotState()).text), JSON.stringify(st.spot));
    t('…it reveals the picture, not the name', await dm6.evaluate((id) => { const h = cbs.find(x => x.id === id); return !(h.td && h.td.imgHidden) && !(h.td && h.td.nameShown); }, hagId));
    await dm6.evaluate(() => tdSpotClear()); await wait(dm6, 300);

    // Saved with the encounter: the library, New Encounter and Undo
    await dm6.evaluate(() => { tdSpotEdit(encSpots[1].id, { cap: 'A letter' }); saveToLibraryNamed('Dragon fight'); newEncounterConfirmed(); }); await wait(dm6, 200);
    t('New Encounter starts without the pictures', await dm6.evaluate(() => encSpots.length === 0 && document.getElementById('tdDockSpot').hidden));
    await dm6.evaluate(() => undo()); await wait(dm6, 200);
    t('…and Undo brings them back', await dm6.evaluate(() => encSpots.length === 2));
    await dm6.evaluate(() => { newEncounterConfirmed(); loadFromLibrary(0); }); await wait(dm6, 500);
    t('loading the encounter from the library brings its pictures and captions', await dm6.evaluate(() => encSpots.length === 2 && encSpots[1].cap === 'A letter' && encSpots.every(x => _tdSpotImgs.has(x.id))));
    const has = (id) => dm6.evaluate(async (id) => !!(await _photoTx('readonly', st => st.get('td:spot:' + id))), id);
    await dm6.evaluate((id) => tdSpotDel(id), sids[1]); await wait(dm6, 400);
    t('removing a picture the library still uses keeps it stored', await has(sids[1]) && await dm6.evaluate(() => encSpots.length === 1));
    await dm6.evaluate(() => deleteEncounterConfirmed(0)); await wait(dm6, 500);
    t('…deleting that library encounter removes it; the one still in use stays', !(await has(sids[1])) && await has(sids[0]));
    const capture = (fn) => dm6.evaluate(async (fn) => {
      let text = null;
      const o = URL.createObjectURL, oc = HTMLAnchorElement.prototype.click;
      URL.createObjectURL = (b) => { b.text().then(t => { text = t; }); return 'blob:x'; };
      HTMLAnchorElement.prototype.click = function () {};
      await window[fn]();
      await new Promise(r => setTimeout(r, 250));
      URL.createObjectURL = o; HTMLAnchorElement.prototype.click = oc;
      return JSON.parse(text);
    }, fn);
    const file = await capture('saveEnc');
    t('an encounter file carries its spotlight pictures', file.spots && file.spots.length === 1 && /^data:image\//.test((file.spotImgs || {})[file.spots[0].id] || ''));
    await dm6.evaluate(() => saveToLibraryNamed('Again'));
    const bk = await capture('exportFullBackup');
    t('…and so does the Full Backup, for library encounters', !!bk.spotPictures && Object.keys(bk.spotPictures).length === 1);

    // Nothing that shouldn't be: AC only where revealed; hidden and aliased names never.
    const sent6 = await dm6.evaluate(() => __sent);
    const bad6 = scan(sent6, ['SECRET', 'Ogre', 'Green Hag', 'Harn Jarl']).filter(x => !/\.ac$/.test(x));
    t('never sent: notes, raw HP, hidden or aliased names, through all of the above (' + sent6.length + ' messages)', bad6.length === 0, bad6.slice(0, 5).join(' | '));
    t('no page errors', e6.length === 0, e6.join(' | '));
    await c6.close();
  }

  // ── v1.129: defeated foes ──────────────────────────────────────────────
  console.log('Defeated foes (v1.129)');
  {
    const c7 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const e7 = []; c7.on('weberror', e => e7.push(e.error().message));
    const dm7 = await openPair(c7);
    await setup(dm7, [
      { name: 'Lyra', type: 'player', initiative: 18, maxHP: 24, currentHP: 24, deathSavesEnabled: true },
      { name: 'Orc 1', initiative: 12, maxHP: 15, currentHP: 15 },
      { name: 'Orc 2', initiative: 12, maxHP: 15, currentHP: 15 },
      { name: 'Orc 3', initiative: 12, maxHP: 15, currentHP: 15 },
      { name: 'Bandit Captain', initiative: 15, maxHP: 65, currentHP: 65, deathSavesEnabled: true },
      { name: 'Wolf', initiative: 11, maxHP: 11, currentHP: 11 }
    ]);
    const disp7 = await openDisplay(c7, dm7);
    const rowCls = (n) => disp7.evaluate((n) => { const r = [...document.querySelectorAll('#tddList .tdd-row')].find(x => x.querySelector('.tdd-name').textContent === n); return r ? r.className : null; }, n);
    const hit = (n, amt) => dm7.evaluate(([n, amt]) => { const c = cbs.find(x => x.name === n); document.getElementById('dmg_' + c.id).value = String(amt); quickDmg(c.id, false); }, [n, amt]);
    t('Plain is the default: nothing new on the display', await dm7.evaluate(() => _tdS().defeatFx === 'plain'));
    await hit('Wolf', 20); await wait(dm7, 250);
    t('…a defeated wolf is struck through as before, no effect', /\bdead\b/.test(await rowCls('Wolf')) && !/dfx/.test(await rowCls('Wolf')), await rowCls('Wolf'));
    await dm7.evaluate(() => { const w = cbs.find(x => x.name === 'Wolf'); w.currentHP = 11; w.dead = false; render(); save(); tdSetSetting('defeatFx', 'skull'); }); await wait(dm7, 250);
    t('the choice reaches the display', (await dm7.evaluate(() => __sent.filter(m => m.k === 'state').at(-1).s.look.dfx)) === 'skull');
    await hit('Wolf', 20); await wait(dm7, 250);
    t('Skull: the effect plays as the wolf falls', /dfx dfx-skull/.test(await rowCls('Wolf')) && /dfx-go/.test(await rowCls('Wolf')), await rowCls('Wolf'));
    t('…its picture greys and the skull shows over it', await disp7.evaluate(() => {
      const r = [...document.querySelectorAll('#tddList .tdd-row')].find(x => x.querySelector('.tdd-name').textContent === 'Wolf');
      const img = r.querySelector('.tdd-img'); return /grayscale/.test(getComputedStyle(img).filter + getComputedStyle(img).animationName) || getComputedStyle(img).animationName === 'tdd-dfx-grey';
    }) && await disp7.evaluate(() => /svg/.test(getComputedStyle(document.querySelector('#tddList .tdd-row.dfx .tdd-dfx-mark')).backgroundImage)));
    await disp7.reload(); await disp7.waitForFunction(() => typeof _tdd !== 'undefined' && _tdd && _tdd.got, null, { timeout: 8000 }).catch(() => {}); await wait(disp7, 300);
    t('a display that reconnects shows the final look without playing it again', /dfx-skull/.test(await rowCls('Wolf')) && !/dfx-go/.test(await rowCls('Wolf')), await rowCls('Wolf'));

    // Death saves decide for a monster that makes them
    await hit('Bandit Captain', 80); await wait(dm7, 250);
    let st = await dm7.evaluate(() => __sent.filter(m => m.k === 'state').at(-1).s);
    let cap = st.rows.find(r => r.name === 'Bandit Captain');
    t('a monster making death saves is Down at 0 HP, not defeated', cap.hp && cap.hp.t === 'Down' && !cap.dead && !/dfx/.test(await rowCls('Bandit Captain')), JSON.stringify(cap));
    await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Bandit Captain'); toggleDS(c.id, 'failure', 0); toggleDS(c.id, 'failure', 1); }); await wait(dm7, 200);
    t('…still Down after two failures', !(await dm7.evaluate(() => __sent.filter(m => m.k === 'state').at(-1).s.rows.find(r => r.name === 'Bandit Captain').dead)));
    await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Bandit Captain'); toggleDS(c.id, 'failure', 2); }); await wait(dm7, 250);
    t('…and defeated, with the effect, at the third', /dfx-skull/.test(await rowCls('Bandit Captain')) && /dfx-go/.test(await rowCls('Bandit Captain')), await rowCls('Bandit Captain'));
    t('setting a death-saving monster\'s HP to 0 starts its saves rather than killing it', await dm7.evaluate(() => {
      const c = cbs.find(x => x.name === 'Bandit Captain'); c.dead = false; c.currentHP = 5; c.deathSaves = { success: 0, failure: 0 }; render();
      openHP(c.id, { stopPropagation() {} }); document.getElementById('hpVal').value = '0'; applyHP();
      return c.currentHP === 0 && !c.dead;
    }));

    // Party: never an effect
    await hit('Lyra', 99); await wait(dm7, 200);
    await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Lyra'); toggleDS(c.id, 'failure', 2); }); await wait(dm7, 250);
    t('the party never gets an effect, even when dead', !/dfx/.test(await rowCls('Lyra') || ''), await rowCls('Lyra'));

    // A horde sharing a row: each fall flashes its dot; the picture changes with the last
    const orcRow = () => disp7.evaluate(() => { const r = [...document.querySelectorAll('#tddList .tdd-row')].find(x => /^Orc/.test(x.querySelector('.tdd-name').textContent)); return r ? { cls: r.className, flash: [...r.querySelectorAll('.tdd-pip')].map(p => p.classList.contains('flash')), pips: [...r.querySelectorAll('.tdd-pip')].map(p => p.className.replace('tdd-pip ', '')) } : null; });
    await hit('Orc 2', 30); await wait(dm7, 250);
    let o = await orcRow();
    t('a horde member falls: its dot flashes as it turns', o && o.flash[1] === true && o.flash.filter(Boolean).length === 1 && !/dfx/.test(o.cls), JSON.stringify(o));
    await disp7.evaluate(() => { window.__dfx = []; document.addEventListener('animationstart', e => { const r = e.target.closest('.tdd-row'); if (r && e.target === r && e.animationName === 'tdd-dfx-row') window.__dfx.push(r.querySelector('.tdd-name').textContent); }, true); });
    await hit('Orc 1', 30); await wait(dm7, 150); await hit('Orc 3', 30); await wait(dm7, 250);
    o = await orcRow();
    t('…and with the last one, the shared picture gets the effect', o && /dfx-skull/.test(o.cls) && /dfx-go/.test(o.cls), JSON.stringify(o));
    // Each effect plays once (v1.136): rows above it changing, or the turn moving on, never replay it
    await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Bandit Captain'); c.currentHP = 30; c.deathSaves = { success: 0, failure: 0 }; render(); save(); }); await wait(dm7, 300);
    await dm7.evaluate(() => nextTurn()); await wait(dm7, 300);
    let plays = await disp7.evaluate(() => window.__dfx.slice());
    t('a row above changing while the effect plays doesn\'t restart it', plays.filter(n => /^Orc/.test(n)).length === 1, JSON.stringify(plays));
    await wait(dm7, 2100);
    o = await orcRow();
    t('…once it has played, the row keeps the final look without the effect class', o && /dfx-skull/.test(o.cls) && !/dfx-go/.test(o.cls), JSON.stringify(o));
    await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Bandit Captain'); c.currentHP = 20; render(); save(); nextTurn(); }); await wait(dm7, 400);
    plays = await disp7.evaluate(() => window.__dfx.slice());
    t('…and later changes, such as another turn, never play it again', plays.filter(n => /^Orc/.test(n)).length === 1, JSON.stringify(plays));

    // Hide defeated: the row stays long enough to play, then goes
    await dm7.evaluate(() => { const w = cbs.find(x => x.name === 'Wolf'); w.currentHP = 11; w.dead = false; render(); save(); tdSetSetting('defeatFx', 'blood'); if (!hideDead) toggleHideDead(); }); await wait(dm7, 300);
    await hit('Wolf', 20); await wait(dm7, 300);
    t('Hide defeated on: the wolf stays a moment for the effect (Blood drip)', /dfx-blood/.test(await rowCls('Wolf') || '') && /dfx-go/.test(await rowCls('Wolf') || ''), await rowCls('Wolf'));
    await wait(dm7, 2000);
    t('…then leaves the display', (await rowCls('Wolf')) === null);
    await dm7.evaluate(() => { if (hideDead) toggleHideDead(); }); await wait(dm7, 200);
    await disp7.emulateMedia({ reducedMotion: 'reduce' }); await wait(disp7, 50);
    await dm7.evaluate(() => { const w = cbs.find(x => x.name === 'Wolf'); w.currentHP = 11; w.dead = false; render(); save(); tdSetSetting('defeatFx', 'paw'); }); await wait(dm7, 250);
    await hit('Wolf', 20); await wait(dm7, 250);
    t('reduced motion: straight to the final look (Paw stamp)', /dfx-paw/.test(await rowCls('Wolf')) && await disp7.evaluate(() => {
      const r = [...document.querySelectorAll('#tddList .tdd-row')].find(x => x.querySelector('.tdd-name').textContent === 'Wolf');
      return getComputedStyle(r.querySelector('.tdd-dfx-mark')).animationName === 'none'; }));
    await disp7.emulateMedia({ reducedMotion: 'no-preference' });
    await dm7.evaluate(() => { const w = cbs.find(x => x.name === 'Wolf'); w.currentHP = 5; w.dead = false; render(); save(); }); await wait(dm7, 250);
    t('healed back up (or undone), the picture is itself again', !/dfx/.test(await rowCls('Wolf')), await rowCls('Wolf'));

    // Your own cards (v1.131, v1.132): a choice of their own, the final look, no animation, never the party
    const AV7 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await hit('Wolf', 20); await wait(dm7, 200);
    const card = (n) => dm7.evaluate((n) => { const c = cbs.find(x => x.name === n); const el = document.querySelector('.cb[data-id="' + c.id + '"]');
      return el ? { card: el.classList.contains('dfx-card'), wrap: (el.querySelector('.cb-dfx') || {}).className || '', chip: el.querySelector('.cb-dfx .cb-avatar-foe') ? el.querySelector('.cb-dfx .cb-avatar-foe').textContent : '',
        pic: !!el.querySelector('.cb-dfx .cb-avatar:not(.cb-avatar-chip)'), mark: !!el.querySelector('.cb-dfx .tdd-dfx-mark'),
        anim: el.querySelector('.cb-dfx .tdd-dfx-mark') ? getComputedStyle(el.querySelector('.cb-dfx .tdd-dfx-mark')).animationName : 'none' } : null; }, n);
    let cd = await card('Wolf');
    t('your cards have their own choice: Plain to start, whatever the display shows', (await dm7.evaluate(() => cardDfx)) === 'plain' && !cd.card && !cd.mark, JSON.stringify(cd));
    await dm7.evaluate(() => { toggleMoreMenu(); }); await wait(dm7, 100);
    t('More ▸ ☠ Defeated monsters says Plain', /Defeated monsters: Plain/.test(await dm7.locator('#mDfxItem').innerText()));
    await dm7.evaluate(() => { closeMoreMenu(); openCardDfxChooser(); }); await wait(dm7, 150);
    t('…and offers five choices', (await dm7.locator('#mtzModalBg [data-action="setCardDfxChoice"]').count()) === 5);
    await dm7.evaluate(() => document.querySelector('#mtzModalBg [data-action="setCardDfxChoice"][data-mode="skull"]').click()); await wait(dm7, 200);
    cd = await card('Wolf');
    t('Skull on your cards: a monster with no picture gets a lettered icon carrying the mark', cd.card && /dfx-skull/.test(cd.wrap) && cd.chip === 'W' && cd.mark, JSON.stringify(cd));
    t('…with no animation, and remembered', cd.anim === 'none' && await dm7.evaluate(() => localStorage.getItem('enc_dfx_cards') === 'skull'));
    await dm7.evaluate((av) => { const c = cbs.find(x => x.name === 'Wolf'); c.avatar = av; render(); }, AV7); await wait(dm7, 100);
    cd = await card('Wolf');
    t('…one with a picture gets it on the picture', cd.pic && cd.mark && !cd.chip, JSON.stringify(cd));
    cd = await card('Lyra');
    t('the party\'s cards never get it', !cd.card && !cd.mark, JSON.stringify(cd));
    // v1.133: the mark plays once on your card as the monster falls
    await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Wolf'); c.currentHP = 11; c.dead = false; render(); save(); }); await wait(dm7, 100);
    await hit('Wolf', 20); await wait(dm7, 150);
    const going = () => dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Wolf'); const el = document.querySelector('.cb[data-id="' + c.id + '"]');
      const w = el.querySelector('.cb-dfx'); return { go: !!w && w.classList.contains('dfx-go'), card: el.classList.contains('dfx-going'), anim: w ? getComputedStyle(w.querySelector('.tdd-dfx-mark')).animationName : '' }; });
    let gg = await going();
    t('your card: the mark plays as the monster falls', gg.go && gg.card && gg.anim === 'tdd-dfx-pop', JSON.stringify(gg));
    await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Wolf'); document.querySelector('.cb[data-id="' + c.id + '"] .cb-dfx')._keep = 1; render(); render(); });
    t('…and renders during it don\'t restart it', await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Wolf'); return document.querySelector('.cb[data-id="' + c.id + '"] .cb-dfx')._keep === 1; }));
    await dm7.reload(); await wait(dm7, 700);
    t('after a reload a defeated card shows the look without playing it', await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Wolf'); const w = document.querySelector('.cb[data-id="' + c.id + '"] .cb-dfx'); return !!w && !w.classList.contains('dfx-go'); }));
    await dm7.evaluate(() => { window.__sent = []; const orig = _tdPost; _tdPost = function (m) { window.__sent.push(JSON.parse(JSON.stringify(m))); return orig(m); }; });
    await dm7.evaluate(() => setCardDfx('plain')); await wait(dm7, 100);
    cd = await card('Wolf');
    t('Plain leaves your cards as they were', !cd.card && !cd.mark, JSON.stringify(cd));
    await dm7.evaluate(() => { const c = cbs.find(x => x.name === 'Wolf'); delete c.avatar; c.currentHP = 11; c.dead = false; render(); save(); }); await wait(dm7, 200);

    // A boss falls: "Defeated!" across the display
    await wait(dm7, 3600);                     // the bandit captain's moment (a boss by its death saves) is over
    await dm7.evaluate(() => { window.__sent = []; });
    await dm7.evaluate(({ MK }) => { const mk = eval(MK);
      cbs.push(mk({ name: 'Adult Red Dragon', initiative: 21, maxHP: 256, currentHP: 256, legendaryMax: 3, td: { alias: 'Great wyrm' } }));
      cbs.push(mk({ name: 'Ogre', initiative: 8, maxHP: 59, currentHP: 59 }));
      cbs.forEach(c => ensureCbDefaults(c)); sortInit(true); render(); save(); }, { MK }); await wait(dm7, 250);
    const sentText = () => dm7.evaluate(() => JSON.stringify(__sent));
    t('nothing about a boss is sent before it falls', !/"fell"|"boss"/.test(await sentText()) && (await sentText()).length > 2, (await sentText()).slice(0, 300));
    const fellUp = () => disp7.evaluate(() => { const el = document.getElementById('tddFell'); return { up: !el.hidden && el.classList.contains('on'), text: el.textContent, cls: (el.querySelector('.tdd-fell-pic') || {}).className || '' }; });
    await hit('Adult Red Dragon', 300); await wait(dm7, 300);
    let fu = await fellUp();
    t('a monster with legendary actions falls: "Defeated!" across the display, under its alias', fu.up && /Great wyrm/.test(fu.text) && /Defeated!/.test(fu.text) && !/Red Dragon/.test(fu.text), JSON.stringify(fu));
    t('…its picture takes the chosen effect (Paw stamp)', /dfx-paw/.test(fu.cls) && /dfx-go/.test(fu.cls), fu.cls);
    t('…and the real name is never sent', !/Adult Red Dragon/.test(await sentText()));
    await wait(dm7, 3800);
    t('it goes after a few seconds, and leaves the summary', !(await fellUp()).up && !(await dm7.evaluate(() => __sent.filter(m => m.k === 'state').at(-1).s.fell)));
    await hit('Ogre', 99); await wait(dm7, 300);
    t('an ordinary monster gets no big moment', !(await fellUp()).up);
    await dm7.evaluate(() => { const o = cbs.find(x => x.name === 'Ogre'); o.currentHP = 59; o.dead = false; render(); save(); tdOpenPop(o.id, document.querySelector('.td-chip[data-id="' + o.id + '"]')); }); await wait(dm7, 200);
    t('the card\'s 📺 chip offers 👑 Mark as a boss', /Mark as a boss/.test(await dm7.locator('#tdPop').innerText()));
    await dm7.evaluate(() => document.querySelector('#tdPop [data-action="tdBossOn"]').click()); await wait(dm7, 200);
    t('…and then shows it marked, with 👑 by the name on its card too (v1.137)', /Boss \(click to unmark\)/.test(await dm7.locator('#tdPop').innerText()) &&
      await dm7.evaluate(() => { const o = cbs.find(x => x.name === 'Ogre'); return o.boss === true && !!document.querySelector('.cb[data-id="' + o.id + '"] .boss-badge'); }));
    await dm7.evaluate(() => tdClosePop());
    await hit('Ogre', 99); await wait(dm7, 300);
    t('a monster marked as a boss on its card gets the moment', (await fellUp()).up && /Ogre/.test((await fellUp()).text));
    t('a monster given death saves (☠ DS) counts as a boss without marking', await dm7.evaluate(() => _tdIsBoss(cbs.find(x => x.name === 'Bandit Captain')) && !_tdIsBoss(cbs.find(x => x.name === 'Wolf'))));
    await wait(dm7, 3800);
    await dm7.evaluate(() => { const o = cbs.find(x => x.name === 'Ogre'); o.currentHP = 59; o.dead = false; render(); save(); tdSetSetting('bossFx', false); }); await wait(dm7, 300);
    await hit('Ogre', 99); await wait(dm7, 300);
    t('with the big moment unticked, bosses fall like the rest', !(await fellUp()).up && /dfx-paw/.test(await rowCls('Ogre')));
    await dm7.evaluate(() => { const o = cbs.find(x => x.name === 'Ogre'); o.currentHP = 59; o.dead = false; render(); save(); tdSetSetting('bossFx', true); tdEdit(o.id, { off: true }); }); await wait(dm7, 300);
    await hit('Ogre', 99); await wait(dm7, 300);
    t('a hidden boss gets no moment', !(await fellUp()).up);
    await dm7.evaluate(() => { const o = cbs.find(x => x.name === 'Ogre'); o.currentHP = 59; o.dead = false; tdEdit(o.id, { off: false }); render(); save(); }); await wait(dm7, 300);
    await hit('Ogre', 99); await wait(dm7, 150);
    await disp7.reload(); await disp7.waitForFunction(() => typeof _tdd !== 'undefined' && _tdd && _tdd.got, null, { timeout: 8000 }).catch(() => {}); await wait(disp7, 300);
    t('a display that connects during the moment doesn\'t play it', !(await fellUp()).up);
    t('no page errors', e7.length === 0, e7.join(' | '));
    await c7.close();
  }

  // ── v1.133: folding panel sections; high contrast by day ───────────────
  console.log('Panel sections and high contrast (v1.133)');
  {
    const c8 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const e8 = []; c8.on('weberror', e => e8.push(e.error().message));
    const dm8 = await openPair(c8);
    await setup(dm8, SCENE);
    const disp8 = await openDisplay(c8, dm8);
    await dm8.evaluate(() => tdOpenPanel()); await wait(dm8, 150);
    const secs = () => dm8.evaluate(() => Object.fromEntries([...document.querySelectorAll('#tdModal details.td-sec')].map(d => [d.dataset.sec, d.open])));
    let st = await secs();
    t('seven sections, only Creatures open to start', Object.keys(st).length === 7 && st.creatures && Object.entries(st).filter(([k, v]) => v).length === 1, JSON.stringify(st));
    t('a folded heading shows where it stands', /Monsters: Status · Party: Exact/.test(await dm8.locator('#tdSumSees').textContent()) && /1 hidden · 2 under another name/.test(await dm8.locator('#tdSumCreatures').textContent()),
      (await dm8.locator('#tdSumSees').textContent()) + ' | ' + (await dm8.locator('#tdSumCreatures').textContent()));
    // v1.136: Effects (announcement, defeated foes, boss moment) and Text and contrast (size, font, contrast)
    const parts = await dm8.evaluate(() => { const has = (sec, sel) => !!document.querySelector(`#tdModal details.td-sec[data-sec="${sec}"] ${sel}`);
      return { fx: has('fx', '[data-set="announce"]') && has('fx', '[data-set="defeatFx"]') && !has('fx', '[data-set="font"]'),
               look: has('look', '#tdSize') && has('look', '[data-set="font"]') && has('look', '[data-on-change="tdCheck"][data-set="contrast"], input[data-set="contrast"]') && !has('look', '[data-set="defeatFx"]'),
               titles: [...document.querySelectorAll('#tdModal .td-sec-t')].map(x => x.textContent).join(' | '), fxSum: document.getElementById('tdSumFx').textContent, lookSum: document.getElementById('tdSumLook').textContent }; });
    t('Effects holds the announcement and defeat effects; Text and contrast holds size, font and contrast; each heading sums up its own', parts.fx && parts.look && /Effects \| Text and contrast$/.test(parts.titles) &&
      /^Announcement: Animated · Defeated foes: /.test(parts.fxSum) && !/Defeated/.test(parts.lookSum) && /^Auto-fit/.test(parts.lookSum), JSON.stringify(parts));
    await dm8.click('#tdModal details.td-sec[data-sec="look"] > summary'); await wait(dm8, 100);
    await dm8.evaluate(() => tdClosePanel()); await wait(dm8, 50); await dm8.evaluate(() => tdOpenPanel()); await wait(dm8, 150);
    st = await secs();
    t('open sections are remembered', st.look && st.creatures && !st.curtain, JSON.stringify(st));
    await dm8.click('#tdSecsAll'); await wait(dm8, 100);
    t('Open all opens them all, and the button becomes Close all', Object.values(await secs()).every(Boolean) && /Close all/.test(await dm8.locator('#tdSecsAll').innerText()));
    await dm8.click('#tdSecsAll'); await wait(dm8, 100);
    t('…Close all folds them all', Object.values(await secs()).every(v => !v));
    await dm8.evaluate(() => { tdClosePanel(); tdOpenPanel('spot'); }); await wait(dm8, 150);
    t('Spotlight settings… opens the Spotlight section', (await secs()).spot);
    await dm8.evaluate(() => { tdClosePanel(); tdOpenPanel(cbs.find(x => x.name === 'Lyra').id); }); await wait(dm8, 150);
    t('More settings… on a 📺 chip opens Creatures at that creature', (await secs()).creatures);
    // high contrast follows the theme
    await dm8.evaluate(() => { tdClosePanel(); tdSetSetting('contrast', true); }); await wait(dm8, 250);
    const bg = () => disp8.evaluate(() => getComputedStyle(document.getElementById('tdRoot')).backgroundColor);
    if (await dm8.evaluate(() => document.documentElement.getAttribute('data-theme') === 'light')) { await dm8.evaluate(() => toggleTheme()); await wait(dm8, 300); }
    const darkBg = await bg();
    await dm8.evaluate(() => toggleTheme()); await wait(dm8, 300);
    const lightBg = await bg();
    t('high contrast: white on black by night, black on white by day', darkBg === 'rgb(0, 0, 0)' && lightBg === 'rgb(255, 255, 255)', darkBg + ' / ' + lightBg);
    t('…and Day\'s health colours are readable (dark on white)', await disp8.evaluate(() => {
      const r = [...document.querySelectorAll('#tddList .tdd-hp-t')].find(x => /\/ 24/.test(x.textContent)); const c = getComputedStyle(r).color.match(/\d+/g).map(Number); return c[0] + c[1] + c[2] < 300; }));
    t('no page errors', e8.length === 0, e8.join(' | '));
    await c8.close();
  }

  // ── v1.134: floating table controls; high contrast on the DM's screen ──
  console.log('Bring to front and turn off (v1.139), off when the window closes (v1.140)');
  {
    const c10 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const e10 = []; c10.on('weberror', e => e10.push(e.error().message));
    const dm10 = await openPair(c10);
    await setup(dm10, SCENE);
    const disp10 = await openDisplay(c10, dm10);
    const dk = () => dm10.evaluate(() => ({ shown: !document.getElementById('tdDock').hidden, state: document.getElementById('tdDockState').textContent, off: !document.getElementById('tdDockOff').hidden,
      chips: document.querySelectorAll('.td-chip').length, live: _tdLive, float: !document.getElementById('tdFloat').hidden }));
    t('the toolbar group has ⚙ for the settings', await dm10.evaluate(() => { document.getElementById('tdDockPanel').click(); const on = document.getElementById('tdModal').classList.contains('on'); tdClosePanel(); return on; }));
    await disp10.evaluate(() => { window.__mark = 'still here'; });
    const pages0 = c10.pages().length;
    await dm10.click('#tdDockFront'); await wait(dm10, 400);
    t('📺 Live brings the same display window forward: no second window, no reload', c10.pages().length === pages0 && await disp10.evaluate(() => window.__mark) === 'still here' && (await dk()).state === 'Live');
    t('…and ⏻ Off stays out of the way while the display is open', !(await dk()).off);
    await disp10.close(); await wait(dm10, 400);
    let k = await dk();
    t('closing the display window: for a moment the toolbar says Closed and offers ⏻ Off', k.shown && k.state === 'Closed' && k.off && k.chips > 0, JSON.stringify(k));
    const [again0] = await Promise.all([c10.waitForEvent('page'), dm10.click('#tdDockFront')]);
    await again0.waitForLoadState(); await wait(dm10, 3400);
    t('📺 Closed opens the display window straight back, and it stays on', (await dk()).state === 'Live' && (await dk()).live && /Lyra/.test(await txt(again0)));
    // v1.140: closing the last display window turns it all off by itself
    await again0.close(); await wait(dm10, 3500);
    k = await dk();
    t('…left closed, the table display turns off by itself: no chips, toolbar group or table controls', !k.shown && !k.live && k.chips === 0 && !k.float, JSON.stringify(k));
    await dm10.evaluate(() => tdOpenPanel()); await wait(dm10, 150);
    t('…and the panel says the window was closed', /window was closed/.test(await dm10.locator('#tdStatus').innerText()));
    const [again] = await Promise.all([c10.waitForEvent('page'), dm10.click('#tdOpenBtn')]);
    await again.waitForLoadState(); await wait(dm10, 600);
    await dm10.evaluate(() => tdClosePanel());
    k = await dk();
    t('Open display window pops the chips and toolbar back in', k.live && k.shown && k.chips > 0 && k.state === 'Live' && /Lyra/.test(await txt(again)), JSON.stringify(k));
    await again.reload(); await again.waitForFunction(() => typeof _tdd !== 'undefined' && _tdd && _tdd.got, null, { timeout: 8000 }).catch(() => {}); await wait(dm10, 3500);
    t('a display window that only reloads carries on: it stays on', (await dk()).live && (await dk()).chips > 0 && /Lyra/.test(await txt(again)));
    await dm10.evaluate(() => { tdFloatSet(true); tdSetBanner('Rocks fall'); tdOpenPanel(); }); await wait(dm10, 200);
    t('the panel offers ⏻ Turn off while it is on', await dm10.locator('#tdOffBtn').isVisible());
    const closed = again.waitForEvent('close', { timeout: 4000 }).then(() => true).catch(() => false);
    await dm10.click('#tdOffBtn'); await wait(dm10, 400);
    k = await dk();
    t('⏻ Turn off closes the display window', await closed);
    t('…and the 📺 chips, the toolbar group and the table controls go', !k.shown && k.chips === 0 && !k.live && !k.float, JSON.stringify(k));
    t('…the panel says it is off, and offers Open display window again', /Off\./.test(await dm10.locator('#tdStatus').innerText()) && !(await dm10.locator('#tdOffBtn').isVisible()) && /Open display window/.test(await dm10.locator('#tdOpenBtn').innerText()));
    t('…settings and creature choices are kept; the banner ends', await dm10.evaluate(() => _tdS().foes === 'status' && cbs.some(c => c.td && c.td.alias) && _tdBanner === ''));
    // A display opened by hand says hello: it doesn't switch things back on
    const hand = await c10.newPage(); await hand.goto(url + '#table-display'); await wait(hand, 900);
    t('a display opening by itself doesn\'t turn it back on', !(await dk()).live && !(await dk()).shown);
    const [back] = await Promise.all([c10.waitForEvent('page'), dm10.click('#tdOpenBtn')]);
    await back.waitForLoadState(); await wait(dm10, 600);
    k = await dk();
    t('Open display window turns it all back on', k.live && k.shown && k.chips > 0 && /Lyra/.test(await txt(back)), JSON.stringify(k));
    t('…and the hand-opened display follows the fight again too', /Lyra/.test(await txt(hand)));
    await dm10.evaluate(() => tdTurnOff()); await wait(hand, 600);
    t('a display opened by hand, which can\'t close itself, says it is off', /The table display is off/.test(await hand.evaluate(() => document.getElementById('tddCover').hidden ? '' : document.getElementById('tddCover').innerText)));
    t('…and the fight comes back when the display is opened again', await (async () => {
      const [w2] = await Promise.all([c10.waitForEvent('page'), dm10.evaluate(() => tdOpenWindow())]); await w2.waitForLoadState(); await wait(dm10, 700);
      return /Lyra/.test(await txt(hand)) && await hand.evaluate(() => document.getElementById('tddCover').hidden); })());
    t('no page errors', e10.length === 0, e10.join(' | '));
    await c10.close();
  }

  console.log("The players' view (v1.141)");
  {
    const c11 = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const e11 = []; c11.on('weberror', e => e11.push(e.error().message));
    const dm11 = await openPair(c11);
    await setup(dm11, SCENE);
    t('no 👁 pill before a display is open', await dm11.evaluate(() => document.getElementById('tdView').hidden));
    const disp11 = await openDisplay(c11, dm11);
    await disp11.setViewportSize({ width: 1600, height: 900 }); await wait(dm11, 600);
    const vs = () => dm11.evaluate(() => { const v = document.getElementById('tdView'), b = document.getElementById('tdViewBox').getBoundingClientRect(), p = document.getElementById('tdViewPill');
      return { shown: !v.hidden, open: v.dataset.open, pill: getComputedStyle(p).display !== 'none', frame: !!document.getElementById('tdViewFrame'), w: Math.round(b.width), h: Math.round(b.height),
               displays: _tdDisplays.size, state: document.getElementById('tdDockState').textContent, size: document.getElementById('tdViewSizeBtn').textContent }; });
    let v = await vs();
    t('with the display open, a 👁 Players\' view pill appears, folded, with no frame yet', v.shown && v.open === 'min' && v.pill && !v.frame, JSON.stringify(v));
    await dm11.click('#tdViewPill'); await wait(dm11, 2000);
    const pv = () => dm11.frames().find(f => /#table-display-preview$/.test(f.url()));
    const pvText = async () => { const f = pv(); return f ? await f.evaluate(() => { const r = document.getElementById('tdRoot'); return r ? r.innerText.replace(/\s+/g, ' ') : ''; }) : ''; };
    v = await vs();
    let tx = await pvText();
    t('opened, it shows the display itself: the same names, the alias, the hidden creature left out', v.frame && /Lyra/.test(tx) && /Old woman/.test(tx) && !/Green Hag/.test(tx) && !/Ogre/.test(tx) &&
      await pv().evaluate(() => document.getElementById('tddList').innerText) === await disp11.evaluate(() => document.getElementById('tddList').innerText), tx.slice(0, 200));
    t('…in the shape of the display window (16:9 here), medium size', Math.abs(v.w / v.h - 16 / 9) < 0.03 && v.w === 384 && v.size === 'M', JSON.stringify(v));
    t('…and it never counts as a display', v.displays === 1 && v.state === 'Live', JSON.stringify(v));
    t('the preview has no keys of its own and no hint', await pv().evaluate(() => !document.getElementById('tddHint') && document.getElementById('tdRoot').classList.contains('tdd-preview')));
    await dm11.evaluate(() => { const c = cbs.find(x => x.name === 'Lyra'); c.currentHP = 10; render(); save(); tdToggleCurtain(); }); await wait(dm11, 500);
    t('it follows live: the curtain shows in the preview too', await pv().evaluate(() => !document.getElementById('tddCover').hidden && /Prepare/.test(document.getElementById('tddCover').innerText)));
    await dm11.evaluate(() => tdToggleCurtain()); await wait(dm11, 400);
    t('…and changes such as damage', /Lyra 10 \/ 24/.test(await pvText()), await pvText());
    await disp11.setViewportSize({ width: 1000, height: 1000 }); await wait(dm11, 800);
    v = await vs();
    t('a square display window makes a square preview', Math.abs(v.w - v.h) <= 2, JSON.stringify(v));
    await disp11.setViewportSize({ width: 1600, height: 900 }); await wait(dm11, 800);
    await dm11.click('#tdViewSizeBtn'); await wait(dm11, 150); const vL = await vs();
    await dm11.click('#tdViewSizeBtn'); await wait(dm11, 150); const vS = await vs();
    await dm11.click('#tdViewSizeBtn'); await wait(dm11, 150); const vM = await vs();
    t('the size button goes Large, Small, then Medium', vL.size === 'L' && vL.w === 544 && vS.size === 'S' && vS.w === 256 && vM.size === 'M' && vM.w === 384, JSON.stringify([vL, vS, vM].map(x => x.size + x.w)));
    await dm11.evaluate(() => tdFloatSet(true)); await wait(dm11, 250);
    t('the table controls sit below it in the corner, without overlapping', await dm11.evaluate(() => {
      const a = document.getElementById('tdView').getBoundingClientRect(), b = document.getElementById('tdFloat').getBoundingClientRect();
      return b.top >= a.bottom && b.bottom <= innerHeight; }));
    await dm11.click('#tdView [data-action="tdViewMin"]'); await wait(dm11, 200);
    v = await vs();
    t('— folds it back to the pill, and the frame goes', v.open === 'min' && v.pill && !v.frame, JSON.stringify(v));
    await dm11.evaluate(() => document.activeElement && document.activeElement.blur());
    await dm11.keyboard.press('v'); await wait(dm11, 1500);
    t('V opens it again', (await vs()).open === '1' && (await vs()).frame && /Lyra/.test(await pvText()));
    await dm11.reload(); await wait(dm11, 900); await wait(dm11, 1500);
    t('open is remembered across a reload of the tracker', (await vs()).open === '1' && (await vs()).frame && /Lyra/.test(await pvText()));
    await disp11.close(); await wait(dm11, 3600);
    v = await vs();
    t('with the display window closed, it still turns off by itself: the preview doesn\'t keep it on', !v.shown && !v.frame && !(await dm11.evaluate(() => _tdLive)), JSON.stringify(v));
    t('no page errors', e11.length === 0, e11.join(' | '));
    await c11.close();
  }

  console.log('Floating table controls, high contrast for the DM (v1.134)');
  {
    const c9 = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const e9 = []; c9.on('weberror', e => e9.push(e.error().message));
    const dm9 = await openPair(c9);
    await setup(dm9, SCENE);
    t('no floater before a display is open', await dm9.evaluate(() => document.getElementById('tdFloat').hidden));
    const disp9 = await openDisplay(c9, dm9);
    t('…and still closed until asked for', await dm9.evaluate(() => document.getElementById('tdFloat').hidden && !document.getElementById('tdDockFloat').hidden));
    await dm9.click('#tdDockFloat'); await wait(dm9, 150);
    const fl = () => dm9.evaluate(() => { const f = document.getElementById('tdFloat'); return { open: !f.hidden, text: f.innerText.replace(/\s+/g, ' ') }; });
    let f = await fl();
    t('the toolbar\'s 🎛 opens the table controls', f.open && /Table controls/.test(f.text) && /monster health/i.test(f.text) && /on the table now/i.test(f.text), f.text.slice(0, 200));
    t('every creature on the table is listed, with what players see', /Green Hag/.test(f.text) && /“Old woman”/.test(f.text) && /Ogre Ambusher hidden/.test(f.text), f.text);
    const row = (n) => `#tdfList .tdf-cr:has(.tdf-nm[title="${n}"])`;
    await dm9.click(row('Goblin 2') + ' [data-action="tdVis"]'); await wait(dm9, 250);
    t('📺 in a row hides that creature from the table', await dm9.evaluate(() => _tdOff(cbs.find(x => x.name === 'Goblin 2'))) && /2 of 2 standing/.test(await txt(disp9)), await txt(disp9));
    await dm9.click(row('Green Hag') + ' [data-action="tdName"]'); await wait(dm9, 250);
    t('Name reveals the real name', /Green Hag/.test(await txt(disp9)));
    t('…and the box stays open, with focus kept on that button', (await fl()).open && await dm9.evaluate(() => document.activeElement && document.activeElement.dataset.action === 'tdName'));
    await dm9.click(row('Lyra') + ' [data-action="tdAcShow"]'); await wait(dm9, 250);
    t('AC shows the AC', /AC 17/.test(await rowText(disp9, 'Lyra') || ''), await rowText(disp9, 'Lyra'));
    await dm9.click('#tdfHealth [data-val="exact"]'); await wait(dm9, 250);
    t('monster health switches from the box', await dm9.evaluate(() => _tdS().foes === 'exact') && /Green Hag 82 \/ 82/.test(await txt(disp9)));
    await dm9.fill('#tdfBannerIn', 'The ceiling is coming down!'); await dm9.press('#tdfBannerIn', 'Enter'); await wait(dm9, 250);
    t('the banner box shows a banner on Enter, and Clear appears', /The ceiling is coming down!/.test(await txt(disp9)) && await dm9.evaluate(() => !document.getElementById('tdfBannerClear').hidden));
    await dm9.click('#tdfBannerClear'); await wait(dm9, 200);
    t('…and clears it', !/The ceiling/.test(await txt(disp9)));
    await dm9.click('#tdfToggles [data-action="tdCurtain"]'); await wait(dm9, 250);
    t('🎭 Curtain from the box', await disp9.evaluate(() => !document.getElementById('tddCover').hidden) && /Curtain up/.test(await dm9.locator('#tdfToggles').innerText()));
    await dm9.click('#tdfToggles [data-action="tdCurtain"]'); await wait(dm9, 200);
    await dm9.evaluate(() => tdSetSetting('firstTurn', true)); await wait(dm9, 200);
    t('a foe waiting for its first turn gets ⏳ Show it now', await dm9.locator(row('Goblin 1') + ' [data-action="tdEarly"]').count() === 1);
    await dm9.click(row('Goblin 1') + ' [data-action="tdEarly"]'); await wait(dm9, 200);
    t('…which brings it in', /Goblin/.test(await txt(disp9)));
    await dm9.evaluate(() => tdSetSetting('firstTurn', false));
    t('no spotlight pictures: the box says where to add them', /No pictures for this encounter/.test((await fl()).text));
    // Short screens: in its corner the box stays below the toolbar and scrolls inside
    for (const [w, h] of [[1024, 600], [390, 844], [360, 640]]) {
      await dm9.setViewportSize({ width: w, height: h }); await wait(dm9, 200);
      const fit = await dm9.evaluate(() => {
        const hit = (el) => { if (!el || !el.offsetParent) return false; el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }); const q = el.getBoundingClientRect(); const x = document.elementFromPoint((q.left + q.right) / 2, (q.top + q.bottom) / 2); return !!x && el.contains(x); };
        const f = document.getElementById('tdFloat').getBoundingClientRect();
        const dock = [...document.querySelectorAll('#tdDock .td-dock-btn')].filter(b => !b.hidden);
        // on phones the toolbar is a sideways-scrolling row: each button is scrolled into view first
        return { dock: dock.every(hit), inside: f.top >= 0 && f.bottom <= innerHeight + 1 && f.right <= innerWidth + 1, close: hit(document.querySelector('#tdFloat [data-action="tdFloatClose"]')) };
      });
      t(`${w}×${h}: the box leaves the toolbar (🎛, Hold, Curtain) reachable and stays on screen`, fit.dock && fit.inside && fit.close, JSON.stringify(fit));
    }
    await dm9.setViewportSize({ width: 1400, height: 900 }); await wait(dm9, 150);
    // T toggles it; open/closed is remembered
    await dm9.evaluate(() => document.activeElement && document.activeElement.blur());
    await dm9.keyboard.press('t'); await wait(dm9, 150);
    t('T closes the box', !(await fl()).open);
    await dm9.keyboard.press('t'); await wait(dm9, 150);
    t('…and opens it again', (await fl()).open);
    await dm9.reload(); await wait(dm9, 700);
    await dm9.evaluate(() => tdOpenWindow()); await wait(dm9, 700);
    t('open is remembered across a reload', (await fl()).open);
    // — folds it to a pill, like the notes box (v1.136)
    await dm9.click('#tdFloat [data-action="tdFloatMin"]'); await wait(dm9, 150);
    const pst = () => dm9.evaluate(() => { const f = document.getElementById('tdFloat'), p = document.getElementById('tdFloatPill'), r = p.getBoundingClientRect();
      return { state: f.dataset.open, shown: !f.hidden, panel: getComputedStyle(document.getElementById('tdFloatPanel')).display, pill: getComputedStyle(p).display !== 'none' && r.width > 0, text: p.textContent, title: p.title,
               focus: document.activeElement === p, dock: document.getElementById('tdDockFloat').getAttribute('aria-pressed'), x: Math.round(r.left), y: Math.round(r.top), exp: p.getAttribute('aria-expanded') }; });
    let ps = await pst();
    t('— folds the box to a 🎛 Table pill, keeps focus on it, and the 🎛 button reads not pressed', ps.state === 'min' && ps.shown && ps.panel === 'none' && ps.pill && /🎛 Table/.test(ps.text) && ps.focus && ps.dock === 'false' && ps.exp === 'false', JSON.stringify(ps));
    await dm9.click('#tdDockCurtain'); await dm9.evaluate(() => tdSetBanner('The secret door opens')); await wait(dm9, 200);
    ps = await pst();
    t('the pill says what the table shows besides the fight (Curtain up, Banner), never the banner\'s words', /Curtain up/.test(ps.text) && /Banner/.test(ps.text) && !/secret door/.test(ps.text + ps.title) && /Curtain up, Banner/.test(ps.title), JSON.stringify(ps));
    await dm9.click('#tdDockCurtain'); await dm9.evaluate(() => tdSetBanner('')); await wait(dm9, 200);
    t('…and goes quiet again when they are cleared', !/Curtain|Banner/.test((await pst()).text));
    await dm9.reload(); await wait(dm9, 700);
    await dm9.evaluate(() => tdOpenWindow()); await wait(dm9, 700);
    ps = await pst();
    t('folded is remembered across a reload', ps.state === 'min' && ps.shown && ps.pill, JSON.stringify(ps));
    // the pill drags; a drag doesn't open it, a plain click does
    const p0 = await pst();
    await dm9.mouse.move(p0.x + 20, p0.y + 12); await dm9.mouse.down(); await dm9.mouse.move(p0.x - 200, p0.y - 150, { steps: 6 }); await dm9.mouse.up(); await wait(dm9, 150);
    ps = await pst();
    t('the pill can be dragged aside, and the drag does not open the box', ps.state === 'min' && Math.abs(ps.x - (p0.x - 220)) < 6 && Math.abs(ps.y - (p0.y - 162)) < 6 && !!(await dm9.evaluate(() => localStorage.getItem(STORAGE_NS + 'enc_tdfloat_pos') || localStorage.getItem('enc_tdfloat_pos'))), JSON.stringify({ p0, ps }));
    await dm9.click('#tdFloatPill'); await wait(dm9, 200);
    ps = await pst();
    const pf = await dm9.evaluate(() => document.getElementById('tdFloat').contains(document.activeElement) && document.activeElement.closest('.tdf-body') !== null);
    t('a click on the pill opens the box again, focus inside it', ps.state === '1' && ps.panel === 'flex' && ps.dock === 'true' && ps.exp === 'true' && pf, JSON.stringify(ps));
    await dm9.click('#tdFloat [data-action="tdFloatHome"]'); await dm9.click('#tdFloat [data-action="tdFloatMin"]'); await wait(dm9, 100);
    await dm9.evaluate(() => document.activeElement && document.activeElement.blur());
    await dm9.keyboard.press('t'); await wait(dm9, 150);
    t('T opens a folded box', (await pst()).state === '1');
    // high contrast on the DM's own screen
    await dm9.evaluate(() => toggleMoreMenu()); await wait(dm9, 100);
    t('More ▸ High Contrast starts Off', /High Contrast: Off/.test(await dm9.locator('#contrastToggleBtn').innerText()));
    await dm9.click('#contrastToggleBtn'); await wait(dm9, 500);
    const hc = () => dm9.evaluate(() => ({ on: document.documentElement.getAttribute('data-contrast') === 'high', bg: getComputedStyle(document.body).backgroundColor, menu: document.getElementById('moreMenu').classList.contains('on'), label: document.getElementById('contrastToggleBtn').textContent }));
    let h = await hc();
    const isDark = await dm9.evaluate(() => document.documentElement.getAttribute('data-theme') !== 'light');
    t('it turns on, the menu stays open to compare, and the background goes plain', h.on && h.menu && /On/.test(h.label) && h.bg === (isDark ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)'), JSON.stringify(h));
    await dm9.evaluate(() => toggleTheme()); await wait(dm9, 500);
    h = await hc();
    t('…in both Day and Night', h.on && h.bg === (isDark ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)'), JSON.stringify(h));
    await dm9.reload(); await wait(dm9, 600);
    t('…remembered across a reload', (await hc()).on);
    t('the table display keeps its own contrast setting', await dm9.evaluate(() => _tdS().contrast === false));
    t('no page errors', e9.length === 0, e9.join(' | '));
    await c9.close();
  }

  // ── The backup route alone (no BroadcastChannel) ───────────────────────
  console.log('Direct window link only');
  {
    const c3 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await c3.addInitScript(() => { delete window.BroadcastChannel; });
    const e3 = []; c3.on('weberror', e => e3.push(e.error().message));
    const dm3 = await openPair(c3);
    await setup(dm3, SCENE);
    const disp3 = await openDisplay(c3, dm3);
    t('syncs over the direct link', /Lyra/.test(await txt(disp3)) && /Old woman/.test(await txt(disp3)));
    await dm3.evaluate(() => { const c = cbs.find(x => x.name === 'Lyra'); c.currentHP = 4; render(); save(); });
    await wait(dm3, 200);
    t('live updates over the direct link', /Lyra 4 \/ 24/.test(await txt(disp3)));
    await disp3.reload(); await disp3.waitForFunction(() => typeof _tdd !== 'undefined' && _tdd && _tdd.got, null, { timeout: 8000 }).catch(() => {}); await wait(disp3, 300);
    t('display reload re-syncs over the direct link', /Lyra 4 \/ 24/.test(await txt(disp3)));
    t('no page errors', e3.length === 0, e3.join(' | '));
    await c3.close();
  }

  // ── Auto-fit: everyone fits, readable, at several screen sizes ─────────
  console.log('Auto-fit');
  {
    const c4 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const dm4 = await openPair(c4);
    await setup(dm4, [{ name: 'Seed', type: 'player' }]);
    const disp4 = await openDisplay(c4, dm4);
    const sizes = [[1920, 1080], [1366, 768], [1024, 768], [1280, 720]];
    const counts = [4, 10, 16, 24];
    const problems = [];
    for (const [w, h] of sizes) {
      await disp4.setViewportSize({ width: w, height: h });
      for (const n of counts) {
        await dm4.evaluate(({ MK, n }) => {
          const mk = eval(MK);
          cbs = []; for (let i = 0; i < n; i++) cbs.push(mk({ name: (i % 3 ? 'Skeleton ' : 'Hobgoblin Captain ') + (i + 1), initiative: 30 - i, conditions: i % 4 ? [] : [{ n: 'Poisoned' }] }));
          cbs.forEach(c => ensureCbDefaults(c)); render(); save();
        }, { MK, n });
        await wait(dm4, 180);
        const r = await disp4.evaluate(() => {
          const l = document.getElementById('tddList'), b = l.getBoundingClientRect();
          const rows = [...l.querySelectorAll('.tdd-row')];
          const over = rows.filter(x => x.getBoundingClientRect().bottom > b.bottom + 0.5 || x.getBoundingClientRect().right > b.right + 0.5).length;
          return { rows: rows.length, over, font: parseFloat(getComputedStyle(l).fontSize), two: l.classList.contains('two'), scroll: l.classList.contains('scroll') };
        });
        // Readable: at least 1.6% of the screen height (about 17px on 1080p).
        if (r.rows !== n || r.over || r.scroll || r.font < h * 0.016) problems.push(`${w}x${h} n=${n}: ${JSON.stringify(r)}`);
      }
    }
    t('every row fits without scrolling, text at least 1.6vh (4 sizes × 4 crowds)', problems.length === 0, problems.join(' | '));
    await disp4.setViewportSize({ width: 1920, height: 1080 });
    await dm4.evaluate(({ MK }) => { const mk = eval(MK); cbs = []; for (let i = 0; i < 20; i++) cbs.push(mk({ name: 'Rat ' + (i + 1), initiative: 30 - i })); render(); save(); }, { MK });
    await wait(dm4, 180);
    t('a crowd moves to two columns rather than tiny text', await disp4.evaluate(() => document.getElementById('tddList').classList.contains('two')));
    await dm4.evaluate(() => tdSetSetting('size', 250)); await wait(dm4, 180);
    t('a large fixed size that overflows scrolls, keeping the current row in view', await disp4.evaluate(() => document.getElementById('tddList').classList.contains('scroll')));
    // A big fight that scrolls must not jump on every update (v1.121).
    await dm4.evaluate(({ MK }) => { const mk = eval(MK); cbs = []; for (let i = 0; i < 40; i++) cbs.push(mk({ name: 'Rat ' + (i + 1), initiative: 60 - i })); round = 1; active = -1; render(); save(); nextTurn(); }, { MK });
    await wait(dm4, 250);
    const sc = () => disp4.evaluate(() => document.getElementById('tddList').scrollTop);
    const rowOf = (n) => `[data-row="c${n}"]`;
    const ids = await dm4.evaluate(() => cbs.map(c => c.id));
    await disp4.evaluate(([a, b]) => { document.querySelector(a)._keep = 1; document.querySelector(b)._keep = 1; }, [rowOf(ids[0]), rowOf(ids[30])]);
    const top0 = await sc();
    await dm4.evaluate(() => { cbs[30].currentHP = 3; render(); save(); }); await wait(dm4, 200);
    t('big fight: an update elsewhere leaves the scroll where it was', (await sc()) === top0, top0 + ' → ' + await sc());
    t('big fight: unchanged rows are kept, not rebuilt (pictures don\'t flicker)', await disp4.evaluate(([a, b]) => document.querySelector(a)._keep === 1 && document.querySelector(b)._keep !== 1, [rowOf(ids[0]), rowOf(ids[30])]));
    for (let i = 0; i < 17; i++) { await dm4.evaluate(() => nextTurn()); await wait(dm4, 30); }
    await wait(dm4, 200);
    t('big fight: the list follows the turn when it moves out of view', await disp4.evaluate(() => {
      const l = document.getElementById('tddList'), c = l.querySelector('.tdd-row.cur'); const lr = l.getBoundingClientRect(), cr = c.getBoundingClientRect();
      return /Rat 18/.test(c.textContent) && cr.top >= lr.top && cr.bottom <= lr.bottom && l.scrollTop > 0; }));
    const top1 = await sc();
    await dm4.evaluate(() => { cbs[1].currentHP = 2; cbs[35].conditions = [{ n: 'Prone' }]; render(); save(); }); await wait(dm4, 200);
    t('big fight: damage and conditions mid-turn don\'t move the list', (await sc()) === top1, top1 + ' → ' + await sc());
    t('no smooth scrolling on the display', await disp4.evaluate(() => getComputedStyle(document.getElementById('tddList')).scrollBehavior === 'auto'));
    await c4.close();
  }

  // ── A phone gets a note before the window opens ───────────────────────
  {
    const c5 = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
    const dm5 = await c5.newPage();
    await dm5.goto(url); await wait(dm5, 400);
    await dm5.evaluate(() => tdOpenWindow()); await wait(dm5, 150);
    t('phone: a note explains the second screen before opening', await dm5.evaluate(() => document.getElementById('mtzModalBg').classList.contains('on') && /second screen/.test(document.getElementById('mtzModalMsg').textContent)));
    await c5.close();
  }

  await browser.close();
  console.log(`Display: ${pass} passed, ${fail} failed (${path.basename(target)} as ${build})`);
  if (fail) process.exit(1);
  console.log('✓ table display clean');
})().catch(e => { console.error(e); process.exit(1); });
