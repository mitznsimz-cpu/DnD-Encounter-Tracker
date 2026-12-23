// Stat block and spell export (added v1.147).
// Any monster or spell can be exported as a printable page, plain text,
// Markdown or the tracker's own JSON. Text and Markdown must read straight back
// through Parse Block and the spell reader; JSON goes back in through Import,
// bringing the mini photo when it was included (and only a real picture). The
// printable page must print only itself, and everything a stat block shows
// stays text. This walks each format, each button and each way back in.
// Usage: node tests/run-export.js <file.html> [dev|prod]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const target = process.argv[2] || 'tracker.html';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8DwnwEJMBIWAADy/gP9E0jw7wAAAABJRU5ErkJggg==';
const BAD = `x" data-xss="1" onerror="window.__xss=1" y="`;

(async () => {
  const browser = require('./_consent')(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const errs = []; ctx.on('weberror', e => errs.push(e.error().message));
  const p = await ctx.newPage();
  await p.goto('file://' + path.resolve(target)); await p.waitForTimeout(600);
  const results = [];
  const t = (name, ok, detail) => results.push({ name, ok: !!ok, detail });
  const ev = (fn, arg) => p.evaluate(fn, arg);

  // Monsters and spells to export
  await ev((png) => {
    try { dismissWelcome(); } catch (e) {}
    window.__X = {
      dragon: { slug: 'x-dragon', name: 'Lib Dragon', size: 'Large', type: 'dragon', subtype: 'chromatic', alignment: 'lawful evil',
        armor_class: 18, armor_desc: 'natural armor', hit_points: 178, hit_dice: '17d10+85', speed: { walk: 40, fly: 80, swim: 40 },
        strength: 23, dexterity: 10, constitution: 21, intelligence: 14, wisdom: 11, charisma: 19, dexterity_save: 4, constitution_save: 9,
        skills: { perception: 10, stealth: 4 }, damage_vulnerabilities: 'thunder', damage_resistances: 'cold', damage_immunities: 'fire',
        condition_immunities: 'frightened', senses: 'blindsight 30 ft., darkvision 120 ft., passive Perception 20', languages: 'Common, Draconic',
        challenge_rating: '10',
        special_abilities: [{ name: 'Amphibious', desc: 'The dragon can breathe air and water.' }, { name: 'Legendary Resistance (3/Day)', desc: 'If the dragon fails a saving throw, it can choose to succeed instead.' }],
        actions: [{ name: 'Multiattack', desc: 'The dragon makes three attacks: one with its bite and two with its claws.' },
          { name: 'Bite', desc: 'Melee Weapon Attack: +10 to hit, reach 10 ft., one target. Hit: 17 (2d10 + 6) piercing damage.', attack_bonus: 10 },
          { name: 'Fire Breath (Recharge 5-6)', desc: 'The dragon exhales fire in a 60-foot cone. Each creature in that area must make a DC 18 Dexterity saving throw, taking 63 (18d6) fire damage on a failed save, or half as much damage on a successful one.' }],
        bonus_actions: [{ name: 'Tail Flick', desc: 'The dragon flicks its tail.' }],
        reactions: [{ name: 'Wing Guard', desc: 'The dragon adds 2 to its AC against one melee attack that would hit it.' }],
        legendary_desc: 'The dragon can take 3 legendary actions, choosing from the options below.',
        legendary_actions: [{ name: 'Detect', desc: 'The dragon makes a Wisdom (Perception) check.' }, { name: 'Tail Attack', desc: 'The dragon makes a tail attack.' }],
        document__title: 'Systems Reference Document 5.1' },
      goblin: { slug: 'x-goblin', name: 'Goblin', size: 'Small', type: 'humanoid', subtype: 'goblinoid', alignment: 'neutral evil', armor_class: 15,
        armor_desc: 'leather armor, shield', hit_points: 7, hit_dice: '2d6', speed: { walk: 30 }, strength: 8, dexterity: 14, constitution: 10,
        intelligence: 10, wisdom: 8, charisma: 8, skills: { stealth: 6 }, senses: 'darkvision 60 ft., passive Perception 9', languages: 'Common, Goblin',
        challenge_rating: '1/4', special_abilities: [{ name: 'Nimble Escape', desc: 'The goblin can take the Disengage or Hide action as a bonus action on each of its turns.' }],
        actions: [{ name: 'Scimitar', desc: 'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) slashing damage.' }],
        document__title: 'Systems Reference Document 5.1' },
      stampede: { slug: 'custom_x_stampede_1', name: 'Stampede', size: 'Huge', type: 'swarm of Large beasts', alignment: 'unaligned', armor_class: 10,
        hit_points: 60, hit_dice: '8d12+8', speed: { walk: 50 }, strength: 20, dexterity: 10, constitution: 12, intelligence: 2, wisdom: 10, charisma: 4,
        challenge_rating: '0', hazard: true, special_abilities: [{ name: 'Swarm', desc: 'The stampede can occupy other creatures’ spaces.' }],
        actions: [{ name: 'Trample', desc: 'Each creature in the stampede’s path must make a DC 14 Dexterity saving throw.' }],
        document__title: 'Custom Monster', _custom: true, isCustom: true },
      fireball: { name: 'Fireball', slug: 'x-fireball', level: '3rd-level', level_int: 3, school: 'evocation', casting_time: '1 action', range: '150 feet',
        components: 'V, S, M', material: 'A tiny ball of bat guano and sulfur.', duration: 'Instantaneous', ritual: 'no',
        desc: 'A bright streak flashes from your pointing finger.\nThe fire spreads around corners.',
        higher_level: 'When you cast this spell using a spell slot of 4th level or higher, the damage increases by 1d6 for each slot level above 3rd.',
        dnd_class: 'Sorcerer, Wizard', document__title: 'Systems Reference Document 5.1' },
      thoughts: { name: 'Detect Thoughts', level: '2nd-level', level_int: 2, school: 'divination', casting_time: '1 action', range: 'Self',
        components: 'V, S, M', material: 'a copper piece', duration: 'Concentration, up to 1 minute', ritual: true,
        desc: 'For the duration, you can read the thoughts of certain creatures.', dnd_class: 'Bard', document__title: 'SRD' },
      bolt: { name: 'Fire Bolt', level: 'Cantrip', level_int: 0, school: 'evocation', casting_time: '1 action', range: '120 feet', components: 'V, S',
        duration: 'Instantaneous', desc: 'You hurl a mote of fire at a creature or object within range.' },
    };
    monsterDB.push(__X.dragon, __X.goblin, __X.stampede); dbReady = true;
    spellDB['fireball'] = __X.fireball; spellVariants['fireball'] = [__X.fireball];
  }, PNG);
  await ev(async (png) => { await setMiniPhoto('x-goblin', png); }, PNG);

  // ── 1. Plain text and Markdown read straight back (Parse Block) ──
  const rt = await ev(() => {
    const pick = r => JSON.stringify([r.name, r.size, r.type, r.subtype, r.alignment, r.armor_class, r.armor_desc, r.hit_points, r.hit_dice,
      r.strength, r.dexterity, r.constitution, r.intelligence, r.wisdom, r.charisma, r.damage_vulnerabilities, r.damage_resistances,
      r.damage_immunities, r.condition_immunities, r.senses, r.languages, String(r.challenge_rating),
      (r.special_abilities || []).map(a => a.name + ':' + a.desc), (r.actions || []).map(a => a.name + ':' + a.desc),
      (r.bonus_actions || []).map(a => a.name), (r.reactions || []).map(a => a.name), (r.legendary_actions || []).map(a => a.name + ':' + a.desc),
      r.legendary_desc || null]);
    const out = {};
    for (const k of ['dragon', 'goblin', 'stampede']) {
      const m = __X[k], want = pick(m);
      const t = parseStatBlock(monsterToText(m)), md = parseStatBlock(monsterToMarkdown(m));
      out[k] = { text: pick(t) === want, md: pick(md) === want, tw: pick(t), want, mw: pick(md),
        saves: [t.saving_throws, md.saving_throws], skills: [t.skills, md.skills], speed: [t.speed, md.speed], hazard: [!!t.hazard, !!md.hazard] };
    }
    return out;
  });
  for (const k of ['dragon', 'goblin', 'stampede']) {
    t(`plain text reads back through Parse Block: ${k}`, rt[k].text, rt[k].text ? '' : rt[k].tw + ' ≠ ' + rt[k].want);
    t(`Markdown reads back through Parse Block: ${k}`, rt[k].md, rt[k].md ? '' : rt[k].mw + ' ≠ ' + rt[k].want);
  }
  t('saves, skills and speeds come back in both formats', rt.dragon.saves.every(x => x === 'Dex +4, Con +9') &&
    rt.dragon.skills.every(x => x === 'Perception +10, Stealth +4') && rt.dragon.speed.every(x => x === '40 ft., fly 80 ft., swim 40 ft.'),
    JSON.stringify([rt.dragon.saves, rt.dragon.skills, rt.dragon.speed]));
  t('a hazard stays a hazard through text and Markdown', rt.stampede.hazard.every(Boolean) && !rt.goblin.hazard.some(Boolean), JSON.stringify(rt.stampede.hazard));

  const sp = await ev(() => {
    const pick = r => JSON.stringify([r.name, +r.level, String(r.school).toLowerCase(), r.casting_time, r.range, r.components, r.material || null,
      r.duration, !!r.concentration, !!r.ritual, r.desc, r.higher_level || null, r.dnd_class || null]);
    const want = { fireball: JSON.stringify(['Fireball', 3, 'evocation', '1 action', '150 feet', 'V, S, M', 'A tiny ball of bat guano and sulfur.', 'Instantaneous', false, false,
        'A bright streak flashes from your pointing finger.\nThe fire spreads around corners.', __X.fireball.higher_level, 'Sorcerer, Wizard']),
      thoughts: JSON.stringify(['Detect Thoughts', 2, 'divination', '1 action', 'Self', 'V, S, M', 'a copper piece', 'Concentration, up to 1 minute', true, true,
        'For the duration, you can read the thoughts of certain creatures.', null, 'Bard']),
      bolt: JSON.stringify(['Fire Bolt', 0, 'evocation', '1 action', '120 feet', 'V, S', null, 'Instantaneous', false, false,
        'You hurl a mote of fire at a creature or object within range.', null, null]) };
    const out = {};
    for (const k of Object.keys(want)) out[k] = { text: pick(parseSpellBlock(spellToText(__X[k]))), md: pick(parseSpellBlock(spellToMarkdown(__X[k]))), want: want[k] };
    // The spell reader on an SRD spell pasted in the usual layout (v1.147 fixes)
    const pasted = parseSpellBlock('Hold Person\n2nd-level enchantment\nCasting Time: 1 action\nRange: 60 feet\nComponents: V, S, M (a small, straight piece of iron)\nDuration: Concentration, up to 1 minute\nChoose a humanoid that you can see within range.\nAt Higher Levels. When you cast this spell using a spell slot of 3rd level or higher, you can target one additional humanoid.');
    const inst = parseSpellBlock('Shatter\n2nd-level evocation\nCasting Time: 1 action\nRange: 60 feet\nComponents: V, S, M (a chip of mica)\nDuration: Instantaneous\nA sudden loud ringing noise erupts.');
    out.pasted = { dur: pasted.duration, hl: pasted.higher_level, inst: inst.duration };
    return out;
  });
  for (const k of ['fireball', 'thoughts', 'bolt']) {
    t(`spell as plain text reads back through the spell reader: ${k}`, sp[k].text === sp[k].want, sp[k].text + ' ≠ ' + sp[k].want);
    t(`spell as Markdown reads back through the spell reader: ${k}`, sp[k].md === sp[k].want, sp[k].md + ' ≠ ' + sp[k].want);
  }
  t('spell reader keeps whole durations ("Instantaneous", "1 minute")', sp.pasted.dur === 'Concentration, up to 1 minute' && sp.pasted.inst === 'Instantaneous', JSON.stringify(sp.pasted));
  t('spell reader finds "At Higher Levels." written with a full stop', /^When you cast this spell using a spell slot of 3rd level/.test(sp.pasted.hl || ''), sp.pasted.hl);

  // ── 2. The Export dialog: on every stat block and spell view ──
  const dlg = await ev(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const vis = id => { const e = document.getElementById(id); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; };
    const state = () => ({ copy: vis('exportCopyBtn'), dl: vis('exportDownloadBtn'), print: vis('exportPrintBtn'), photo: vis('exportPhotoRow'),
      photoOff: document.getElementById('exportPhoto').disabled, preview: vis('exportPreview'), text: document.getElementById('exportPreview').textContent });
    const out = {};
    openMonsterSearch(); showStatBlock('x-goblin'); await w(50);
    out.dbBtn = !!document.querySelector('#sbContent [data-action="exportSB"]');
    document.querySelector('#sbContent [data-action="exportSB"]').click(); await w(50);
    out.open = document.getElementById('exportModal').classList.contains('on');
    out.title = document.getElementById('exportTitle').textContent;
    out.print = state();
    document.querySelector('#exportModal [data-fmt="text"]').click(); await w(20); out.text = state();
    document.querySelector('#exportModal [data-fmt="json"]').click(); await w(20); out.json = state();
    closeExport(); closeSBPanel();
    // A monster with no photo: no photo choice
    openExport('monster', 'x-dragon'); await w(20); out.noPhoto = state(); closeExport();
    // The card's stat block panel
    cbs = []; addFromStatBlock('x-dragon'); render(); await w(50);
    toggleSB(cbs[0].id); await w(80);
    const cb = document.querySelector('#cbSBPanel [data-action="exportSB"]');
    out.cardSlug = cb && cb.dataset.slug; if (cb) cb.click(); await w(30);
    out.cardTitle = document.getElementById('exportTitle').textContent; closeExport(); toggleSB(cbs[0].id);
    // The spell pop-up and the spell list
    showSpell('fireball'); await w(30);
    document.querySelector('#sppop [data-action="exportSppop"]').click(); await w(30);
    out.popTitle = document.getElementById('exportTitle').textContent; closeExport(); closeSppop();
    openSpellEditor(); showSpellStatBlock('Fireball'); await w(30);
    document.querySelector('#spellSBPanel [data-action="exportSpellSB"]').click(); await w(30);
    out.listTitle = document.getElementById('exportTitle').textContent;
    document.querySelector('#exportModal [data-fmt="md"]').click(); await w(20); out.spellMd = state();
    closeExport(); closeSpellPanel();
    return out;
  });
  t('Export opens from the Monster DB stat block', dlg.dbBtn && dlg.open && dlg.title === 'Export Goblin', dlg.title);
  t('Printable shows only "Open printable page", with the photo choice', dlg.print.print && !dlg.print.copy && !dlg.print.dl && dlg.print.photo && !dlg.print.photoOff && !dlg.print.preview, JSON.stringify(dlg.print));
  t('Plain text shows Copy and Download and a preview; the photo choice is off', dlg.text.copy && dlg.text.dl && !dlg.text.print && dlg.text.photoOff && /^Goblin\nSmall humanoid \(goblinoid\), neutral evil/.test(dlg.text.text), JSON.stringify(dlg.text).slice(0, 200));
  t('JSON can carry the photo; the preview names it rather than showing it', !dlg.json.photoOff && /"\(the mini photo\)"/.test(dlg.json.text) && !/base64/.test(dlg.json.text), dlg.json.text.slice(0, 120));
  t('a monster without a photo gets no photo choice', !dlg.noPhoto.photo, JSON.stringify(dlg.noPhoto));
  t('Export opens from a card\'s stat block, for that monster', dlg.cardSlug === 'x-dragon' && dlg.cardTitle === 'Export Lib Dragon', JSON.stringify([dlg.cardSlug, dlg.cardTitle]));
  t('Export opens from the spell pop-up and the spell list', dlg.popTitle === 'Export Fireball' && dlg.listTitle === 'Export Fireball' && /^#### Fireball/.test(dlg.spellMd.text), JSON.stringify([dlg.popTitle, dlg.listTitle]));

  // ── 3. Download and Copy ──
  await ev(() => { openExport('monster', 'x-goblin'); exportPickFormat('text'); });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#exportDownloadBtn')]);
  const dlText = fs.readFileSync(await dl.path(), 'utf8');
  t('Download saves the text, named after the monster', dl.suggestedFilename() === 'Goblin.txt' && /^Goblin\n/.test(dlText) && /Source: Systems Reference Document 5\.1\n$/.test(dlText), dl.suggestedFilename());
  await ev(() => exportPickFormat('json'));
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#exportDownloadBtn')]);
  const json = JSON.parse(fs.readFileSync(await dl2.path(), 'utf8'));
  t('JSON download is a custom-monster file with the photo, under a custom slug', dl2.suggestedFilename() === 'Goblin.json' && json.type === 'mitznsimz-custom-monsters' &&
    json.monsters.length === 1 && json.monsters[0].slug === 'custom_x_goblin' && json.monsters[0].name === 'Goblin' &&
    json.monsters[0].document__title === 'Systems Reference Document 5.1' && json.photos && json.photos.custom_x_goblin === PNG, JSON.stringify(Object.keys(json)));
  const copied = await ev(async () => {
    let got = null; const orig = navigator.clipboard && navigator.clipboard.writeText;
    try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async s => { got = s; } }, configurable: true }); } catch (e) {}
    exportPickFormat('md'); await exportCopy(); await new Promise(r => setTimeout(r, 30));
    closeExport();
    return got;
  });
  t('Copy puts the Markdown on the clipboard', /^___\n> ## Goblin\n/.test(copied || ''), (copied || '').slice(0, 40));

  // ── 4. JSON back in through Import, with the photo ──
  const tmp = path.join(require('os').tmpdir(), 'goblin-export.json');
  fs.writeFileSync(tmp, JSON.stringify(json));
  const imp1 = async () => {
    const [ch] = await Promise.all([p.waitForEvent('filechooser'), ev(() => importCustomMonsters())]);
    await ch.setFiles(tmp); await p.waitForTimeout(500);
    return ev(async () => ({ msg: document.getElementById('mtzModalBg').classList.contains('on') ? document.getElementById('mtzModalBg').innerText : '',
      count: getCustomMonsters().filter(m => m.slug === 'custom_x_goblin').length, inDB: !!findMonster('custom_x_goblin'),
      original: findMonster('x-goblin') && !findMonster('x-goblin')._custom, photo: await getMiniPhoto('custom_x_goblin') }));
  };
  const i1 = await imp1();
  await ev(() => mtzModalClose(true));
  t('Import adds the exported monster as a custom copy, leaving the original', i1.count === 1 && i1.inDB && i1.original, JSON.stringify(i1).slice(0, 200));
  t('Import brings the mini photo with it', i1.photo === PNG && /1 mini photo\(s\) added/.test(i1.msg), i1.msg);
  const i2 = await imp1();
  await ev(() => mtzModalClose(true));
  t('importing the same file again adds nothing', i2.count === 1 && /0 monster\(s\) imported/.test(i2.msg) && !/mini photo/.test(i2.msg), i2.msg);
  // A file whose photo isn't one of the tracker's pictures
  fs.writeFileSync(tmp, JSON.stringify({ type: 'mitznsimz-custom-monsters', version: 1, monsters: [{ slug: 'custom_x_evil', name: 'Evil' }],
    photos: { custom_x_evil: 'data:image/svg+xml;base64,PHN2Zy8+', other_slug: PNG } }));
  const [ch3] = await Promise.all([p.waitForEvent('filechooser'), ev(() => importCustomMonsters())]);
  await ch3.setFiles(tmp); await p.waitForTimeout(500);
  const i3 = await ev(async () => ({ evil: await getMiniPhoto('custom_x_evil'), other: hasMiniPhoto('other_slug'), added: !!findMonster('custom_x_evil') }));
  await ev(() => mtzModalClose(true));
  t('a photo that isn\'t a real picture, or isn\'t for a monster in the file, is not kept', i3.added && i3.evil === null && !i3.other, JSON.stringify(i3));
  // Spells
  const spJSON = await ev(() => spellToJSON(__X.thoughts));
  fs.writeFileSync(tmp, spJSON);
  const [ch4] = await Promise.all([p.waitForEvent('filechooser'), ev(() => importCustomSpells())]);
  await ch4.setFiles(tmp); await p.waitForTimeout(400);
  const i4 = await ev(() => { const s = getCustomSpells().find(x => x.name === 'Detect Thoughts'); return s && { slug: s.slug, custom: s._custom, inDB: !!spellDB['detect thoughts'] }; });
  await ev(() => { try { mtzModalClose(true); } catch (e) {} });
  t('a spell\'s JSON imports as a custom spell', i4 && i4.slug === 'custom_detect_thoughts' && i4.custom && i4.inDB, JSON.stringify(i4));

  // ── 5. The printable page, and the encounter sheet ──
  const ps = await ev(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    openExport('monster', 'x-goblin'); exportPickFormat('print'); exportPrint(); await w(150);
    const sheet = document.getElementById('printSheet');
    const out = { on: sheet.classList.contains('on'), bodyChild: sheet.parentElement === document.body, printing: document.body.classList.contains('ps-printing'),
      single: document.getElementById('psPages').classList.contains('single'), photo: document.querySelectorAll('#psPages .ps-photo').length,
      name: (document.querySelector('#psPages .ps-name') || {}).textContent, source: (document.querySelector('#psPages .ps-src') || {}).textContent,
      dialogClosed: !document.getElementById('exportModal').classList.contains('on') };
    document.getElementById('psPhoto').click(); await w(80);
    out.photoOff = document.querySelectorAll('#psPages .ps-photo').length;
    psClose();
    out.closed = !sheet.classList.contains('on') && !document.body.classList.contains('ps-printing') && !document.getElementById('psPages').innerHTML;
    return out;
  });
  t('Printable opens the sheet, with the photo, and closes the dialog', ps.on && ps.bodyChild && ps.printing && ps.single && ps.photo === 1 && ps.name === 'Goblin' && ps.dialogClosed, JSON.stringify(ps));
  t('the printable stat block keeps its Source line', ps.source === 'Source: Systems Reference Document 5.1', ps.source);
  t('the sheet\'s "Mini photos" switch takes the photo off; closing tidies up', ps.photoOff === 0 && ps.closed, JSON.stringify([ps.photoOff, ps.closed]));

  await ev(() => { openExport('spell', __X.fireball); exportPickFormat('print'); exportPrint(); });
  await p.waitForTimeout(150);
  await p.emulateMedia({ media: 'print' });
  const pm = await ev(() => ({
    others: [...document.body.children].filter(e => e.id !== 'printSheet' && getComputedStyle(e).display !== 'none').map(e => e.id || e.className).slice(0, 5),
    sheet: getComputedStyle(document.getElementById('printSheet')).display, bar: getComputedStyle(document.querySelector('.ps-bar')).display,
    card: !!document.querySelector('#psPages .ps-sp'), hl: /At Higher Levels\./.test(document.getElementById('psPages').textContent) }));
  await p.emulateMedia({ media: 'screen' });
  t('printing shows the sheet alone, without its toolbar', pm.others.length === 0 && pm.sheet === 'block' && pm.bar === 'none', JSON.stringify(pm));
  t('a spell prints as a spell card', pm.card && pm.hl, JSON.stringify(pm));
  await ev(() => psClose());

  const enc = await ev(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    cbs = []; ['x-goblin', 'x-dragon', 'x-goblin', 'x-goblin'].forEach(s => addFromStatBlock(s));
    cbs.push(Object.assign({ id: ++uid, name: 'Aria', type: 'player', initiative: 15, ac: 16, maxHP: 30, currentHP: 30, tempHP: 0, conditions: [] }));
    cbs.forEach(c => ensureCbDefaults(c)); render();
    document.querySelector('[data-action="mPrintEncounter"]').click(); await w(200);
    const names = [...document.querySelectorAll('#psPages .ps-sb .ps-name')].map(e => e.childNodes[0].textContent.trim());
    const out = { names, counts: [...document.querySelectorAll('#psPages .ps-count')].map(e => e.textContent), title: document.getElementById('psTitle').textContent,
      photos: document.querySelectorAll('#psPages .ps-photo').length, two: !!document.querySelector('#psPages .ps-sb.two'),
      single: document.getElementById('psPages').classList.contains('single') };
    psClose();
    cbs = []; render();
    document.querySelector('[data-action="mPrintEncounter"]').click(); await w(80);
    out.emptyMsg = document.getElementById('mtzModalBg').classList.contains('on') ? document.getElementById('mtzModalBg').innerText : '';
    out.emptySheet = document.getElementById('printSheet').classList.contains('on');
    mtzModalClose(true);
    return out;
  });
  t('the encounter sheet shows each creature with a stat block once, with its count', JSON.stringify(enc.names) === JSON.stringify(['Goblin', 'Lib Dragon']) || JSON.stringify(enc.names.slice().sort()) === JSON.stringify(['Goblin', 'Lib Dragon']),
    JSON.stringify(enc));
  t('the encounter sheet marks "×3 in this fight" and brings the photo', enc.counts.length === 1 && enc.counts[0] === '×3 in this fight' && enc.photos === 1 && !enc.single, JSON.stringify(enc));
  t('a long stat block takes two columns across the page', enc.two, JSON.stringify(enc));
  t('with no stat blocks in the fight, it says so instead of printing a blank page', /No one in this encounter has a stat block/.test(enc.emptyMsg) && !enc.emptySheet, enc.emptyMsg);

  // ── 6. Hostile values stay text; Escape closes ──
  const hx = await ev(async (bad) => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const m = { slug: 'x-hostile', name: '<img src=x data-xss=1>' + bad, size: bad, type: '<b data-xss=1>', alignment: bad, armor_class: bad, armor_desc: bad,
      hit_points: bad, hit_dice: bad, speed: { walk: bad, '<i data-xss=1>': 5 }, strength: bad, skills: { ['<u data-xss=1>']: 2 }, senses: bad, languages: bad, challenge_rating: bad,
      special_abilities: [{ name: bad, desc: '<script data-xss=1>window.__xss=1</script>' }], actions: [{ name: '<a data-xss=1>', desc: bad }],
      legendary_desc: bad, legendary_actions: [{ name: '', desc: '<p data-xss=1>' }], document__title: bad };
    monsterDB.push(m);
    const s = { name: '<b data-xss=1>' + bad, level: bad, school: bad, casting_time: bad, range: bad, components: bad, duration: bad, desc: '<img src=x data-xss=1>', higher_level: bad, dnd_class: bad, document__title: bad };
    openPrintSheet({ title: 'Hostile', items: [{ kind: 'monster', m, count: 2 }, { kind: 'spell', s }] }); await w(120);
    const out = { inSheet: document.querySelectorAll('#psPages [data-xss]').length, ran: !!window.__xss };
    psClose();
    openExport('monster', 'x-hostile'); exportPickFormat('text'); await w(20);
    out.inDialog = document.querySelectorAll('#exportModal [data-xss]').length;
    out.title = document.getElementById('exportTitle').textContent.startsWith('Export <img');
    const ke = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    document.getElementById('exportModal').dispatchEvent(ke);
    out.escClosed = !document.getElementById('exportModal').classList.contains('on');
    openEncounterSheet; openPrintSheet({ title: 'x', items: [{ kind: 'monster', m: __X.goblin, count: 1 }] }); await w(60);
    document.getElementById('printSheet').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    out.escSheet = !document.getElementById('printSheet').classList.contains('on');
    monsterDB.splice(monsterDB.indexOf(m), 1);
    return out;
  }, BAD);
  t('hostile values in a stat block or spell print as text', hx.inSheet === 0 && !hx.ran, JSON.stringify(hx));
  t('hostile values stay text in the Export dialog', hx.inDialog === 0 && hx.title, JSON.stringify(hx));
  t('Escape closes the dialog and the printable page', hx.escClosed && hx.escSheet, JSON.stringify(hx));


  // ── 7. 5etools in and out, and Obsidian (v1.148) ──
  const brew = path.resolve(__dirname, 'fixtures', '5etools_homebrew_sample.json');
  const [ch5] = await Promise.all([p.waitForEvent('filechooser'), ev(() => importCustomMonsters())]);
  await ch5.setFiles(brew); await p.waitForTimeout(400);
  const fe = await ev(() => {
    const msg = document.getElementById('mtzModalBg').classList.contains('on') ? document.getElementById('mtzModalBg').innerText : '';
    const c = getCustomMonsters(), by = n => c.find(m => m.name === n), w = by('Cinder Warden'), sw = by('Mire Skitterlings'), cp = by('Ashen Warden Initiate');
    const sps = getCustomSpells(), lat = sps.find(x => x.name === 'Ember Lattice'), qh = sps.find(x => x.name === 'Quiet Hearth');
    const txt = a => (a || []).map(x => x.name + '. ' + x.desc).join('\n');
    return { msg, n: c.filter(m => /mnstestbrew/.test(m.slug)).length, borrowed: !!by('Borrowed Brute'),
      w: w && { slug: w.slug, inDB: !!findMonster(w.slug), size: w.size, type: w.type, sub: w.subtype, al: w.alignment, ac: w.armor_class, acd: w.armor_desc,
        hp: w.hit_points, hd: w.hit_dice, speed: w.speed, con: w.constitution_save, wis: w.wisdom_save, skills: w.skills, res: w.damage_resistances,
        imm: w.damage_immunities, ci: w.condition_immunities, senses: w.senses, langs: w.languages, cr: w.challenge_rating, src: w.document__title,
        traits: txt(w.special_abilities), actions: txt(w.actions), bonus: txt(w.bonus_actions), reactions: txt(w.reactions), legendary: w.legendary_actions.map(x => x.name) },
      sw: sw && { type: sw.type, speed: sw.speed, trait: txt(sw.special_abilities), act: txt(sw.actions) },
      cp: cp && { hp: cp.hit_points, hd: cp.hit_dice, cr: cp.challenge_rating, actions: cp.actions.length, ac: cp.armor_class },
      lat: lat && { level: lat.level, school: lat.school, ct: lat.casting_time, range: lat.range, comps: lat.components, dur: lat.duration, conc: lat.requires_concentration,
        cls: lat.dnd_class, desc: lat.desc, hl: lat.higher_level, slug: lat.slug, inDB: !!spellDB['ember lattice'] },
      qh: qh && { level: qh.level, school: qh.school, ct: qh.casting_time, range: qh.range, comps: qh.components, dur: qh.duration, ritual: qh.ritual } };
  });
  await ev(() => mtzModalClose(true));
  t('5etools file: Import brings in its creatures and spells, and says what it skipped',
    fe.n === 3 && !fe.borrowed && /3 monster\(s\) and 2 spell\(s\) imported from 5etools/.test(fe.msg) && /1 skipped: they build on a creature from a book that isn’t in this file/.test(fe.msg), fe.msg);
  t('5etools creature: size, type and tags, alignment, AC with its armour, HP and dice', fe.w && fe.w.inDB && fe.w.size === 'Large' && fe.w.type === 'elemental' && fe.w.sub === 'fire' &&
    fe.w.al === 'lawful neutral' && fe.w.ac === 16 && fe.w.acd === 'plate armor' && fe.w.hp === 119 && fe.w.hd === '14d10 + 42' && fe.w.slug === 'custom_cinder_warden_mnstestbrew', JSON.stringify(fe.w).slice(0, 300));
  t('5etools creature: speeds (numbers only, as the tracker keeps them), saves, skills, defences with notes, senses and passive, CR, source',
    JSON.stringify(fe.w.speed) === '{"walk":30,"fly":40}' && fe.w.con === 7 && fe.w.wis === 5 && JSON.stringify(fe.w.skills) === '{"perception":5,"sleight_of_hand":4}' &&
    fe.w.res === 'cold; bludgeoning, piercing, slashing from nonmagical attacks' && fe.w.imm === 'fire, poison' && fe.w.ci === 'exhaustion, poisoned' &&
    fe.w.senses === 'darkvision 60 ft., passive Perception 15' && fe.w.langs === 'Common, Ignan' && fe.w.cr === '7' && fe.w.src === 'MitzNSimz Test Brew', JSON.stringify(fe.w).slice(0, 500));
  t('5etools tags become plain words: attacks, hits, damage, DCs, recharge',
    /Brand\. Melee Weapon Attack: \+7 to hit, reach 10 ft\., one target\. Hit: 13 \(2d8 \+ 4\) slashing damage plus 4 \(1d8\) fire damage\./.test(fe.w.actions) &&
    /Flare \(Recharge 5–6\)\. Each creature in a 15-foot cone must make a DC 14 Dexterity saving throw/.test(fe.w.actions) && !/\{@/.test(JSON.stringify(fe.w)), fe.w.actions);
  t('5etools spellcasting lands where the file says (here, the actions), with its spells by frequency',
    /Spellcasting\. The warden casts spells, using Wisdom as the spellcasting ability \(spell save DC 13\):\nAt will: light, produce flame\n1\/day each: burning hands, shield/.test(fe.w.actions) &&
    !/Spellcasting/.test(fe.w.traits), fe.w.actions);
  t('5etools: bonus actions, reactions and legendary actions come through',
    /^Stoke\. /.test(fe.w.bonus) && /^Ash Veil\. /.test(fe.w.reactions) && JSON.stringify(fe.w.legendary) === '["Step","Brand (Costs 2 Actions)"]', JSON.stringify([fe.w.bonus, fe.w.reactions, fe.w.legendary]));
  t('5etools swarm, "climb equal to walking", lists and newer attack rolls', fe.sw && fe.sw.type === 'swarm of Tiny beasts' && fe.sw.speed.climb === 20 && fe.sw.speed.swim === 30 &&
    /\n• It moves through gaps an inch wide\.\n• Muddy\. It leaves a slick trail\./.test(fe.sw.trait) && /Bites\. Melee Attack Roll: \+4, reach 5 ft\. Hit: 7 \(2d6\) piercing damage\./.test(fe.sw.act), JSON.stringify(fe.sw));
  t('5etools: a creature built on another in the same file comes in complete', fe.cp && fe.cp.hp === 60 && fe.cp.hd === '8d10 + 16' && fe.cp.cr === '4' && fe.cp.actions === 4 && fe.cp.ac === 16, JSON.stringify(fe.cp));
  t('5etools spell: level, school, time, range, components, concentration, classes, higher levels', fe.lat && fe.lat.inDB && fe.lat.level === '2nd-level' && fe.lat.school === 'Evocation' &&
    fe.lat.ct === '1 action' && fe.lat.range === '60 feet' && fe.lat.comps === 'V, S, M (a pinch of soot)' && fe.lat.dur === 'Concentration, up to 1 minute' && fe.lat.conc === true &&
    fe.lat.cls === 'Sorcerer, Wizard' && /taking 3d6 fire damage/.test(fe.lat.desc) && fe.lat.hl === 'The damage increases by 1d6 for each slot level above 2nd.' && fe.lat.slug === 'custom_ember_lattice', JSON.stringify(fe.lat));
  t('5etools cantrip ritual with an area range and a costed material', fe.qh && fe.qh.level === 'Cantrip' && fe.qh.school === 'Conjuration' && fe.qh.ct === '10 minutes' &&
    fe.qh.range === 'Self (15-foot radius)' && fe.qh.comps === 'S, M (a warm stone worth 5 gp)' && fe.qh.dur === '8 hours' && fe.qh.ritual === true, JSON.stringify(fe.qh));
  const [ch6] = await Promise.all([p.waitForEvent('filechooser'), ev(() => importCustomSpells())]);
  await ch6.setFiles(brew); await p.waitForTimeout(400);
  const fe2 = await ev(() => ({ msg: document.getElementById('mtzModalBg').innerText, n: getCustomMonsters().filter(m => /mnstestbrew/.test(m.slug)).length }));
  await ev(() => mtzModalClose(true));
  t('the same file through Import Spells adds nothing new, and says so', fe2.n === 3 && /0 monster\(s\) and 0 spell\(s\) imported/.test(fe2.msg) && /5 skipped \(already here\)/.test(fe2.msg), fe2.msg);

  // Pasted into the readers
  const pasted = await ev(raw => {
    const fx = JSON.parse(raw);
    document.getElementById('parserInput').value = JSON.stringify(fx.monster[0]); runParser();
    const r = window._parsedBlock;
    showSpellParsePanel(); document.getElementById('spParseInput').value = JSON.stringify(fx.spell[1]); runSpellParse();
    const s = _parsedSpell; hideSpellParsePanel();
    return { fmt: r._format, name: r.name, ac: r.armor_class, hp: r.hit_points, cr: r.challenge_rating, acts: (r.actions || []).length, badge: /5etools JSON/.test(document.getElementById('parserResult').innerText),
      spName: s.name, spRange: s.range, spRitual: !!s.ritual, spDur: s.duration };
  }, fs.readFileSync(brew, 'utf8'));
  t('Parse Block reads a pasted 5etools creature, and names the format', pasted.fmt === '5etools JSON' && pasted.badge && pasted.name === 'Cinder Warden' && pasted.ac === 16 &&
    pasted.hp === 119 && pasted.cr === '7' && pasted.acts === 4, JSON.stringify(pasted));
  t('Parse Spell reads a pasted 5etools spell', pasted.spName === 'Quiet Hearth' && pasted.spRange === 'Self (15-foot radius)' && pasted.spRitual && pasted.spDur === '8 hours', JSON.stringify(pasted));

  // Out to 5etools and Obsidian
  const fo = await ev(() => {
    const strip = t => t.split('\n').filter(l => !/^Source:/.test(l)).join('\n').trimEnd();   // a spell with no source gets the tracker's name
    const back = (m) => fromFiveEtoolsFile(JSON.parse(monsterTo5etools(m))).monsters[0];
    const spBack = (s) => fromFiveEtoolsFile(JSON.parse(spellTo5etools(s))).spells[0];
    const out = { rt: {}, srt: {} };
    for (const k of ['dragon', 'goblin', 'stampede']) out.rt[k] = monsterToText(back(__X[k])) === monsterToText(__X[k]).replace(' (hazard)', '');
    for (const k of ['fireball', 'thoughts', 'bolt']) out.srt[k] = strip(spellToText(spBack(__X[k]))) === strip(spellToText(__X[k]));
    const f = JSON.parse(monsterTo5etools(__X.dragon)), d = f.monster[0], sp = JSON.parse(spellTo5etools(__X.fireball)).spell[0];
    out.meta = f._meta; out.d = d; out.sp = sp;
    out.ownNot5e = !looksLike5etools(JSON.parse(monsterToJSON(__X.goblin))) && !looksLike5etools(JSON.parse(spellToJSON(__X.fireball))) && !looksLike5etools([__X.goblin]);
    out.obs = monsterToObsidian(__X.dragon);
    openExport('monster', 'x-goblin');
    out.btns = [...document.querySelectorAll('#exportModal [data-fmt]')].filter(b => !b.hidden).map(b => b.dataset.fmt);
    exportPickFormat('fivee'); out.fiveePrev = document.getElementById('exportPreview').textContent; out.fiveeHint = document.getElementById('exportHint').textContent;
    out.fiveePhoto = document.getElementById('exportPhoto').disabled;
    exportPickFormat('obsidian'); out.obsPrev = document.getElementById('exportPreview').textContent;
    closeExport();
    openExport('spell', __X.fireball);
    out.spBtns = [...document.querySelectorAll('#exportModal [data-fmt]')].filter(b => !b.hidden).map(b => b.dataset.fmt);
    exportPickFormat('obsidian'); out.spFmt = _xState.fmt;
    closeExport();
    return out;
  });
  t('5etools export reads back to the same stat block (the hazard tick is the tracker’s own)', Object.values(fo.rt).every(Boolean), JSON.stringify(fo.rt));
  t('5etools spell export reads back to the same spell', Object.values(fo.srt).every(Boolean), JSON.stringify(fo.srt));
  t('5etools file: its _meta names the source, with dates and the edition', fo.meta.sources.length === 1 && fo.meta.sources[0].json === 'MitzNSimzExport' &&
    fo.meta.sources[0].full === 'Systems Reference Document 5.1' && fo.meta.sources[0].version === '1.0.0' && Number.isInteger(fo.meta.dateAdded) && fo.meta.edition === 'classic' && fo.d.source === 'MitzNSimzExport', JSON.stringify(fo.meta));
  t('5etools file: codes and shapes the format asks for', JSON.stringify(fo.d.size) === '["L"]' && JSON.stringify(fo.d.type) === '{"type":"dragon","tags":["chromatic"]}' &&
    JSON.stringify(fo.d.alignment) === '["L","E"]' && JSON.stringify(fo.d.ac) === '[{"ac":18,"from":["natural armor"]}]' && JSON.stringify(fo.d.hp) === '{"average":178,"formula":"17d10+85"}' &&
    JSON.stringify(fo.d.save) === '{"dex":"+4","con":"+9"}' && JSON.stringify(fo.d.immune) === '["fire"]' && fo.d.passive === 20 && fo.d.cr === '10' && fo.d.legendaryActions === 3 &&
    fo.sp.level === 3 && fo.sp.school === 'V' && JSON.stringify(fo.sp.range) === '{"type":"point","distance":{"type":"feet","amount":150}}' && JSON.stringify(fo.sp.duration) === '[{"type":"instant"}]',
    JSON.stringify([fo.d.size, fo.d.type, fo.d.alignment, fo.d.ac, fo.d.hp, fo.d.save, fo.d.immune, fo.d.passive, fo.sp.range]));
  t('the tracker’s own JSON is never mistaken for a 5etools file', fo.ownNot5e);
  t('Export offers 5etools and Obsidian for a monster; Obsidian is off for a spell', JSON.stringify(fo.btns) === '["print","text","md","json","fivee","obsidian"]' &&
    JSON.stringify(fo.spBtns) === '["print","text","md","json","fivee"]' && fo.spFmt !== 'obsidian', JSON.stringify([fo.btns, fo.spBtns, fo.spFmt]));
  t('the 5etools preview is the homebrew file; photos stay out of it', /^\{\n  "_meta": \{/.test(fo.fiveePrev) && /"name": "Goblin"/.test(fo.fiveePrev) && fo.fiveePhoto && /Manage Homebrew/.test(fo.fiveeHint), fo.fiveePrev.slice(0, 80));
  {
    let y = null; try { y = require('js-yaml').load(fo.obs.replace(/^```statblock\n/, '').replace(/\n```\n?$/, '')); } catch (e) { y = { err: e.message }; }
    t('Obsidian: a Fantasy Statblocks block that reads as YAML, with the plugin\'s field names', /^```statblock\nlayout: Basic 5e Layout\nname: "Lib Dragon"\n/.test(fo.obs) && /\n```\n$/.test(fo.obs) &&
      y && y.name === 'Lib Dragon' && y.ac === 18 && y.ac_class === 'natural armor' && y.hp === 178 && y.cr === '10' && JSON.stringify(y.stats) === '[23,10,21,14,11,19]' &&
      JSON.stringify(y.saves) === '[{"dexterity":4},{"constitution":9}]' && JSON.stringify(y.skillsaves) === '[{"perception":10},{"stealth":4}]' &&
      y.legendary_description === 'The dragon can take 3 legendary actions, choosing from the options below.' && y.legendary_actions.length === 2 && y.bonus_actions.length === 1, JSON.stringify(y).slice(0, 300));
    t('Obsidian preview in the dialog', /^```statblock\n/.test(fo.obsPrev) && /name: "Goblin"/.test(fo.obsPrev), fo.obsPrev.slice(0, 60));
  }
  await ev(() => { openExport('monster', 'x-goblin'); exportPickFormat('fivee'); });
  const [dl5] = await Promise.all([p.waitForEvent('download'), p.click('#exportDownloadBtn')]);
  const dl5j = JSON.parse(fs.readFileSync(await dl5.path(), 'utf8'));
  await ev(() => exportPickFormat('obsidian'));
  const [dlo] = await Promise.all([p.waitForEvent('download'), p.click('#exportDownloadBtn')]);
  const dloT = fs.readFileSync(await dlo.path(), 'utf8');
  await ev(() => closeExport());
  t('Download names the 5etools file and the Obsidian note', dl5.suggestedFilename() === 'Goblin_5etools.json' && dl5j.monster[0].name === 'Goblin' &&
    dlo.suggestedFilename() === 'Goblin_statblock.md' && /^```statblock\n/.test(dloT), dl5.suggestedFilename() + ' ' + dlo.suggestedFilename());

  // Hostile 5etools files, and hostile text in the Obsidian block
  const hb = await ev(async (bad) => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    let deep = 'x'; for (let i = 0; i < 3000; i++) deep = [deep];
    const evil = { _meta: { sources: [{ json: 'Evil', full: '<img src=x onerror="window.__xss=1">', abbreviation: 'E', version: '1' }] },
      monster: [
        { name: '<img src=x onerror="window.__xss=1">' + bad, source: 'Evil', size: ['constructor', '__proto__', 'M'], type: { type: { choose: ['<b>x</b>'] }, tags: [{ tag: bad }] },
          alignment: ['toString', { special: bad }], ac: [{ special: bad }], hp: { special: '<i>9</i>' }, speed: { walk: '<b>', fly: { number: 1e9 } },
          str: 'NaN', dex: Infinity, con: -50, save: JSON.parse('{"__proto__": {"polluted": 1}, "constructor": "+3", "dex": "+2"}'),
          skill: JSON.parse('{"__proto__": "+1", "constructor": "+2", "stealth": "+5"}'), senses: [bad], passive: bad, languages: [bad], cr: { cr: bad },
          trait: [{ name: '{@spell x|y|<img src=x onerror="window.__xss=1">}', entries: [deep, '{@atk mw', '{@{@{@', { type: 'table', colLabels: [bad], rows: [[bad, { roll: { min: 1, max: 2 } }]] }] }],
          action: [{ name: bad, entries: [{ type: 'list', items: [bad, { type: 'item', name: bad, entry: bad }] }] }],
          spellcasting: [{ name: bad, headerEntries: [bad], will: [bad], daily: { '1e': [bad], '__proto__': [bad] }, spells: { '1': { slots: 2, spells: [bad] }, 'x': null } }] },
        { name: 'Copy', source: 'Evil', _copy: JSON.parse('{"name": "<img src=x onerror=\\"window.__xss=1\\">' + bad.replace(/"/g, '\\"') + '", "source": "Evil"}'), __proto__: null },
        null, 7, 'string', { name: 42 },
      ],
      spell: [{ name: bad, source: 'Evil', level: 99, school: '__proto__', time: [{ number: -1, unit: bad }], range: { type: bad, distance: { type: bad, amount: 'x' } },
        components: { m: { text: bad } }, duration: [{ type: 'timed', duration: { type: bad, amount: 1e9 }, concentration: true }], entries: [bad], classes: { fromClassList: [{ name: bad }] } }] };
    let err = null, got = null;
    try { got = fromFiveEtoolsFile(evil); } catch (e) { err = e.message; }
    let r = null; try { r = _import5etools(evil); } catch (e) { err = err || e.message; }
    try { mtzModalClose(true); } catch (e) {}
    const m = got && got.monsters[0];
    if (m) { m.slug = 'custom_x_hostile5e'; monsterDB.push(m); }
    try { openSBPanel && openSBPanel(); } catch (e) {}
    try { renderCbSBPanel; } catch (e) {}
    document.body.insertAdjacentHTML('beforeend', '<div id="__hx">' + buildInlineSB(m, { lair: false }) + '</div>');
    await w(50);
    const inBlock = document.querySelectorAll('#__hx img, #__hx [data-xss], #__hx b, #__hx i').length;
    document.getElementById('__hx').remove();
    const y = monsterToObsidian({ name: 'a"b\\c\nd: #e\u2028f```g\u0007h', type: '- x', alignment: '{x}', armor_class: '15 (natural)', hit_points: 'abc', actions: [{ name: '"', desc: '\\"\n\tx' }] });
    const yLines = y.split('\n').slice(1, -2).every(l => !/^```/.test(l));
    const out = { err, n: got ? got.monsters.length : -1, spells: got ? got.spells.length : -1, skipped: got ? got.skipped : -1, polluted: ({}).polluted, ran: !!window.__xss, inBlock,
      size: m && m.size, scores: m && [m.strength, m.dexterity, m.constitution], fly: m && m.speed.fly, save: m && Object.keys(m).filter(k => /_save$/.test(k)),
      skills: m && JSON.stringify(m.skills), spellLevel: got && got.spells[0] && got.spells[0].level, y, yLines, r: r && r.addM };
    monsterDB.splice(monsterDB.indexOf(m), 1);
    return out;
  }, BAD);
  t('a hostile 5etools file imports without errors, as text, and pollutes nothing', !hb.err && hb.n === 2 && hb.spells === 1 && hb.polluted === undefined && !hb.ran && hb.inBlock === 0, JSON.stringify(hb).slice(0, 400));
  t('hostile 5etools values are cut down to sense: sizes, scores, speeds, saves, skills, spell level',
    hb.size === 'Medium' && JSON.stringify(hb.scores) === '[10,10,0]' && hb.fly === 999 && JSON.stringify(hb.save) === '["dexterity_save"]' && hb.skills === '{"stealth":5}' && hb.spellLevel === '9th-level',
    JSON.stringify([hb.size, hb.scores, hb.fly, hb.save, hb.skills, hb.spellLevel]));
  {
    let y = null; try { y = require('js-yaml').load(hb.y.replace(/^```statblock\n/, '').replace(/\n```\n?$/, '')); } catch (e) { y = { err: e.message }; }
    t('Obsidian: quotes, backslashes, line breaks and fences in a value stay inside the value', hb.yLines && y && y.name === 'a"b\\c\nd: #e\nf```gh' && y.type === '- x' &&
      y.ac === '15 (natural)' && !('hp' in y) && y.actions[0].name === '"' && y.actions[0].desc === '\\"\n\tx', JSON.stringify(y).slice(0, 300));
  }

  t('no page errors', errs.length === 0, errs.join(' | '));

  let pass = 0, fail = 0;
  for (const x of results) {
    if (x.ok) pass++; else fail++;
    console.log((x.ok ? '  ✓ ' : '  ✗ ') + x.name + (x.ok || !x.detail ? '' : '  → ' + x.detail));
  }
  console.log(`Export: ${pass} passed, ${fail} failed (${path.basename(target)})`);
  console.log(fail ? '✗ export problems' : '✓ export clean');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
