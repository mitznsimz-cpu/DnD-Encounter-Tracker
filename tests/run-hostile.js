// Hostile-input sweep (added v1.144, from the security audit).
// Browser storage is an input too: every app on mitznsimz-cpu.github.io shares
// it, and files restore into it. This seeds hostile values into every stored
// record the tracker reads (numbers as strings with markup, odd keys, bad
// pictures), feeds hostile text and TetraCube JSON to the stat block reader and
// the spell reader, opens every view it can reach (the table display, its
// window and the preview included), and fails if:
//  - any HTML put into the page, parsed inertly, creates an element carrying a
//    hostile marker (data-xss), or a style with the hostile web address
//  - any payload runs, or the hostile web address is asked for
//  - a view throws, or the page logs an error
// It also checks that odd keys (__proto__, constructor) in files change no
// object's prototype, and that the readers stay quick on long, awkward text.
// Usage: node tests/run-hostile.js <file.html> [dev|prod]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const target = path.resolve(process.argv[2] || 'index.html');
const X = t => `"'><img src=x data-xss=${t} onerror="__x.push('${t}')">`;
const P = t => `x');" data-xss="${t}" onfocus="__x.push('${t}')" y="`;
const U = t => `https://xss.invalid/${t}`;

const mon = {"slug":"c-fz","name":"Fuzz\"'><img src=x data-xss=mn onerror=\"__x.push('mn')\">","_custom":true,"size":"Medium\"'><img src=x data-xss=msz onerror=\"__x.push('msz')\">","type":"beast\"'><img src=x data-xss=mty onerror=\"__x.push('mty')\">","subtype":"st\"'><img src=x data-xss=mst onerror=\"__x.push('mst')\">","alignment":"al\"'><img src=x data-xss=mal onerror=\"__x.push('mal')\">","armor_class":12,"armor_desc":"ad\"'><img src=x data-xss=mad onerror=\"__x.push('mad')\">","hit_points":20,"hit_dice":"3d8\"'><img src=x data-xss=mhd onerror=\"__x.push('mhd')\">","challenge_rating":"1","speed":{"walk":30,"fly\"'><img src=x data-xss=mspk onerror=\"__x.push('mspk')\">":10},"strength":10,"dexterity":10,"constitution":10,"intelligence":10,"wisdom":10,"charisma":10,"skills":{"stealth\"'><img src=x data-xss=mskk onerror=\"__x.push('mskk')\">":4},"damage_vulnerabilities":"dv\"'><img src=x data-xss=mdv onerror=\"__x.push('mdv')\">","damage_resistances":"dr\"'><img src=x data-xss=mdr onerror=\"__x.push('mdr')\">","damage_immunities":"di\"'><img src=x data-xss=mdi onerror=\"__x.push('mdi')\">","condition_immunities":"ci\"'><img src=x data-xss=mci onerror=\"__x.push('mci')\">","senses":"se\"'><img src=x data-xss=mse onerror=\"__x.push('mse')\">","languages":"la\"'><img src=x data-xss=mla onerror=\"__x.push('mla')\">","special_abilities":[{"name":"Trait\"'><img src=x data-xss=tn onerror=\"__x.push('tn')\">","desc":"td\"'><img src=x data-xss=td onerror=\"__x.push('td')\">"},{"name":"Hex\"'><img src=x data-xss=xdn onerror=\"__x.push('xdn')\"> (1/Day)","desc":"xd\"'><img src=x data-xss=xdd onerror=\"__x.push('xdd')\">"}],"actions":[{"name":"Bite\"'><img src=x data-xss=an onerror=\"__x.push('an')\">","desc":"ad\"'><img src=x data-xss=ad onerror=\"__x.push('ad')\">","attack_bonus":4},{"name":"Breath\"'><img src=x data-xss=rcn onerror=\"__x.push('rcn')\"> (Recharge 5-6)","desc":"Each creature in a 15-foot cone must make a DC 13 Dexterity saving throw, taking 14 (4d6) fire damage on a failed save, or half as much on a successful one.\"'><img src=x data-xss=rcd onerror=\"__x.push('rcd')\">"}],"bonus_actions":[{"name":"Dash\"'><img src=x data-xss=bn onerror=\"__x.push('bn')\">","desc":"bd\"'><img src=x data-xss=bd onerror=\"__x.push('bd')\">"}],"reactions":[{"name":"Parry\"'><img src=x data-xss=rn onerror=\"__x.push('rn')\">","desc":"rd\"'><img src=x data-xss=rd onerror=\"__x.push('rd')\">"}],"legendary_desc":"ld\"'><img src=x data-xss=ld onerror=\"__x.push('ld')\">","legendary_actions":[{"name":"Swipe\"'><img src=x data-xss=lan onerror=\"__x.push('lan')\">","desc":"lad\"'><img src=x data-xss=lad onerror=\"__x.push('lad')\">"}],"document__title":"doc\"'><img src=x data-xss=doc onerror=\"__x.push('doc')\">","environments":[]};
const mk = (id, n, t, o) => Object.assign({ id, name: n, type: t, initiative: 10, ac: 15, maxHP: 20, currentHP: 20, dead: false, tempHP: 0,
  conditions: [], deathSaves: { success: 0, failure: 0 }, statSlug: null }, o || {});
const hero = mk(1, 'Hero' + X('cn'), 'player', { avatar: P('av'), note: 'n' + X('cno'), level: '5' + X('clv'),
  readyAction: { active: true, trigger: X('rt') }, conditions: [{ name: 'Poisoned' + X('cond'), duration: '2' + X('cdur'), dur: '2' + X('cdur2'), when: X('cwhen'), save: { ab: 'CON' + X('csab'), dc: '13' + X('csdc') } },
    { name: 'Exhausted', dur: '2' + X('exh') }, { name: 'Other', label: 'Lbl' + X('clab'), dur: 3 }],
  passives: { per: '1' + X('cpp') },
  spellSlots: { ['1' + X('slk')]: { total: 2, used: 0 }, 2: { total: '2' + X('slt'), used: '1' + X('slu') } },
  innateSpells: { ['Blink' + X('ins')]: { max: '1' + X('inm'), used: 0 } }, xDayAbilities: { ['Roar' + X('xda')]: { max: 1, used: '0' + X('xdu') } },
  rechargeState: { ['Gore' + X('rcs')]: { available: true, min: '5' + X('rcm') } },
  td: { alias: 'Al' + X('tdal'), ph: 'x' + X('tdph'), imgHidden: true, boss: 'on' + X('tdb') } });
const ogre = mk(2, 'Ogre' + X('cn2'), 'monster', { statSlug: 'c-fz', boss: '1' + X('cboss'), legendaryMax: '3' + X('clm'), legendaryUsed: '1' + X('clu'),
  td: { alias: 'Shade' + X('tdal2'), hideName: true } });
const lair = mk(3, 'Lair' + X('ln'), 'other', { statSlug: 'lair-x' + X('lslug') });
const seed = {
  enc_state: { cbs: [hero, ogre, lair], round: '2' + X('rnd'), active: 0, uid: 3, combatLog: [
      { type: 'note', text: '📝 ' + X('lnote'), round: 2, ts: Date.now() },
      { type: 'damage' + X('ltype'), text: 'typed' + X('ltext'), round: '2' + X('lrnd'), ts: Date.now() }],
    spots: [{ id: 's' + X('spid'), cap: 'cap' + X('spcap') }, { id: 'sabcd', cap: 'Cap' + X('spcap2'), crit: 'x' + X('spcrit') }] },
  custom_monsters: [mon],
  custom_spells: [{ name: 'Zap' + X('sn'), slug: 'zap-fz', edition: 'custom', _custom: true, level: '1st' + X('slv'), school: 'evo' + X('ssc'),
    casting_time: '1a' + X('sct'), range: 'r' + X('srg'), components: 'V' + X('scm'), material: 'm' + X('smt'), duration: 'I' + X('sdu'),
    dnd_class: 'Wizard' + X('scl'), desc: 'd' + X('sds'), higher_level: 'h' + X('shl') }],
  enc_library: [{ name: 'Lib' + X('lib'), date: Date.now(), savedAt: 'x' + X('lsa'), combatants: '1' + X('lcb'), players: '0' + X('lpl'), monsters: '1' + X('lmo'),
    data: { cbs: [mk(9, 'L' + X('libc'), 'monster', { avatar: P('libav') })], round: 1, active: -1, uid: 9, spots: [{ id: 'sqqqq', cap: X('libspot') }] } }],
  enc_parties: [{ name: 'Party' + X('pty'), savedAt: 'x' + X('psa'), party: [{ name: 'Mem' + X('pmem'), level: '3' + X('plv'), ac: '1' + X('pac'), maxHP: '2' + X('php'),
    avatar: P('pav'), passives: { per: '1' + X('ppp') } }] }],
  enc_party: { levels: ['3' + X('rlv')], names: ['Roster' + X('rname')], ac: ['1' + X('rac')], hp: ['1' + X('rhp')],
    passives: [{ per: '1' + X('rpp'), inv: X('rpi') }], avatars: [P('rav')] },
  enc_groups: [{ id: 'g1' + X('gid'), name: 'Group' + X('gname'), monsters: [{ slug: 'c-fz' + X('gslug'), name: 'Mon' + X('gmon'), count: '1' + X('gcnt') }] }],
  enc_msources: ['wotc-srd' + X('msrc')],
  enc_gensources: ['wotc-srd' + X('gsrc')],
  enc_td: { curtainTitle: 'T' + X('ctt'), curtainSub: 'S' + X('cts'), slides: [{ id: 'pabcd', cap: 'c' + X('slcap') }], rulesOff: [X('roff')],
    party: 'exact' + X('tdp'), size: '9' + X('tds') },
  enc_sb_pop_pos: { left: '1' + X('posl'), top: 1 },
  _parser_payload: Object.assign({}, mon, { slug: 'p-fz', name: 'Parsed' + X('ppn') }),
  enc_xpRuleset: '2014' + X('xpr'), enc_timer: '30' + X('tmr'), enc_init_choice: X('ic'), enc_accent: X('acc'), enc_theme: X('thm'),
};

(async () => {
  const browser = require('./_consent')(await chromium.launch());
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const fetched = [];
  await ctx.route(/xss\.invalid/, r => { const u = r.request().url(); if (!/policy/.test(u)) fetched.push(u); r.abort(); });
  // Open5e answered locally: only to show the policy lets it through; nothing is sent.
  await ctx.route(/api\.open5e\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: /next=elsewhere/.test(r.request().url()) ? '{"count":1,"next":"https://xss.invalid/policy-next","results":[{"name":"x"}]}' : '{"count":0,"next":null,"results":[]}' }));
  await ctx.addInitScript((seed) => {
    window.__x = []; window.__cov = {}; window.__hits = [];
    try {
      if (!/#table-display/.test(location.hash) && !sessionStorage.getItem('__seeded')) {
        for (const k in seed) { const v = typeof seed[k] === 'string' ? seed[k] : JSON.stringify(seed[k]); localStorage.setItem(k, v); localStorage.setItem('dev_' + k, v); }
        sessionStorage.setItem('__seeded', '1');
      }
    } catch (e) {}
    const d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    const where = () => { const st = (new Error().stack || '').split('\n').slice(2).find(l => /index\.html:\d+/.test(l)) || ''; const m = st.match(/index\.html:(\d+)/); return m ? +m[1] : 0; };
    Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, get: d.get, set(v) {
      const line = where();
      window.__cov[line] = (window.__cov[line] || 0) + 1;
      if (typeof v === 'string' && v.includes('xss')) {
        const t = document.createElement('template'); d.set.call(t, v);
        t.content.querySelectorAll('[data-xss]').forEach(e => window.__hits.push(line + ':' + e.getAttribute('data-xss')));
        t.content.querySelectorAll('[style]').forEach(e => { if (/xss\.invalid/.test(e.getAttribute('style'))) window.__hits.push(line + ':style-url'); });
      }
      return d.set.call(this, v);
    } });
  }, seed);
  const errs = [];
  ctx.on('weberror', e => errs.push(e.error().message.slice(0, 160)));
  const p = await ctx.newPage();
  await p.goto('file://' + target); await p.waitForTimeout(1500);

  const steps = await p.evaluate(async (H) => {
    const w = ms => new Promise(r => setTimeout(r, ms));
    const out = {};
    const step = async (k, fn) => { try { await fn(); await w(50); out[k] = 'ok'; } catch (e) { out[k] = 'ERR ' + (e && e.message || e); } };
    const ok = () => { const b = document.getElementById('mtzModalOk'); if (b && b.offsetParent) b.click(); };
    await step('render', () => render());
    await step('cardsSB', () => { clearSBCache(); toggleSB(2); render(); renderCbSBPanel && renderCbSBPanel(); });
    const ev = () => ({ target: document.querySelector('.cb button') || document.querySelector('.cb'), currentTarget: document.querySelector('.cb button'), stopPropagation() {}, preventDefault() {} });
    await step('hp', () => openHP(1, ev()));
    await step('hpMode', () => openHPMode(1, ev()));
    await step('conds', () => openConds(1, ev()));
    await step('dur', () => openDurPicker(1, 'Poisoned', document.querySelector('.cb')));
    await step('info', () => { showCombatantInfo(1, 'note'); showCombatantInfo(2, 'sb'); });
    await step('transform', () => openTransformPanel(2));
    await step('dmgType', () => openDmgType && openDmgType(2, document.querySelector('.cb')));
    await step('init', () => openInitDialog());
    await step('jump', () => { openJumpList(); renderJumpList(); });
    await step('log', () => { openLogPanel(); renderLog && renderLog(); });
    await step('summary', () => { const s = buildSessionSummary(); });
    await step('msearch', () => { openMonsterSearch(); renderSourceMenu && renderSourceMenu(); document.getElementById('msearchIn').value = 'fuzz'; searchMonsters(); });
    await step('sb', () => showStatBlock('c-fz'));
    await step('cmEdit', () => openCustomMonster('c-fz'));
    await step('cmParser', () => { loadFromParser(); });
    await step('spells', () => { showSpell('zap-fz'); showSpellStatBlock(JSON.parse(localStorage.getItem('custom_spells'))[0].name); renderCustomSpellList(); openSpellEditor && openSpellEditor(); });
    await step('groups', () => { renderGroupsList(); });
    await step('groupEdit', () => { const g = loadGroups()[0]; if (g) editGroup(g.id); renderGroupMonsterList && renderGroupMonsterList(); });
    await step('groupPreview', () => showStatBlockForGroup('c-fz'));
    await step('library', () => { openLibrary(); renderLibrary(); });
    await step('xp', () => { openXP(); renderXPLevels(); renderXPMonsters(); calcXP(); renderPartyConfigs(); renderGenSourceMenu && renderGenSourceMenu(); });
    await step('xpLoad', () => { loadPartyConfig(0); renderXPLevels(); });
    await step('gen', () => generateEncounter());
    await step('libLoad', () => { loadFromLibrary(0); render(); });
    await step('about', () => { openAbout(); openHelpPanel && openHelpPanel(); openGuidePanel && openGuidePanel(); });
    await step('mini', () => openMiniPhotoManager());
    // Export (v1.147): every format of a hostile stored monster and spell, and the printable pages
    await step('exportFormats', () => { ['print', 'text', 'md', 'json'].forEach(f => { openExport('monster', 'c-fz'); exportPickFormat(f); }); closeExport(); });
    await step('exportSpell', () => { const sp = JSON.parse(localStorage.getItem('custom_spells'))[0]; ['text', 'md', 'json'].forEach(f => { openExport('spell', sp); exportPickFormat(f); }); closeExport(); });
    await step('printSheet', async () => { await openPrintSheet({ title: 'x', items: [{ kind: 'monster', m: findMonster('c-fz'), count: 3 }, { kind: 'spell', s: JSON.parse(localStorage.getItem('custom_spells'))[0] }] }); });
    await step('printEncounter', async () => { psClose(); openEncounterSheet(); await new Promise(r => setTimeout(r, 80)); });
    await step('conc', () => showConcCheck(cbs[0], 12));
    const HX = t => `"'><img src=x data-xss=${t} onerror="__x.push('${t}')">`;
    await step('parserText', () => {
      openMonsterSearch(); const ta = document.getElementById('parserInput');
      ta.value = ['Goblin' + HX('pname'), 'Small humanoid' + HX('ptype') + ', neutral evil' + HX('pal'),
        'Armor Class 15 (leather armor' + HX('pad') + ')', 'Hit Points 7 (2d6' + HX('phd') + ')', 'Speed 30 ft.' + HX('pspd'),
        'STR DEX CON INT WIS CHA', '8 (-1) 14 (+2) 10 (+0) 10 (+0) 8 (-1) 8 (-1)',
        'Skills Stealth +6' + HX('pskl'), 'Damage Resistances fire' + HX('pres'), 'Senses darkvision 60 ft.' + HX('psen'),
        'Languages Common' + HX('plang'), 'Challenge 1/4 (50 XP)', 'Nimble Escape' + HX('ptn') + '. The goblin' + HX('ptd') + ' can take the Disengage action.',
        'Actions', 'Scimitar. Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) slashing damage.' + HX('pact')].join('\n');
      runParser();
    });
    await step('parserJSON', () => {
      const ta = document.getElementById('parserInput');
      ta.value = JSON.stringify({ name: 'Tc' + HX('tcn'), size: 'Small' + HX('tcs'), type: 'beast' + HX('tct'), hpText: '7' + HX('tch'), speedDesc: '30 ft' + HX('tcsp'),
        abilityPoints: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 }, abilities: [{ name: 'A' + HX('tca'), desc: 'd' + HX('tcd') }], actions: [{ name: 'B' + HX('tcb'), desc: 'e' + HX('tce') }] });
      runParser();
    });
    await step('spellParse', () => {
      showSpellParsePanel && showSpellParsePanel();
      const ta = document.getElementById('spParseInput');
      if (ta) { ta.value = ['Fire Bolt' + HX('spn'), 'Evocation cantrip' + HX('sps'), 'Casting Time: 1 action' + HX('spc'), 'Range: 120 feet' + HX('spr'),
        'Components: V, S, M (a pinch' + HX('spm') + ')', 'Duration: Instantaneous' + HX('spd'), 'You hurl a mote of fire.' + HX('spx')].join('\n');
        ta.dispatchEvent(new Event('input', { bubbles: true })); runSpellParse(); }
    });
    await step('dmgType2', () => { const c = cbs.find(x => x.statSlug === 'c-fz') || cbs[1]; if (c) openDmgType(c.id, document.querySelector('.cb')); });
    await step('infos', () => { cbs.forEach(c => ['defenses', 'reminders', 'turn', 'note', 'sb'].forEach(w => { try { showCombatantInfo(c.id, w); } catch (e) {} })); });
    await step('searches', () => { document.getElementById('msearchIn').value = 'og'; searchMonsters(); dbReady = true; loadCustomMonstersIntoDB(); openNewGroupModal(); groupMonsterSearchResults('fu'); openMonsterSearch(); document.getElementById('msearchIn').value = 'fu'; searchMonsters(); const ss = document.getElementById('spSearchIn'); if (ss) { ss.value = 'z'; searchSpells(); } });
    // table display (dev)
    if (typeof TD_ENABLED !== 'undefined' && TD_ENABLED) {
      await step('tdPanel', () => { tdOpenPanel(); tdSecsAll && tdSecsAll(); _tdRenderPanel(); });
      await step('tdPop', () => { const ch = document.querySelector('.td-chip'); _tdGoLive(); render(); const c = document.querySelector('.td-chip'); if (c) c.click(); });
      await step('tdFloat', () => { tdFloatSet(true); tdSetBanner('B"><img src=x data-xss=ban onerror=__x.push(1)>'); });
      await step('tdSpot', () => { tdOpenPanel('spot'); });
    }
    return out;
  }, { x: null });
  // the table display's own window and the preview
  let dispHits = [], dispCov = {};
  if (await p.evaluate(() => typeof TD_ENABLED !== 'undefined' && TD_ENABLED)) {
    const [d] = await Promise.all([ctx.waitForEvent('page'), p.evaluate(() => tdOpenWindow())]);
    await d.waitForLoadState(); await p.waitForTimeout(1200);
    await p.evaluate(() => { tdToggleCurtain(); }); await p.waitForTimeout(600);
    await p.evaluate(() => { tdToggleCurtain(); nextTurn(); tdViewSet(true); }); await p.waitForTimeout(1500);
    const r = await d.evaluate(() => ({ hits: window.__hits, cov: window.__cov, x: window.__x }));
    dispHits = r.hits; dispCov = r.cov;
  }
  const r = await p.evaluate(() => ({ hits: window.__hits, cov: window.__cov, x: window.__x, injected: [...document.querySelectorAll('[data-xss]')].map(e => e.getAttribute('data-xss')) }));

  // Odd keys in files change no prototype; the readers stay quick on long, awkward text
  const extra = await p.evaluate(() => {
    const bad = JSON.parse('{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted2":"yes"}}}');
    const mk = (id, n, o) => Object.assign({ id, name: n, type: 'monster', initiative: 10, ac: 15, maxHP: 20, currentHP: 20, tempHP: 0, conditions: [], dead: false }, o);
    try {
      localStorage.setItem('enc_state', JSON.stringify({ cbs: [mk(1, 'A', { spellSlots: bad, innateSpells: bad, xDayAbilities: bad, rechargeState: bad, td: bad, passives: bad, deathSaves: bad })], round: 1, active: 0, uid: 1, spots: [bad], combatLog: [bad] }));
      loadState(); cbs.forEach(c => ensureCbDefaults(c)); render();
      localStorage.setItem('enc_groups', JSON.stringify([JSON.parse('{"__proto__":{"pg":1},"id":"g","name":"G","monsters":[{"slug":"x","name":"X","count":2}]}')])); renderGroupsList();
      _restoreParties([JSON.parse('{"__proto__":{"pp":1},"name":"P2","party":[{"name":"Q","level":2}]}')]);
    } catch (e) { return { err: e.message }; }
    const polluted = ['polluted', 'polluted2', 'pg', 'pp'].filter(k => ({})[k] !== undefined);
    const slow = [];
    const ins = { digits: '9'.repeat(40000) + 'x', spaces: ' '.repeat(40000) + 'x', words: 'fire, cold and '.repeat(2700), hits: 'Hit: 5 (1d6 + 2) slashing damage. '.repeat(1200) };
    for (const [k, s] of Object.entries(ins)) {
      for (const [fn, f] of Object.entries({ stat: () => parseStatBlock(s), dmg: () => parseDmgClauses(s), spell: () => { document.getElementById('spParseInput').value = s; runSpellParse(); } })) {
        const t0 = performance.now(); try { f(); } catch (e) {} const dt = performance.now() - t0; if (dt > 1500) slow.push(fn + ':' + k + ' ' + Math.round(dt) + 'ms');
      }
    }
    return { polluted, slow };
  });

  // The page's security policy (v1.144): the safety net if markup ever gets in
  const html = fs.readFileSync(target, 'utf8');
  const meta = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1] || '';
  const crypto = require('crypto');
  const fps = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => "'sha256-" + crypto.createHash('sha256').update(m[1], 'utf8').digest('base64') + "'");
  const pol = await p.evaluate(async () => {
    const out = { violations: [] };
    document.addEventListener('securitypolicyviolation', e => out.violations.push(e.violatedDirective));
    window.__ran = 0;
    const box = document.createElement('div'); document.body.appendChild(box);
    box.innerHTML = '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" onload="window.__ran=1" onerror="window.__ran=1"><img src="https://xss.invalid/policy.png">';
    await new Promise(r => setTimeout(r, 600));
    out.handlerRan = window.__ran === 1;
    try { await fetch('https://xss.invalid/policy-fetch'); out.fetchOther = 'allowed'; } catch (e) { out.fetchOther = 'refused'; }
    try { const r = await fetch('https://api.open5e.com/v2/creatures/?limit=1&format=json'); out.open5e = r.ok ? 'ok' : 'status ' + r.status; } catch (e) { out.open5e = 'refused'; }
    // Open5e's "next page" is followed only to Open5e (the answer here points elsewhere)
    const asked = [], real = window.fetch;
    window.fetch = (u, o) => { asked.push(String(u)); return real(u, o); };
    try { const got = await fetchAll('https://api.open5e.com/v2/creatures/?limit=1&format=json&next=elsewhere'); out.pages = got.length; } catch (e) { out.pages = 'ERR ' + e.message; }
    window.fetch = real;
    out.followedElsewhere = asked.filter(u => !/^https:\/\/api\.open5e\.com\//.test(u));
    box.remove();
    return out;
  });

  const results = [];
  const t = (name, ok, detail) => results.push({ name, ok: !!ok, detail });
  t('the security policy names exactly this page\'s own scripts', fps.length >= 1 && fps.every(f => meta.includes(f)) && (meta.match(/'sha256-/g) || []).length === fps.length && /default-src 'none'/.test(meta) && /object-src 'none'/.test(meta) && /base-uri 'none'/.test(meta),
    'run python3 tools/csp.py on this file');
  t('under the policy, an event handler slipped into the page does not run', !pol.handlerRan, JSON.stringify(pol));
  t('under the policy, a picture or request to another site is refused', pol.fetchOther === 'refused' && pol.violations.includes('img-src') && pol.violations.includes('connect-src'), JSON.stringify(pol));
  t('under the policy, Open5e (the monster data) is still reachable', pol.open5e === 'ok', JSON.stringify(pol));
  t('Open5e\'s "next page" is only followed to Open5e', pol.pages === 1 && pol.followedElsewhere.length === 0, JSON.stringify(pol));
  const bad = Object.entries(steps).filter(([, v]) => v !== 'ok');
  t('every view opened with hostile data in every stored record', bad.length === 0, JSON.stringify(bad));
  const hits = [...new Set(r.hits.concat(dispHits))];
  t('no hostile markup reached the page (tracker, display window, preview)', hits.length === 0, hits.join(' '));
  t('no hostile payload ran', r.x.length === 0, r.x.join(' '));
  t('no hostile element is in the page', r.injected.length === 0, r.injected.join(' '));
  t('the hostile web address was never asked for', fetched.length === 0, fetched.join(' '));
  t('odd keys in files change no prototype', !extra.err && extra.polluted.length === 0, JSON.stringify(extra));
  t('the stat block, defence and spell readers stay quick on long, awkward text', !extra.err && extra.slow.length === 0, JSON.stringify(extra.slow));
  t('no page errors', errs.length === 0, errs.slice(0, 4).join(' | '));
  let pass = 0, fail = 0;
  for (const x of results) { if (x.ok) pass++; else fail++; console.log((x.ok ? '  ✓ ' : '  ✗ ') + x.name + (x.ok || !x.detail ? '' : '  → ' + x.detail)); }
  console.log(`Hostile: ${pass} passed, ${fail} failed (${path.basename(target)})`);
  console.log(fail ? '✗ hostile input got through' : '✓ hostile input stays inert');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
