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
//  - One stat block (v1.146): the Monster DB, a card's stat block and the Groups
//    preview show the same details, from the name and type line down.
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
    const libSaves = ([...document.querySelectorAll('#sbContent .isb-prop')].map(e => e.textContent.trim()).find(x => /^Saves/.test(x)) || '');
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
  t('library monster: its saving throws show, signed', ed.libSaves === 'Saves Con +2, Wis -1', ed.libSaves);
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
    const sbSays = /· Hazard/.test((document.querySelector('#sbContent .isb-meta') || {}).textContent || '');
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

  // ── One stat block everywhere (v1.146): the Monster DB, a card's stat block and
  //    the Groups preview show the same details, from the name and type line down.
  const one = await ev(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const m = { slug: 'lib-test-dragon', name: 'Lib Dragon', size: 'Large', type: 'dragon', subtype: 'chromatic', alignment: 'lawful evil',
      armor_class: 18, armor_desc: 'natural armor', hit_points: 178, hit_dice: '17d10+85', speed: { walk: 40, fly: 80, swim: 40 },
      strength: 23, dexterity: 10, constitution: 21, intelligence: 14, wisdom: 11, charisma: 19,
      dexterity_save: 4, constitution_save: 9, skills: { perception: 10, stealth: 4 },
      damage_vulnerabilities: 'thunder', damage_resistances: 'cold', damage_immunities: 'fire', condition_immunities: 'frightened',
      senses: 'blindsight 30 ft., darkvision 120 ft., passive Perception 20', languages: 'Common, Draconic', challenge_rating: '10',
      special_abilities: [{ name: 'Amphibious', desc: 'The dragon can breathe air and water.' },
                          { name: 'Lair Actions', desc: 'On initiative count 20 the dragon takes a lair action.' }],
      actions: [{ name: 'Bite', desc: 'Melee Weapon Attack: +10 to hit, reach 10 ft.', attack_bonus: 10 }],
      bonus_actions: [{ name: 'Tail Flick', desc: 'The dragon flicks its tail.' }],
      reactions: [{ name: 'Wing Guard', desc: 'The dragon adds 2 to its AC.' }],
      legendary_desc: 'The dragon can take 3 legendary actions.', legendary_actions: [{ name: 'Detect', desc: 'The dragon makes a Wisdom (Perception) check.' }],
      document__title: 'Test Book' };
    monsterDB.push(m); dbReady = true; clearSBCache();
    const txt = el => el ? el.innerText.replace(/\s+/g, ' ').trim() : '';
    const block = root => {   // the stat block from its title down, without the photo buttons or the lair button
      if (!root) return '';
      const c = root.cloneNode(true);
      c.querySelectorAll('.isb-mini, [data-action=spawnLair]').forEach(e => e.remove());
      [...c.querySelectorAll('div')].filter(d => /^⛰/.test(d.textContent.trim()) && !d.children.length).forEach(d => d.remove());
      document.body.appendChild(c); const t = txt(c); c.remove(); return t;
    };
    const out = {};
    // Monster DB
    openMonsterSearch(); showStatBlock(m.slug); await w(60);
    const db = document.querySelector('#sbContent .sb-shared');
    out.db = block(db);
    out.dbHeader = document.getElementById('sbName').textContent;
    out.dbTitle = txt(db && db.querySelector('.isb-title'));
    out.dbMeta = txt(db && db.querySelector('.isb-meta'));
    out.dbMini = !!(db && db.querySelector('[data-action=pickMiniPhoto]'));
    const cs = (el, p) => el ? getComputedStyle(el)[p] : '';   // v1.150: the Monster DB is roomier than a card's stat block
    out.dbStyle = { prop: cs(db && db.querySelector('.isb-prop'), 'fontSize'), propLH: cs(db && db.querySelector('.isb-prop'), 'lineHeight'),
      name: cs(db && db.querySelector('.isb-action-name'), 'fontSize'), descLH: cs(db && db.querySelector('.isb-action-desc'), 'lineHeight') };
    out.dbLair = !!document.querySelector('#sbContent [data-action=spawnLair]');
    out.dbControls = ['addOrTransform', 'cloneMonsterToEditor', 'backToMonsterList'].every(a => document.querySelector(`#sbContent [data-action=${a}]`));
    const sc = document.getElementById('sbContent').cloneNode(true);   // the shop link names it too; count the rest
    sc.querySelectorAll('.sb-shop-link').forEach(e => e.remove());
    document.body.appendChild(sc); out.dbOnce = (sc.innerText.match(/Lib Dragon/g) || []).length; sc.remove();
    // A card's stat block
    closeSBPanel(); await w(30);
    cbs = [Object.assign({ id: ++uid, name: 'Lib Dragon', type: 'monster', statSlug: m.slug, initiative: 12, ac: 18, maxHP: 178, currentHP: 178,
      tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false })];
    cbs.forEach(c => ensureCbDefaults(c)); active = -1; render();
    toggleSB(cbs[0].id); await w(60);
    const card = document.getElementById('cbSBPanelBody');
    out.card = block(card);
    out.cardLair = !!(card && card.querySelector('[data-action=spawnLair]'));
    out.cardStyle = { prop: getComputedStyle(card.querySelector('.isb-prop')).fontSize, descLH: getComputedStyle(card.querySelector('.isb-action-desc')).lineHeight };
    toggleSB(cbs[0].id); await w(30);
    // Groups preview
    openMonsterSearch(); setSBMode('groups'); openNewGroupModal(); await w(30);
    showStatBlockForGroup(m.slug); await w(60);
    const gp = document.querySelector('#groupSBPreviewContent .sb-shared');
    out.group = block(gp);
    out.groupBar = document.getElementById('groupSBPreviewName').textContent;
    out.groupExtras = !!(gp && gp.querySelector('[data-action=pickMiniPhoto], [data-action=spawnLair]'));
    closeGroupSBPreview(); closeSBPanel();
    monsterDB.splice(monsterDB.indexOf(m), 1); clearSBCache(); cbs = []; render();
    return out;
  });
  t('one stat block: the Monster DB shows the card\'s stat block, word for word', one.db && one.db === one.card,
    one.db === one.card ? '' : JSON.stringify({ db: one.db.slice(0, 160), card: one.card.slice(0, 160) }));
  t('one stat block: the Groups preview shows it too', one.group && one.group === one.card,
    one.group === one.card ? '' : JSON.stringify({ group: one.group.slice(0, 160), card: one.card.slice(0, 160) }));
  t('one stat block: the Monster DB names the monster in its stat block, with its type line',
    one.dbTitle === 'Lib Dragon' && /^Large dragon \(chromatic\), lawful evil · CR 10 ·/.test(one.dbMeta) && one.dbOnce === 1 && one.dbHeader === 'Monster Database',
    JSON.stringify({ t: one.dbTitle, m: one.dbMeta, n: one.dbOnce, h: one.dbHeader }));
  t('one stat block: every section is there', ['AC 18 (natural armor)', 'Saves Dex +4, Con +9', 'Skills perception +10, stealth +4', 'Vulnerabilities thunder',
    'Resistances cold', 'Immunities fire', 'Condition Immunities frightened', 'Languages Common, Draconic', 'Amphibious', 'ACTIONS', 'BONUS ACTIONS', 'Tail Flick',
    'REACTIONS', 'Wing Guard', 'LEGENDARY ACTIONS', 'The dragon can take 3 legendary actions.', 'Detect', 'Source: Test Book'].every(x => one.db.includes(x)), one.db.slice(0, 200));
  t('one stat block: the Monster DB keeps its photo button and its own controls, without the lair button', one.dbMini && one.dbControls && !one.dbLair,
    JSON.stringify({ mini: one.dbMini, ctl: one.dbControls, lair: one.dbLair }));
  t('one stat block: the card keeps its lair button; the Groups preview has neither extra', one.cardLair && !one.groupExtras && one.groupBar === 'Preview',
    JSON.stringify({ lair: one.cardLair, extras: one.groupExtras, bar: one.groupBar }));

  // ── v1.148: the editor starts each monster with clear save and skill rows
  const fresh = await ev(async (raw) => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const rows = () => ({ prof: [...document.querySelectorAll('#cmSavesBody .cm-prof-sel, #cmSkillsBody .cm-prof-sel')].filter(s => s.value !== 'none').length,
      ov: [...document.querySelectorAll('#cmSavesBody .cm-override, #cmSkillsBody .cm-override')].filter(i => i.value !== '').length });
    openCustomMonster(); await w(80);
    populateCustomMonsterFromParser(parseStatBlock(raw)); await w(200);
    const before = rows();
    document.getElementById('cmModal').classList.remove('on');
    openCustomMonster(); await w(120);
    const blank = rows(); document.getElementById('cmName').value = 'Blank Test'; const m = buildCustomMonsterObj() || {};
    document.getElementById('cmModal').classList.remove('on');
    return { before, blank, saves: Object.keys(m).filter(k => /_save$/.test(k) && m[k] != null), skills: Object.keys(m.skills || {}) };
  }, fs.readFileSync(path.join(__dirname, 'fixtures', 'archmage.txt'), 'utf8'));
  t('editor: a new monster after another starts with no saves or skills of the last one', fresh.before.prof > 0 && fresh.blank.prof === 0 && fresh.blank.ov === 0 &&
    fresh.saves.length === 0 && fresh.skills.length === 0, JSON.stringify(fresh));

  // ── v1.149: stat block text keeps its own lines (spell lists, bullets, paragraphs)
  const lb = await ev(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const m = { slug: 'x-lines', name: 'Line Tester', size: 'Medium', type: 'humanoid', armor_class: 12, hit_points: 20, challenge_rating: '2',
      strength: 10, dexterity: 10, constitution: 10, intelligence: 14, wisdom: 10, charisma: 10,
      special_abilities: [
        { name: 'Spellcasting', desc: 'The tester has these spells prepared:\n\n* Cantrips (at will): light, mage hand\n* 1st level (2 slots): shield, sleep' },
        { name: 'Weaknesses', desc: 'It has these weaknesses:\n\n- **Sunlight:** It takes 5 damage.\n- **Running Water:** It takes 10 damage <img src=x onerror="window.__lbx=1">.' },
        { name: 'Innate Spellcasting', desc: 'It casts these spells:\nAt will: light\n1/day each: fog cloud' },
        { name: 'Plain', desc: 'One line, with **bold** and *italics*.' } ],
      actions: [{ name: 'Hit', desc: 'Melee Weapon Attack: +4 to hit.' }],
      legendary_desc: 'It can take 2 legendary actions.\nIt regains them at the start of its turn.', legendary_actions: [{ name: 'Step', desc: 'It moves.' }] };
    const box = document.createElement('div'); box.innerHTML = buildInlineSB(m, { lair: false, mini: false }); document.body.appendChild(box);
    const descs = [...box.querySelectorAll('.isb-action-desc')];
    const d = i => descs[i], li = i => [...d(i).querySelectorAll('.sb-li')].map(x => x.textContent);
    const out = {
      sc: { li: li(0), gap: d(0).querySelectorAll('.sb-pgap').length, stars: /\* /.test(d(0).textContent) },
      weak: { li: li(1), strong: [...d(1).querySelectorAll('.sb-li strong')].map(x => x.textContent), img: d(1).querySelectorAll('img').length, ran: !!window.__lbx },
      innate: { br: d(2).querySelectorAll('br').length, li: d(2).querySelectorAll('.sb-li').length, text: d(2).innerText },
      plain: { html: d(3).innerHTML, same: d(3).innerHTML === fmtSpellText('One line, with **bold** and *italics*.', '2014') },
      leg: { br: d(5).querySelectorAll('br').length, text: d(5).innerText } };   // traits 0–3, the action 4, then the legendary preamble
    box.remove();
    // the printable page draws the same lines, with bold
    openPrintSheet({ title: 'x', items: [{ kind: 'monster', m, count: 1 }] }); await w(80);
    out.print = { li: document.querySelectorAll('#psPages .sb-li').length, strong: [...document.querySelectorAll('#psPages .sb-li strong')].map(x => x.textContent), img: document.querySelectorAll('#psPages img:not(.ps-photo)').length };
    psClose();
    return out;
  });
  t('lines: a spell list shows one line per list, with no stray "*"', JSON.stringify(lb.sc.li) === '["• Cantrips (at will): light, mage hand","• 1st level (2 slots): shield, sleep"]' &&
    lb.sc.gap === 1 && !lb.sc.stars, JSON.stringify(lb.sc));
  t('lines: "- " bullets become • lines that keep their bold, and stay text', JSON.stringify(lb.weak.strong) === '["Sunlight:","Running Water:"]' && lb.weak.li.length === 2 &&
    lb.weak.img === 0 && !lb.weak.ran, JSON.stringify(lb.weak));
  t('lines: plain line breaks (5etools spell lists) become line breaks', lb.innate.br === 2 && lb.innate.li === 0 && /casts these spells:\nAt will: light\n1\/day each: fog cloud/.test(lb.innate.text), JSON.stringify(lb.innate));
  t('lines: one-line text comes out exactly as before', lb.plain.same && /<strong>bold<\/strong>/.test(lb.plain.html), lb.plain.html);
  t('lines: the legendary preamble keeps its line break', lb.leg.br === 1 && /legendary actions\.\nIt regains/.test(lb.leg.text), JSON.stringify(lb.leg));
  t('lines: the printable page draws the same lines, with bold', lb.print.li === 4 && JSON.stringify(lb.print.strong) === '["Sunlight:","Running Water:"]' && lb.print.img === 0, JSON.stringify(lb.print));

  t('v1.150: the Monster DB stat block is roomier again; a card\'s stays compact', one.dbStyle.prop === '16px' && one.dbStyle.propLH === '25.6px' &&
    one.dbStyle.name === '16px' && one.dbStyle.descLH === '25.5px' && one.cardStyle.prop === '15px' && one.cardStyle.descLH === '24px',
    JSON.stringify({ db: one.dbStyle, card: one.cardStyle }));
  t('v1.150: speeds read as a printed stat block ("40 ft., fly 80 ft., swim 40 ft.")', one.db.includes('Speed 40 ft., fly 80 ft., swim 40 ft.') && !/\d+ft\b/.test(one.db),
    (one.db.match(/Speed[^A-Z]*/) || [''])[0]);

  // ── v1.150: a D&D Beyond spellcaster pasted in reaches the card with its spell slots
  const ddb = await ev(async (raw) => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    cbs = []; uid = 0; active = -1; render();
    openCustomMonster(); await w(80);
    populateCustomMonsterFromParser(parseStatBlock(raw)); await w(200);
    const m = buildCustomMonsterObj();
    const cs = getCustomMonsters(); cs.push(m); saveCustomMonsters(cs); loadCustomMonstersIntoDB();
    document.getElementById('cmModal').classList.remove('on');
    quickAddMonster(m.slug); await w(120);
    const c = cbs[0], box = document.createElement('div'); box.innerHTML = buildInlineSB(m, { lair: false, mini: false }); document.body.appendChild(box);
    const sc = [...box.querySelectorAll('.isb-action-desc')].find(d => /spellcaster/.test(d.textContent));
    const out = { slots: c && Object.keys(c.spellSlots).map(l => l + ':' + c.spellSlots[l].total).join(','),
      pips: document.querySelectorAll('[data-action="toggleSpellSlot"]').length, acts: m.actions.map(a => a.name),
      lines: sc ? sc.querySelectorAll('br').length : -1, stars: sc ? /\*/.test(sc.textContent) : true, ems: sc ? sc.querySelectorAll('em').length : -1 };
    box.remove(); cbs = []; render();
    return out;
  }, fs.readFileSync(path.join(__dirname, 'fixtures', 'dndbeyond_spellcaster.txt'), 'utf8'));
  t('v1.150: a pasted D&D Beyond spellcaster gets its spell slot pips on the card', ddb.slots === '1:4,2:3,3:2' && ddb.pips >= 3, JSON.stringify(ddb));
  t('v1.150: its long spell action names stay actions; its spell list keeps its lines, with no stray * or italics',
    JSON.stringify(ddb.acts) === '["Quarterstaff","Fire Bolt (Cantrip)","Magic Missile (1st-Level Spell; Requires a Spell Slot)"]' && ddb.lines === 5 && !ddb.stars && ddb.ems === 0,
    JSON.stringify(ddb));

  // ── v1.151: a click anywhere on a Monster DB result opens its stat block
  await ev(() => {
    cbs = []; render(); try { closeGroupEditor(); } catch (e) {}   // the Groups check above leaves its editor open
    monsterDB.push({ slug: 'x-row-troll', name: 'Rowtest Troll', size: 'Large', type: 'giant', alignment: 'chaotic evil', armor_class: 15, hit_points: 84, challenge_rating: '5' });
    dbReady = true; openMonsterSearch(); setSBMode('search'); document.getElementById('msearchIn').value = 'rowtest'; searchMonsters();
  });
  await page.waitForTimeout(500);   // the panel slides in
  const shown = () => ev(() => ({ open: document.getElementById('sbContent').classList.contains('on'), title: (document.querySelector('#sbContent .isb-title') || {}).textContent || '' }));
  const back = () => ev(() => { openMonsterSearch(); setSBMode('search'); document.getElementById('msearchIn').value = 'rowtest'; searchMonsters(); });
  const row = '#msearchResults .msearch-item';
  await page.click(row + ' .m-cr'); await page.waitForTimeout(120);
  const byCR = await shown(); await back(); await page.waitForTimeout(400);
  const box = await page.$(row); const bb = await box.boundingBox();
  await page.mouse.click(bb.x + bb.width - 6, bb.y + bb.height / 2); await page.waitForTimeout(120);   // the row's right-hand padding
  const byEdge = await shown(); await back(); await page.waitForTimeout(400);
  await page.click(row + ' .msearch-qc'); await page.waitForTimeout(120);
  const byCount = await shown();
  await page.click(row + ' .msearch-addbtn'); await page.waitForTimeout(150);
  const byAdd = await shown(); const added = await ev(() => cbs.filter(c => c.name === 'Rowtest Troll').length);
  await page.click(row + ' .m-name'); await page.waitForTimeout(120);
  const byName = await shown();
  await ev(() => { closeSBPanel(); monsterDB.splice(monsterDB.findIndex(m => m.slug === 'x-row-troll'), 1); cbs = []; render(); });
  t('Monster DB: clicking anywhere on a result opens its stat block (its CR, its edge, its name)', byCR.open && byCR.title === 'Rowtest Troll' && byEdge.open && byName.open,
    JSON.stringify({ byCR, byEdge, byName }));
  t('Monster DB: the count box and + Add keep their own jobs', !byCount.open && !byAdd.open && added === 1, JSON.stringify({ byCount, byAdd, added }));

  let pass = 0, fail = 0;
  res.forEach(([name, ok, extra]) => { if (ok) pass++; else { fail++; console.log('  ✗', name, extra); } });
  if (errs.length) { fail++; console.log('  ✗ page errors:', errs.slice(0, 2).join(' | ')); } else pass++;
  await browser.close();
  console.log(`Monsters: ${pass} passed, ${fail} failed (target: ${path.basename(target)})`);
  if (!fail) console.log('✓ custom monsters and reminders clean');
  process.exit(fail ? 1 : 0);
})();
