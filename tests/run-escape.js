// Escaping regression test (added v1.119; picture values from files, v1.143).
// Text from outside the DM's own typing reaches the page through shared files
// (encounters, library entries, custom monster and spell imports, backups),
// pasted stat blocks and the Open5e data feed. Every such string must render as
// text, never as markup. This seeds hostile text into every user-visible field,
// opens each view that shows it, and fails if any payload runs or injects an
// element. The payload breaks out of text, double-quoted and single-quoted
// attribute contexts alike.
// Usage: node tests/run-escape.js <file.html> [dev|prod]
const { chromium } = require('playwright');
const path = require('path');
const target = process.argv[2] || 'tracker.html';
const X = tag => `"'><img src=x data-xss=${tag} onerror="__x.push('${tag}')">`;
// v1.143: a picture value is written into a style attribute, inside url('…'):
// this one breaks out of both. CSSP keeps to CSS and adds a web address, which
// would be fetched (and so tell someone you opened it) if it got through.
const P = tag => `x');" data-xss="${tag}" onfocus="__x.push('${tag}')" y="`;
const CSSP = tag => `data:image/png;base64,AA'), url('https://xss.invalid/${tag}.png`;

const mon = {
  slug: 'c-fz', name: 'Fuzz' + X('mn'), _custom: true,
  size: 'Medium' + X('msz'), type: 'beast' + X('mty'), subtype: 'st' + X('mst'), alignment: 'al' + X('mal'),
  armor_class: 12, armor_desc: 'ad' + X('mad'), hit_points: 20, hit_dice: '3d8' + X('mhd'),
  challenge_rating: '1', speed: { walk: 30, ['fly' + X('mspk')]: 10 },
  strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10,
  skills: { ['stealth' + X('mskk')]: 4 },
  damage_vulnerabilities: 'dv' + X('mdv'), damage_resistances: 'dr' + X('mdr'), damage_immunities: 'di' + X('mdi'),
  condition_immunities: 'ci' + X('mci'), senses: 'se' + X('mse'), languages: 'la' + X('mla'),
  special_abilities: [{ name: 'Trait' + X('tn'), desc: 'td' + X('td') },
                      { name: 'Hex' + X('xdn') + ' (1/Day)', desc: 'xd' + X('xdd') }],
  actions: [{ name: 'Bite' + X('an'), desc: 'ad' + X('ad'), attack_bonus: 4 },
            { name: 'Breath' + X('rcn') + ' (Recharge 5-6)', desc: 'Each creature in a 15-foot cone must make a DC 13 Dexterity saving throw, taking 14 (4d6) fire damage on a failed save, or half as much on a successful one.' + X('rcd') }],
  bonus_actions: [{ name: 'Dash' + X('bn'), desc: 'bd' + X('bd') }],
  reactions: [{ name: 'Parry' + X('rn'), desc: 'rd' + X('rd') }],
  legendary_desc: 'ld' + X('ld'), legendary_actions: [{ name: 'Swipe' + X('lan'), desc: 'lad' + X('lad') }],
  document__title: 'doc' + X('doc'), environments: []
};
const spell = {
  name: 'Zap' + X('sn'), slug: 'zap-fz', edition: 'custom', _custom: true, level: '1st-level' + X('slv'), school: 'evocation' + X('ssc'),
  desc: 'd' + X('sd'), higher_level: 'h' + X('sh'), casting_time: '1 action' + X('sct'), range: '60 ft' + X('srg'),
  components: 'V' + X('scm'), material: 'm' + X('smt'), duration: 'Instant' + X('sdu'), dnd_class: 'Wizard' + X('scl')
};
const mk = (id, n, t, init, hp) => ({ id, name: n, type: t, initiative: init, ac: 15, maxHP: hp, currentHP: hp, dead: false, tempHP: 0,
  conditions: [], deathSaves: { success: 0, failure: 0 }, statSlug: null });
const hero = mk(1, 'Hero' + X('cn'), 'player', 20, 30);
hero.note = 'n' + X('cno'); hero.readyAction = { active: true, trigger: X('rt') };
hero.avatar = P('av');
const ogre = mk(2, 'Ogre' + X('cn2'), 'monster', 10, 20); ogre.statSlug = 'c-fz';
hero.conditions = [{ name: 'Poisoned' + X('cond'), duration: 2 }];
// A doctored shared encounter: numeric fields arrive as strings, plus hostile
// transform names, spell lists and ability keys. Loaded through the library.
const evil = mk('7' + X('cid'), 'Evil', 'monster', '12' + X('cin'), '30' + X('cmx'));
Object.assign(evil, { ac: '15' + X('cac'), currentHP: '9' + X('ccu'), tempHP: '2' + X('ctp'),
  _transformSlug: 'c-fz', _transformName: 'Wolf' + X('ctn'), spellSlots: { 1: { max: 2, used: 0 } },
  atWillSpells: ['Light' + X('caw')], innateSpells: { ['Blink' + X('cis')]: { max: 1, used: 0 } },
  xDayAbilities: { ['Roar' + X('cxd')]: { max: 1, used: 0 } }, rechargeState: { ['Gore' + X('crk')]: { available: true, min: '5' + X('crm') } },
  conditions: [{ name: 'Prone' + X('ccn'), duration: '3' + X('ccd') }], avatar: P('evav') });
const seed = {
  enc_state: { cbs: [hero, ogre], round: 2, active: 0, uid: 2, combatLog: [
    { type: 'note', text: '📝 ' + X('lnote'), round: 2, ts: Date.now() },
    { type: 'damage', text: 'Ogre' + X('lname') + ' took 5 damage', round: 2, ts: Date.now() },
    { type: 'damage' + X('ltype'), text: 'typed', round: 2, ts: Date.now() } ] },
  custom_monsters: [mon],
  custom_spells: [spell],
  enc_library: [{ name: 'Lib' + X('lib'), date: Date.now(), data: { cbs: [mk(9, 'L' + X('libc'), 'monster', 1, 5)], round: 1, active: -1, uid: 9 } },
                { name: 'Doctored', date: Date.now(), data: { cbs: [evil], round: 1, active: 0, uid: 1 } }],
  enc_parties: [{ name: 'Party' + X('pty'), party: [{ name: 'Mem' + X('pmem'), level: 3, avatar: P('pav') }], savedAt: new Date().toISOString() }],
  enc_party: { levels: [3], names: ['Roster'], ac: [null], hp: [null], passives: [null], avatars: [P('rav')] }
};

(async () => {
  const browser = require('./_consent')(await chromium.launch());   // answered the online notice (v1.124)
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.addInitScript(() => { window.__x = []; });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  // Caught and stopped here, never sent: the test only needs to know it was asked for.
  const fetched = [];
  await page.route(/xss\.invalid/, route => { fetched.push(route.request().url()); route.abort(); });
  await page.goto('file://' + path.resolve(target), { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  await page.evaluate(s => { for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); }, seed);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const steps = await page.evaluate(async (H) => {
    const hostile = H.text;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const out = {};
    const step = async (k, fn) => { try { await fn(); await wait(40); out[k] = 'ok'; } catch (e) { out[k] = 'ERR ' + e.message; } };
    await step('cards', () => render());
    await step('log', () => openLogPanel());
    await step('typedNote', () => { document.getElementById('logNoteInput').value = 'x<b>bold</b> ' + hostile; addLogNote(); });
    await step('logLive', () => logEvent('note', 'live ' + hostile.replace(/TAG/g, 'llive')));
    await step('closeLog', () => closeLogPanel());
    await step('jump', () => { openJumpList(); renderJumpList(); });
    await step('customDB', () => { loadCustomMonstersIntoDB(); loadCustomSpellsIntoDB(); rebuildSpellVariants(); });
    await step('dbSearch', () => { openMonsterSearch(); document.getElementById('msearchIn').value = 'fuzz'; searchMonsters(); });
    await step('dbStatBlock', () => showStatBlock('c-fz'));
    await step('cardStatBlock', () => { if (typeof clearSBCache === 'function') clearSBCache(); toggleSB(2); render(); });
    await step('addFromDB', () => { addFromStatBlock('c-fz'); quickAddMonster('c-fz'); render(); });
    await step('addedCardStatBlock', () => { const c = cbs[cbs.length - 1]; toggleSB(c.id); render(); if (typeof renderCbSBPanel === 'function') renderCbSBPanel(); });
    await step('groupPreview', () => showStatBlockForGroup('c-fz'));
    await step('xpPanel', () => { openXP(); renderXPLevels(); renderXPMonsters(); });
    await step('generator', () => { if (typeof generateEncounter === 'function') generateEncounter(); });
    await step('spellPop', () => showSpell('zap-fz'));
    await step('spellSheet', () => { const s = JSON.parse(localStorage.getItem('custom_spells'))[0]; showSpellStatBlock(s.name); });
    await step('spellSearch', () => { const i = document.getElementById('spSearchIn'); if (i) i.value = 'zap'; searchSpells(); });
    await step('customSpellList', () => renderCustomSpellList());
    await step('library', () => { openLibrary(); renderLibrary(); });
    await step('parties', () => renderPartyConfigs());
    // Pictures (v1.143): a saved party with a bad picture, loaded and added
    await step('partyLoad', () => { openXP(); loadPartyConfig(0); renderXPLevels(); });
    await step('partyAdd', () => { addPartyToEncounter(0); const ok = document.getElementById('mtzModalOk'); if (ok) ok.click(); render(); });
    // a backup carrying bad mini photos and a party with a bad picture
    await step('backupPhotos', async () => {
      const added = await _restoreMiniPhotos({ 'c-fz': H.cssp, 'c-svg': 'data:image/svg+xml;base64,PHN2Zy8+' }, false);
      if (added) throw new Error('a bad mini photo was kept');
      _restoreParties([{ name: 'Backup party', party: [{ name: 'Q', level: 2, avatar: H.pic }] }]);
      const bp = getPartyConfigs().find(x => x.name === 'Backup party');
      if (!bp || bp.party[0].avatar !== null) throw new Error('a backup party kept a bad picture');
    });
    // a bad value already in the photo store (from before this check) is never shown
    await step('storedPhoto', async () => {
      await photoPut('c-fz', H.cssp); miniIndex['c-fz'] = { bytes: 10, added: Date.now(), used: Date.now() }; _miniMem.delete('c-fz');
      clearSBCache(); render(); await hydrateMiniPhotos(); showStatBlock('c-fz'); await hydrateMiniPhotos();
      if (await getMiniPhoto('c-fz')) throw new Error('a stored bad photo was returned');
    });
    out.noRemotePicture = [...document.querySelectorAll('[style]')].some(e => /xss\.invalid/.test(e.getAttribute('style'))) ? 'a web address reached a style' : 'ok';
    await step('concCheck', () => showConcCheck(cbs[0], 12));
    out.logShowsText = (!document.querySelector('#logBody b') && (document.getElementById('logBody') || {}).textContent.includes('x<b>bold</b>')) ? 'ok' : 'typed <b> did not show as text';
    // Last: replace the encounter with the doctored library entry and show it.
    await step('doctoredLoad', () => { cbs = []; loadFromLibrary(1); render(); });
    await step('doctoredViews', () => { openJumpList(); renderJumpList(); openLogPanel(); closeLogPanel(); });
    out.doctoredIdsNumeric = cbs.every(c => typeof c.id === 'number' && Number.isFinite(c.id)) ? 'ok' : 'ids not numeric: ' + JSON.stringify(cbs.map(c => c.id));
    return out;
  }, { text: X('TAG'), pic: P('bkav'), cssp: CSSP('mini') });
  await page.waitForTimeout(400);

  // Boot path: a doctored encounter already sitting in browser storage (for
  // example one loaded before this fix) must also start up inert.
  const r0 = await page.evaluate(() => ({ fired: [...(window.__x || [])], injected: [...document.querySelectorAll('[data-xss]')].map(e => e.getAttribute('data-xss')) }));
  // A fresh page with the doctored encounter written before any script runs
  // (v1.124). Writing it from the old page and reloading raced with that page's
  // own last save, which could leave an empty encounter behind.
  await page.close();
  const page2 = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page2.on('pageerror', e => errs.push(e.message));
  await page2.addInitScript(d => {
    window.__x = [];
    const v = JSON.stringify({ cbs: [d], round: 1, active: 0, uid: 1, combatLog: [] });
    localStorage.setItem('dev_enc_state', v); localStorage.setItem('enc_state', v);
  }, evil);
  await page2.goto('file://' + path.resolve(target), { waitUntil: 'domcontentloaded' });
  await page2.waitForFunction(() => typeof cbs !== 'undefined' && document.querySelectorAll('#listArea .cb').length > 0, null, { timeout: 10000 }).catch(() => {});
  await page2.waitForTimeout(400);
  const boot = await page2.evaluate(() => ({ cards: document.querySelectorAll('#listArea .cb').length, idOk: !!cbs[0] && typeof cbs[0].id === 'number' }));

  const r = await page2.evaluate((prev) => ({
    fired: [...new Set([...prev.fired, ...(window.__x || [])])],
    injected: [...new Set([...prev.injected, ...[...document.querySelectorAll('[data-xss]')].map(e => e.getAttribute('data-xss'))])],
  }), r0);

  let pass = 0, fail = 0;
  const t = (name, ok, extra) => { if (ok) pass++; else { fail++; console.log('  ✗', name, extra || ''); } };
  const broken = Object.entries(steps).filter(([, v]) => v !== 'ok');
  t('every view opened and every check held', broken.length === 0, JSON.stringify(broken));
  t('doctored encounter boots from storage as cards with numeric ids', boot.cards === 1 && boot.idOk, JSON.stringify(boot));
  t('no hostile payload executed', r.fired.length === 0, 'ran: ' + r.fired.join(', '));
  t('no hostile element injected', r.injected.length === 0, 'injected: ' + r.injected.join(', '));
  t('no web address from a picture value was fetched (v1.143)', fetched.length === 0, fetched.join(', '));
  console.log(`run-escape: ${pass}/${pass + fail} passed` + (errs.length ? `  (page errors: ${errs.length} — ${errs.slice(0, 2).join(' | ')})` : ''));
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
