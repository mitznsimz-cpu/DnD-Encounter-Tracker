// Custom monster regression test (added v1.126).
// Covers the round trip from a pasted stat block to a card at the table:
//  - the parser hands the editor a clean AC and speed (both spellings of Armour,
//    a colon after labels, other speeds kept);
//  - ✏ Edit opens your own monster as itself and saves it in place, keeping its
//    saves, skills, speeds and bonus actions; library monsters can only be cloned;
//  - after an edit, cards in the encounter can take the new AC and max HP;
//  - library monsters' saving throws show in their stat blocks (strength_save);
//  - bonus action and reaction reminders on the card, lit on the creature's turn,
//    with the reaction names on the reaction button and a stat block button;
//  - the reminder cache isn't saved with the encounter;
//  - Hazards (v1.127): the guide's stampede, ticked as a Hazard, joins as an Other
//    card that keeps its stat block, rolls initiative once, keeps it through Roll
//    Init, earns no XP, and is marked defeated at 0 HP.
//  - Bosses (v1.137): 👑 on the card marks any creature outside the party; legendary
//    actions or death saves count until unmarked; an old display-only mark moves over.
// Usage: node tests/run-monsters.js <file.html>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const target = process.argv[2] || 'tracker.html';

(async () => {
  const browser = require('./_consent')(await chromium.launch());   // answered the online notice (v1.124)
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(target), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(450);
  await page.evaluate(() => { try { dismissWelcome(); } catch (e) {} });

  const res = [];
  const t = (name, ok, extra) => res.push([name, !!ok, extra || '']);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const raw = fs.readFileSync(path.join(__dirname, 'fixtures', 'barrow_warden_british.txt'), 'utf8');

  // ── 1. Pasted stat block → editor → saved monster and a card
  const made = await ev(async (raw) => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    cbs = []; uid = 0; active = -1; round = 1; render();
    try { localStorage.setItem('custom_monsters', '[]'); } catch (e) {}
    openCustomMonster(); await w(80);
    populateCustomMonsterFromParser(parseStatBlock(raw)); await w(160);
    const g = id => document.getElementById(id).value;
    const form = { ac: g('cmAC'), sp: g('cmSpeed'), sp2: g('cmSpeed2') };
    saveAndAddCustomMonster(); await w(100);
    const m = getCustomMonsters().find(x => x.name === 'Barrow Warden');
    return { form, m };
  }, raw);
  t('parser → editor: "Armour Class 17" gives AC 17', made.form.ac === '17', made.form.ac);
  t('parser → editor: Speed is just the speed', made.form.sp === '30 ft.' && made.form.sp2 === 'climb 20 ft.', JSON.stringify(made.form));
  t('saved: other speeds kept as numbers', made.m && made.m.speed && made.m.speed.walk === 30 && made.m.speed.climb === 20, JSON.stringify(made.m && made.m.speed));
  t('saved: saves and skills from the block', made.m && made.m.str_save === 7 && made.m.skills && made.m.skills.athletics === 7,
    JSON.stringify(made.m && { s: made.m.str_save, a: made.m.skills }));
  t('saved: the bonus action kept (as a marked trait)', made.m && made.m.special_abilities.some(a => a.name === 'Shield the Master' && /^\(Bonus Action\)/.test(a.desc)));

  // ── 2. Edit vs Clone & Edit
  const ed = await ev(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const m = getCustomMonsters().find(x => x.name === 'Barrow Warden');
    const card = cbs.find(c => c.statSlug === m.slug);
    card.currentHP -= 10;
    showStatBlock(m.slug); await w(60);
    const btns = [...document.querySelectorAll('#sbContent [data-action=editCustomMonster], #sbContent [data-action=cloneMonsterToEditor]')].map(b => b.dataset.action);
    const listBtns = (renderMonsterSearchItem(m).match(/data-action="editCustomMonster"/g) || []).length;
    editCustomMonster(m.slug); await w(160);
    const g = id => (document.getElementById(id) || {}).value;
    const form = { title: document.getElementById('cmTitle').textContent, name: g('cmName'), sp2: g('cmSpeed2'),
                   str: g('ov_cmSTRsv'), ath: g('ov_cmAthletics'), ba: cmActionData.traits.some(a => a.name === 'Shield the Master') };
    document.getElementById('cmAC').value = '18';
    document.getElementById('cmHP').value = '90';
    document.getElementById('cmSpeed2').value = 'climb 20 ft., fly 40 ft. (hover)';
    saveCustomMonster(); await w(150);
    const ask = document.getElementById('mtzModalBg').classList.contains('on');
    const askText = document.getElementById('mtzModalMsg').textContent;
    document.getElementById('mtzModalOk').click(); await w(120);
    const all = getCustomMonsters().filter(x => x.name === 'Barrow Warden');
    const card2 = cbs.find(c => c.statSlug === m.slug);
    const undoOk = typeof undo === 'function';
    // A library monster: clone only, and clone keeps its bonus actions
    monsterDB.push({ slug: 'lib-test-goblin', name: 'Lib Goblin', size: 'Small', type: 'humanoid', armor_class: 15, hit_points: 7,
      speed: { walk: 30, climb: 20 }, strength: 8, dexterity: 14, constitution: 10, intelligence: 10, wisdom: 8, charisma: 8,
      constitution_save: 2, wisdom_save: -1, actions: [{ name: 'Scimitar', desc: 'x' }],
      bonus_actions: [{ name: 'Nimble Escape', desc: 'The goblin takes the Disengage or Hide action.' }] });
    document.getElementById('cmModal').classList.remove('on');
    showStatBlock('lib-test-goblin'); await w(60);
    const libBtns = [...document.querySelectorAll('#sbContent [data-action=editCustomMonster], #sbContent [data-action=cloneMonsterToEditor]')].map(b => b.dataset.action);
    const libSaves = (document.getElementById('sbContent').innerText.match(/Saving Throws[^\n]*/) || [''])[0];
    editCustomMonster('lib-test-goblin');
    const libEditOpened = document.getElementById('cmModal').classList.contains('on');
    cloneMonsterToEditor('lib-test-goblin'); await w(160);
    const clone = { name: g('cmName'), sp2: g('cmSpeed2'), ba: cmActionData.traits.some(a => a.name === 'Nimble Escape' && /^\(Bonus Action\)/.test(a.desc)),
                    con: g('ov_cmCONsv') };
    document.getElementById('cmModal').classList.remove('on');
    return { btns, listBtns, form, ask, askText, count: all.length, saved: all[0], card2: { ac: card2.ac, max: card2.maxHP, cur: card2.currentHP },
             libBtns, libSaves, libEditOpened, clone, undoOk };
  });
  t('your monster: ✏ Edit and ⎘ Clone & Edit in its stat block', ed.btns.join() === 'editCustomMonster,cloneMonsterToEditor', ed.btns.join());
  t('your monster: ✏ beside 🗑 in the Monster DB list', ed.listBtns === 1);
  t('edit opens it as itself', ed.form.title === '✏ Edit Barrow Warden' && ed.form.name === 'Barrow Warden', JSON.stringify(ed.form));
  t('edit keeps saves, skills, other speeds and the bonus action', ed.form.str === '7' && ed.form.ath === '7' && ed.form.sp2 === 'climb 20 ft.' && ed.form.ba, JSON.stringify(ed.form));
  t('saving an edit changes the monster in place (no copy)', ed.count === 1 && ed.saved.armor_class === 18 && ed.saved.hit_points === 90 && ed.saved.str_save === 7,
    JSON.stringify({ n: ed.count, ac: ed.saved && ed.saved.armor_class }));
  t('saving an edit keeps every speed', ed.saved.speed.walk === 30 && ed.saved.speed.climb === 20 && ed.saved.speed.fly === 40, JSON.stringify(ed.saved.speed));
  t('cards in the encounter: asked before updating', ed.ask && /1 card in this encounter uses Barrow Warden/.test(ed.askText), ed.askText);
  t('cards updated: new AC and max HP, damage taken kept', ed.card2.ac === 18 && ed.card2.max === 90 && ed.card2.cur === 80, JSON.stringify(ed.card2));
  t('library monster: Clone & Edit only', ed.libBtns.join() === 'cloneMonsterToEditor' && !ed.libEditOpened, ed.libBtns.join());
  t('library monster: its saving throws show, signed', ed.libSaves === 'Saving Throws Con +2, Wis -1', ed.libSaves);
  t('clone: a variant, keeping other speeds, saves and the bonus action', ed.clone.name === 'Lib Goblin (variant)' && ed.clone.sp2 === 'climb 20 ft.' && ed.clone.ba && ed.clone.con === '2',
    JSON.stringify(ed.clone));

  // ── 3. Reminders on the card
  const rem = await ev(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    monsterDB.push({ slug: 'custom_old_goblin', name: 'Old Goblin', _custom: true, size: 'Small', type: 'humanoid', armor_class: 15, hit_points: 7,
      speed: { walk: 30 }, strength: 8, dexterity: 14, constitution: 10, intelligence: 10, wisdom: 8, charisma: 8,
      special_abilities: [{ name: 'Nimble Escape', desc: 'The goblin can take the Disengage or Hide action as a bonus action on each of its turns.' }],
      actions: [{ name: 'Scimitar', desc: 'x' }], reactions: [] });
    quickAddMonster('custom_old_goblin'); await w(60);
    const warden = cbs.find(c => c.name.startsWith('Barrow')), gob = cbs.find(c => c.statSlug === 'custom_old_goblin');
    warden.initiative = 20; gob.initiative = 10; active = -1; render();
    const card = id => document.querySelector(`#listArea .cb [data-action=showCombatantInfo][data-id="${id}"][data-which=tags]`);
    const pip = id => document.querySelector(`#listArea [data-action=toggleReaction][data-id="${id}"]`);
    const before = { wTags: (card(warden.id) || {}).textContent || '', gTags: (card(gob.id) || {}).textContent || '',
                     dot: pip(warden.id).classList.contains('has-react'), gDot: pip(gob.id).classList.contains('has-react'),
                     title: pip(warden.id).title, lit: !!document.querySelector('#listArea .ss-tags.ba-now') };
    nextTurn(); await w(60);
    const wTurn = { lit: card(warden.id).classList.contains('ba-now'), gLit: card(gob.id).classList.contains('ba-now') };
    nextTurn(); await w(60);
    const gTurn = { lit: card(gob.id).classList.contains('ba-now'), wLit: card(warden.id).classList.contains('ba-now') };
    showCombatantInfo(warden.id, 'tags'); await w(60);
    const pop = document.getElementById('infoPopBody').innerText;
    document.querySelector('#infoPop [data-action=infoOpenSB]').click(); await w(80);
    const opened = { popClosed: !document.getElementById('infoPop').classList.contains('on'), showSB: cbs.find(c => c.id === warden.id).showSB };
    save();
    const stored = localStorage.getItem('enc_state') || '';
    return { before, wTurn, gTurn, pop, opened, cacheSaved: stored.includes('_combatTags') };
  });
  t('card: the ⚔ reminder lists bonus action and reactions', /Multiattack · Bonus action · 2 reactions/.test(rem.before.wTags), rem.before.wTags.trim());
  t('card: an older-style "as a bonus action" trait counts', /Bonus action/.test(rem.before.gTags), rem.before.gTags.trim());
  t('card: the reaction button gets its dot and names the reactions', rem.before.dot && !rem.before.gDot && /\(Interpose, Vengeful Strike\)/.test(rem.before.title), rem.before.title);
  t('card: nothing lit before the fight starts', !rem.before.lit);
  t('turn: lit on its own turn only', rem.wTurn.lit && !rem.wTurn.gLit && rem.gTurn.lit && !rem.gTurn.wLit, JSON.stringify([rem.wTurn, rem.gTurn]));
  t('pop-up: each bonus action and reaction, named and described', /BONUS ACTION/i.test(rem.pop) && /Shield the Master/.test(rem.pop) && /REACTIONS/i.test(rem.pop) &&
    /Interpose/.test(rem.pop) && /Vengeful Strike/.test(rem.pop) && !/\(Bonus Action\)/.test(rem.pop), rem.pop.slice(0, 200));
  t('pop-up: 📖 Open stat block opens it', rem.opened.popClosed && rem.opened.showSB, JSON.stringify(rem.opened));
  t('the reminder cache is not saved with the encounter', !rem.cacheSaved);

  // ── 4. Hazards (v1.127): the guide's stampede
  const stampede = fs.readFileSync(path.join(__dirname, 'fixtures', 'stampede_hazard.txt'), 'utf8');
  const hz = await ev(async (raw) => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    openCustomMonster(); await w(80);
    populateCustomMonsterFromParser(parseStatBlock(raw)); await w(160);
    const form = { size: document.getElementById('cmSize').value, type: document.getElementById('cmType').value,
                   hazardBox: !!document.getElementById('cmHazard'), ticked: document.getElementById('cmHazard').checked };
    document.getElementById('cmHazard').checked = true;
    saveAndAddCustomMonster(); await w(100);
    const m = getCustomMonsters().find(x => x.name === 'Stampede');
    const c = cbs.find(x => x.statSlug === (m && m.slug));
    const el = c && document.querySelector(`#listArea .cb [data-id="${c.id}"]`) && document.querySelector(`#listArea [data-action=toggleReaction][data-id="${c.id}"]`);
    const card = { type: c && c.type, hazard: c && c.hazard, init: c && c.initiative, max: c && c.maxHP,
                   sbBtn: !!(c && c.statSlug === m.slug), recharge: c && Object.keys(c.rechargeState || {}).length,
                   reactPip: !!el, dot: !!(el && el.classList.contains('has-react')) };
    // XP: monsters only
    const xpMonsters = cbs.filter(x => x.type === 'monster').some(x => x.id === c.id);
    // Roll Init keeps it
    const before = c.initiative; rollInitFor(cbs); const kept = c.initiative === before;
    // Edit keeps the tick
    editCustomMonster(m.slug); await w(160);
    const editTicked = document.getElementById('cmHazard').checked;
    document.getElementById('cmModal').classList.remove('on');
    // Stat block and list say Hazard
    showStatBlock(m.slug); await w(60);
    const sbSays = /· Hazard/.test(document.getElementById('sbMeta').textContent);
    const listSays = /· Hazard/.test(renderMonsterSearchItem(m));
    // Damage to 0 → defeated
    applyDmg(c.id, 999); await w(40);
    const dead = cbs.find(x => x.id === c.id).dead;
    const lairLike = cbs.filter(x => x.type === 'other' && !x.hazard).every(x => !x.dead);
    return { form, saved: m && m.hazard, card, xpMonsters, kept, editTicked, sbSays, listSays, dead, lairLike };
  }, stampede);
  t('hazard: the stampede parses as a Huge beast swarm', hz.form.size === 'Huge' && hz.form.type === 'beast', JSON.stringify(hz.form));
  t('hazard: the editor has the tick box, unticked by default', hz.form.hazardBox && !hz.form.ticked);
  t('hazard: saved on the monster', hz.saved === true);
  t('hazard: joins as an Other card that keeps its stat block', hz.card.type === 'other' && hz.card.hazard === true && hz.card.sbBtn && hz.card.max === 60, JSON.stringify(hz.card));
  t('hazard: initiative rolled once on joining (d20 + 0)', hz.card.init >= 1 && hz.card.init <= 20, String(hz.card.init));
  t('hazard: recharge pill, and the reaction button with its dot', hz.card.recharge >= 1 && hz.card.reactPip && hz.card.dot, JSON.stringify(hz.card));
  t('hazard: no XP, and Roll Init leaves it alone', !hz.xpMonsters && hz.kept);
  t('hazard: Edit keeps the tick; stat block and list say Hazard', hz.editTicked && hz.sbSays && hz.listSays, JSON.stringify([hz.editTicked, hz.sbSays, hz.listSays]));
  t('hazard: marked defeated at 0 HP', hz.dead === true);

  // ── Bosses (v1.137): 👑 on the card, for any creature outside the party
  const bs = await ev(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const mk = (o) => Object.assign({ id: ++uid, type: 'monster', initiative: 10, ac: 13, maxHP: 30, currentHP: 30, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false }, o);
    cbs = [mk({ name: 'Lyra', type: 'player', initiative: 20 }), mk({ name: 'Ally Bree', type: 'npc', initiative: 19 }), mk({ name: 'Bandit Captain', initiative: 15 }),
           mk({ name: 'Young Green Dragon', initiative: 14, legendaryMax: 3 }), mk({ name: 'Ogre', initiative: 13, deathSavesEnabled: true }),
           mk({ name: 'Old Save', initiative: 12, td: { boss: 'on' } }), mk({ name: 'Old Save 2', initiative: 11, legendaryMax: 2, td: { boss: 'off', alias: 'Shadow' } })];
    cbs.forEach(c => ensureCbDefaults(c)); active = -1; render(); save();
    const by = n => cbs.find(c => c.name === n);
    const card = n => document.querySelector('.cb[data-id="' + by(n).id + '"]');
    const view = n => ({ badge: !!card(n).querySelector('.boss-badge'), btn: card(n).querySelector('[data-action="toggleBoss"]'), boss: isBoss(by(n)) });
    const out = {};
    out.party = !view('Lyra').btn && !view('Ally Bree').btn && !view('Lyra').boss;
    out.plain = view('Bandit Captain').btn && !view('Bandit Captain').badge && !view('Bandit Captain').boss;
    out.auto = view('Young Green Dragon').badge && view('Ogre').badge && view('Young Green Dragon').btn.getAttribute('aria-pressed') === 'true';
    out.migrated = by('Old Save').boss === true && !by('Old Save').td && view('Old Save').badge && by('Old Save 2').boss === false && by('Old Save 2').td.alias === 'Shadow' && !('boss' in by('Old Save 2').td) && !view('Old Save 2').badge;
    view('Bandit Captain').btn.click(); await w(60);
    out.marked = by('Bandit Captain').boss === true && view('Bandit Captain').badge && view('Bandit Captain').btn.getAttribute('aria-pressed') === 'true' && !by('Bandit Captain').deathSavesEnabled;
    view('Young Green Dragon').btn.click(); await w(60);
    out.unmarked = by('Young Green Dragon').boss === false && !view('Young Green Dragon').badge && by('Young Green Dragon').legendaryMax === 3;
    undo(); await w(60);
    out.undo = isBoss(by('Young Green Dragon')) && view('Young Green Dragon').badge;
    try { out.saved = JSON.parse(localStorage.getItem('enc_state')).cbs.find(c => c.name === 'Bandit Captain').boss === true; } catch (e) { out.saved = 'ERR ' + e.message; }
    return out;
  });
  t('boss: no 👑 for the party or allies', bs.party, JSON.stringify(bs));
  t('boss: an ordinary monster has the 👑 button, unmarked', bs.plain);
  t('boss: legendary actions or death saves count until unmarked, shown by the name', bs.auto);
  t('boss: a display-only mark from dev v1.130–v1.136 moves onto the creature', bs.migrated);
  t('boss: 👑 marks a bandit captain without death saves', bs.marked);
  t('boss: 👑 unmarks a dragon; Undo brings it back', bs.unmarked && bs.undo);
  t('boss: the mark is saved with the encounter', bs.saved === true, String(bs.saved));

  let pass = 0, fail = 0;
  res.forEach(([name, ok, extra]) => { if (ok) pass++; else { fail++; console.log('  ✗', name, extra); } });
  if (errs.length) { fail++; console.log('  ✗ page errors:', errs.slice(0, 2).join(' | ')); } else pass++;
  await browser.close();
  console.log(`Monsters: ${pass} passed, ${fail} failed (target: ${path.basename(target)})`);
  if (!fail) console.log('✓ custom monsters and reminders clean');
  process.exit(fail ? 1 : 0);
})();
