// Party & XP roster regression test (added v1.142).
// The roster (names, levels, pictures, AC, HP, passives) is kept in parallel
// lists, saved for the next visit, filled from matching player cards, saved as
// named parties and shared as party files. Each of these paths once dropped or
// shuffled something: pictures blank after a reload, blank AC/HP back as 0,
// removing a row taking the wrong name, a new party keeping the old party's
// stats, a picture picked in the roster never reaching the card. A picture
// value from a file could also add markup to the page. This walks every path.
// Usage: node tests/run-party.js <file.html> [dev|prod]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const target = process.argv[2] || 'tracker.html';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8DwnwEJMBIWAADy/gP9E0jw7wAAAABJRU5ErkJggg==';
const PNG2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const BAD = `x');" data-pwned="1" onfocus="window.__pwned=1" x="`;

(async () => {
  const browser = require('./_consent')(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const errs = []; ctx.on('weberror', e => errs.push(e.error().message));
  const p = await ctx.newPage();
  const url = 'file://' + path.resolve(target);
  await p.goto(url); await p.waitForTimeout(600);
  const results = [];
  const t = (name, ok, detail) => results.push({ name, ok: !!ok, detail });
  const reload = async () => { await p.reload(); await p.waitForTimeout(700); };
  // What the roster shows, read from the Party & XP window itself
  const roster = () => p.evaluate(() => {
    openXP();
    const rows = [...document.querySelectorAll('#xpLevelRows .xp-party-row')].map(r => ({
      name: r.querySelector('.xp-name-input').value,
      pic: r.querySelector('.xp-avatar-btn').classList.contains('has-img'),
      ac: r.querySelector('[data-stat="ac"]').value, hp: r.querySelector('[data-stat="hp"]').value,
      pp: r.querySelector('[data-stat="per"]').value }));
    closeModal('xpModal');
    return rows;
  });
  const fmt = rows => rows.map(r => `${r.name}[${r.pic ? 'pic' : '-'} ac${r.ac} hp${r.hp} pp${r.pp}]`).join(' ');
  const seed = (party) => p.evaluate(({ party, png, png2 }) => {
    localStorage.removeItem('enc_party'); localStorage.removeItem('enc_parties');
    const mk = (o) => Object.assign({ id: ++uid, type: 'player', initiative: 10, ac: 15, maxHP: 30, currentHP: 30, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false }, o);
    cbs = party.map(o => mk(Object.assign({}, o, o.avatar === 'PNG' ? { avatar: png } : o.avatar === 'PNG2' ? { avatar: png2 } : {})));
    cbs.forEach(c => ensureCbDefaults(c));
    xpLevels = [5]; xpNames = []; xpAvatars = []; xpAC = []; xpHP = []; xpPassives = [];
    render(); save();
  }, { party, png: PNG, png2: PNG2 });

  // 1. From the encounter's player cards, and back after a reload
  await seed([{ name: 'Lyra', ac: 16, maxHP: 24, avatar: 'PNG', passives: { per: 14 } }, { name: 'Brakka', ac: 18, maxHP: 40, avatar: 'PNG2' }, { name: 'Tam', ac: 13, maxHP: 20 }]);
  let r = await roster();
  t('filled from the player cards: pictures and stats', fmt(r) === 'Lyra[pic ac16 hp24 pp14] Brakka[pic ac18 hp40 pp] Tam[- ac13 hp20 pp]', fmt(r));
  await reload();
  t('…and the same after a reload', fmt(await roster()) === fmt(r), fmt(await roster()));

  // 2. A picture picked in the roster reaches the player's card, and stays
  const tmp = path.join(os.tmpdir(), 'mtz-party-pic.png');
  const realPng = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 40, 30); return c.toDataURL('image/png'); });
  fs.writeFileSync(tmp, Buffer.from(realPng.split(',')[1], 'base64'));
  await p.evaluate(() => openXP());
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.click('#xpLevelRows .xp-party-row:nth-child(3) [data-action="pickXpAvatar"]')]);
  await chooser.setFiles(tmp); await p.waitForTimeout(800);
  const tam = await p.evaluate(() => ({ card: /^data:image\//.test((cbs.find(c => c.name === 'Tam') || {}).avatar || ''), cardShown: !!document.querySelector('.cb[data-id="' + cbs.find(c => c.name === 'Tam').id + '"] .cb-avatar:not(.cb-avatar-chip)') }));
  await p.evaluate(() => closeModal('xpModal'));
  t('a picture picked in the roster goes on that player\'s card too', tam.card && tam.cardShown, JSON.stringify(tam));
  await reload();
  t('…and is still there after a reload', (await roster())[2].pic);

  // 3. Removing it removes it from the card as well, so it doesn't come straight back
  await p.evaluate(() => { openXP(); });
  await p.click('#xpLevelRows .xp-party-row:nth-child(3) [data-action="clearXpAvatar"]', { timeout: 3000 }).catch(e => t('remove-picture button there', false, 'missing'));
  await p.evaluate(() => closeModal('xpModal'));
  t('removing a roster picture takes it off the card, and it stays off', !(await roster())[2].pic && await p.evaluate(() => !cbs.find(c => c.name === 'Tam').avatar));
  await reload();
  t('…after a reload too', !(await roster())[2].pic);

  // 4. Removing a middle row keeps every row's name, picture and stats together
  await p.evaluate(() => { openXP(); });
  await p.click('#xpLevelRows .xp-party-row:nth-child(2) [data-action="removeXPLevel"]', { timeout: 3000 }).catch(e => t('remove-row button there', false, 'missing'));
  await p.evaluate(() => closeModal('xpModal'));
  r = await roster();
  t('removing Brakka removes Brakka: the others keep their own picture and stats', fmt(r) === 'Lyra[pic ac16 hp24 pp14] Tam[- ac13 hp20 pp]', fmt(r));
  t('…and every list is the same length', await p.evaluate(() => [xpNames, xpAvatars, xpAC, xpHP, xpPassives].every(a => a.length === xpLevels.length)));

  // 5. A saved party loaded on its own (no cards in the encounter) keeps its pictures over a reload
  await p.evaluate((png) => {
    cbs = []; render(); save();
    localStorage.setItem('enc_parties', JSON.stringify([{ name: 'Crew', party: [{ name: 'Ari', level: 3, ac: 14, maxHP: 22, avatar: png, passives: { per: 12 } }, { name: 'Bex', level: 3, ac: 17, maxHP: 31, avatar: png }] }]));
    openXP(); loadPartyConfig(0); closeModal('xpModal');
  }, PNG);
  r = await roster();
  t('a saved party loaded with no cards shows its pictures and stats', fmt(r) === 'Ari[pic ac14 hp22 pp12] Bex[pic ac17 hp31 pp]', fmt(r));
  await reload();
  t('…and still does after a reload', fmt(await roster()) === fmt(r), fmt(await roster()));

  // 6. Blank AC/HP stay blank over a reload, then fill from a card when there is one
  await p.evaluate(() => { cbs = []; render(); save(); xpLevels = [4, 4]; xpNames = ['Kit', 'Vex']; xpAvatars = [null, null]; xpAC = [null, 15]; xpHP = [null, 27]; xpPassives = [null, null]; calcXP(); });
  await reload();
  r = await roster();
  t('blank AC and HP stay blank after a reload (they used to come back as 0)', fmt(r) === 'Kit[- ac hp pp] Vex[- ac15 hp27 pp]', fmt(r));
  await p.evaluate(() => { const c = { id: ++uid, name: 'kit ', type: 'player', initiative: 5, ac: 12, maxHP: 18, currentHP: 18, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false }; ensureCbDefaults(c); cbs.push(c); render(); save(); });
  r = await roster();
  t('…and fill from a matching card (name matched ignoring case and spaces)', r[0].ac === '12' && r[0].hp === '18', fmt(r));
  // A 0 already saved by an older version heals to blank
  await p.evaluate(() => { cbs = []; render(); save(); localStorage.setItem('enc_party', JSON.stringify({ levels: [3], names: ['Old'], ac: [0], hp: [0], passives: [null] })); });
  await reload();
  r = await roster();
  t('a 0 saved by an older version comes back blank', fmt(r) === 'Old[- ac hp pp]', fmt(r));

  // 7. Add to Encounter: the roster takes the party's stats, not those of the party before
  await p.evaluate((png) => {
    cbs = []; xpLevels = [5, 5]; xpNames = ['Old1', 'Old2']; xpAC = [11, 12]; xpHP = [99, 98]; xpAvatars = [null, null]; xpPassives = [{ per: 9 }, null]; render(); save(); calcXP();
    localStorage.setItem('enc_parties', JSON.stringify([{ name: 'Crew', party: [{ name: 'Ari', level: 3, ac: 14, maxHP: 22, avatar: png }, { name: 'Bex', level: 3, ac: 17, maxHP: 31 }] }]));
    openXP(); addPartyToEncounter(0);
  }, PNG);
  await p.waitForTimeout(150); await p.click('#mtzModalOk'); await p.waitForTimeout(250); await p.click('#mtzModalOk').catch(() => {}); await p.waitForTimeout(150);
  r = await roster();
  t('Add to Encounter: the roster shows the new party\'s own stats', fmt(r) === 'Ari[pic ac14 hp22 pp] Bex[- ac17 hp31 pp]', fmt(r));

  // 8. Save Party matches cards by name ignoring case and spaces
  await p.evaluate((png) => {
    const c = { id: ++uid, name: 'Zed', type: 'player', initiative: 5, ac: 19, maxHP: 50, currentHP: 50, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false, avatar: png };
    ensureCbDefaults(c); cbs = [c]; render(); save();
    xpLevels = [7]; xpNames = [' zed']; xpAvatars = [null]; xpAC = [null]; xpHP = [null]; xpPassives = [null];
  }, PNG);
  const built = await p.evaluate(() => buildPartyFromXP()[0]);
  t('a saved party takes AC, HP and picture from the card even when the name differs in case', built.ac === 19 && built.maxHP === 50 && /^data:image\//.test(built.avatar || ''), JSON.stringify(Object.assign({}, built, { avatar: !!built.avatar })));

  // 9. Party files: a bad picture is dropped, numbers made sane, nothing reaches the page
  const pf = path.join(os.tmpdir(), 'mtz-parties.json');
  fs.writeFileSync(pf, JSON.stringify({ type: 'mitznsimz-parties', version: 1, parties: [
    { name: 'Hostile', party: [{ name: 'Mallory', level: 99, ac: 'x', maxHP: -5, avatar: BAD, passives: { per: '13' } }, { name: 'Eve', level: 2, ac: 16, maxHP: 25, avatar: 'https://example.com/pixel.png' }] }] }));
  await p.evaluate(() => { localStorage.removeItem('enc_parties'); openXP(); });
  const fileInput = await p.$('#xpModal input[type="file"]');
  await fileInput.setInputFiles(pf); await p.waitForTimeout(400);
  await p.click('#mtzModalOk').catch(() => {});
  const imp = await p.evaluate(() => getPartyConfigs()[0]);
  t('an imported party keeps only real pictures and sane numbers', imp && imp.party[0].avatar === null && imp.party[1].avatar === null && imp.party[0].level === 20 && imp.party[0].ac === 10 && imp.party[0].maxHP === 10 && imp.party[0].passives.per === 13,
    JSON.stringify(imp));
  await p.evaluate(() => { loadPartyConfig(0); });
  t('…and loading it puts nothing into the page', await p.evaluate(() => !document.querySelector('[data-pwned]') && !window.__pwned));
  await p.evaluate(() => closeModal('xpModal'));

  // 10. A picture value from an encounter file that isn't a picture never reaches the page
  await p.evaluate((bad) => {
    const c = { id: ++uid, name: 'Evil', type: 'player', initiative: 1, ac: 10, maxHP: 5, currentHP: 5, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false, avatar: bad };
    ensureCbDefaults(c); cbs = [c]; render();
    xpLevels = [1]; xpNames = ['Ghost']; xpAvatars = [bad]; renderXPLevels();
  }, BAD);
  t('a bad picture on a card or in the roster adds no markup', await p.evaluate(() => !document.querySelector('[data-pwned]') && !cbs[0].avatar));

  // 10b. The usual first evening: the window opened once with an empty roster, then the
  // party added to the encounter, then the window opened again
  await p.evaluate(() => { localStorage.removeItem('enc_party'); cbs = []; render(); save(); xpLevels = []; xpNames = []; xpAvatars = []; xpAC = []; xpHP = []; xpPassives = []; openXP(); closeModal('xpModal'); });
  await p.evaluate((png) => {
    const mk = (o) => Object.assign({ id: ++uid, type: 'player', initiative: 10, tempHP: 0, conditions: [], concentrating: false, note: '', dead: false, absent: false }, o);
    cbs = [mk({ name: 'Nyx', ac: 15, maxHP: 28, currentHP: 28, avatar: png }), mk({ name: 'Orin', ac: 17, maxHP: 35, currentHP: 35, avatar: png })];
    cbs.forEach(c => ensureCbDefaults(c)); render(); save();
  }, PNG);
  r = await roster();
  t('opened again after adding the party: names, pictures and stats from the cards (the empty rows from before used to wipe the names)', fmt(r) === 'Nyx[pic ac15 hp28 pp] Orin[pic ac17 hp35 pp]', fmt(r));

  // 11. Out of room: the party is still saved, without its pictures
  const quota = await p.evaluate((png) => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (/enc_party$/.test(k) && /avatars/.test(v)) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); };
    try { xpLevels = [6]; xpNames = ['Quill']; xpAvatars = [png]; xpAC = [14]; xpHP = [33]; xpPassives = [null]; persistParty(); }
    finally { Storage.prototype.setItem = real; }
    const s = JSON.parse(localStorage.getItem('enc_party'));
    return s && s.names[0] === 'Quill' && s.ac[0] === 14 && !s.avatars;
  }, PNG);
  t('with storage full, the party is saved without its pictures rather than not at all', quota);

  // 12. Existing data stays as it was (v1.144): everything the live v1.127.1 saved — a
  // mid-fight encounter with conditions, repeat saves, exhaustion, an Other label, spell
  // slots and innate spells; a 12-strong party with long names; a group of 120 goblins;
  // a library entry — loads and saves back unchanged under the new checks.
  {
    const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'saved-v1.127.1.json'), 'utf8'));
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await c2.addInitScript(d => { if (!sessionStorage.getItem('seeded')) { for (const k in d) { localStorage.setItem(k, d[k]); localStorage.setItem('dev_' + k, d[k]); } sessionStorage.setItem('seeded', '1'); } }, saved);
    const q = await c2.newPage(); const e2 = []; q.on('pageerror', e => e2.push(e.message));
    await q.goto(url); await q.waitForTimeout(900);
    const now = await q.evaluate(() => { save(); persistParty(); saveGroups(loadGroups());
      return Object.fromEntries(['enc_state', 'enc_groups', 'enc_parties', 'enc_party', 'enc_library'].map(k => [k, localStorage.getItem(k)])); });
    const norm = s => { const o = JSON.parse(s); if (o && o.combatLog) delete o.combatLog; return JSON.stringify(o); };
    const changed = Object.keys(now).filter(k => norm(now[k]) !== norm(saved[k]));
    t('data saved by the live v1.127.1 loads and saves back unchanged (encounter, groups, parties, roster, library)', changed.length === 0 && !e2.length, 'changed: ' + changed.join(', ') + ' ' + e2.join(' | '));
    await c2.close();
  }

  t('no page errors', errs.length === 0, errs.join(' | '));

  let pass = 0, fail = 0;
  for (const x of results) {
    if (x.ok) pass++; else fail++;
    console.log((x.ok ? '  ✓ ' : '  ✗ ') + x.name + (x.ok || !x.detail ? '' : '  → ' + x.detail));
  }
  console.log(`Party: ${pass} passed, ${fail} failed (${path.basename(target)})`);
  console.log(fail ? '✗ party roster problems' : '✓ party roster clean');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
