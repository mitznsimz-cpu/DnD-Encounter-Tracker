// Privacy runner (v1.124): nothing leaves the computer until the person agrees.
// Every request a page makes is recorded, and anything that isn't the file
// itself (or data built into it) counts as going online.
//
//  * First visit: the welcome screen comes first and the online-library
//    notice follows it, however the welcome is closed (v1.125). Nothing at
//    all is fetched: no fonts (they're built in), no Open5e, nothing.
//  * Someone already using the tracker gets the notice without the welcome.
//  * "Not now" is remembered: the tracker stays offline across reloads.
//  * ↺ Refresh Monster DB always asks first, says where it goes, and fetches
//    only once agreed; that agreement covers the one download.
//  * "I understand and agree" lets the library download and update checks run.
//  * More ▸ Online library shows the current answer and turns it off again.
//  * Escape leaves it undecided: asked again next time.
//  * The table display window never asks and never fetches.
//
// Open5e itself is stood in for (the requests are answered locally), so the
// test needs no network and proves only what the tracker tries to reach.
// Usage: node tests/run-privacy.js <file.html> [dev|prod]
const { chromium } = require('playwright');
const path = require('path');
const target = path.resolve(process.argv[2] || 'tracker.html');
const url = 'file://' + target;
let pass = 0, fail = 0;
const t = (name, ok, extra) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok || extra === undefined ? '' : '  → ' + String(extra).slice(0, 300))); };
const wait = (p, ms) => p.waitForTimeout(ms);
const EMPTY = JSON.stringify({ count: 0, next: null, previous: null, results: [] });

async function freshContext(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const outside = [];
  ctx.on('request', r => { const u = r.url(); if (!/^(file|data|blob|about):/i.test(u)) outside.push(u); });
  await ctx.route(/open5e\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: EMPTY }));
  const errs = []; ctx.on('weberror', e => errs.push(e.error().message));
  return { ctx, outside, errs };
}
const welcomeOn = (p) => p.evaluate(() => document.getElementById('welcomeModal').classList.contains('on'));
const noticeOn = (p) => p.evaluate(() => document.getElementById('onlineModal').classList.contains('on'));
const consent = (p) => p.evaluate(() => { const v = onlineConsent(); return v ? v.ok : null; });

(async () => {
  const build = process.argv[3] || 'dev';
  const browser = await chromium.launch();
  const html = require('fs').readFileSync(target, 'utf8');

  console.log('Built in');
  t('no font service in the file (fonts are built in)', !/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html) && /@font-face\{font-family:'Cinzel'/.test(html));
  t('font licence travels with the fonts', /SIL Open Font License, Version 1\.1/.test(html) && /The Cinzel Project Authors/.test(html) && /The Crimson Pro Project Authors/.test(html));

  console.log('First visit');
  const A = await freshContext(browser);
  const page = await A.ctx.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await wait(page, 1500);
  t('the welcome screen comes first, without the notice', (await welcomeOn(page)) && !(await noticeOn(page)));
  t('nothing has gone online behind the welcome', A.outside.length === 0, A.outside.join(' | '));
  await page.click('#welcomeModal .welcome-btn-secondary[data-action="dismissWelcome"]'); await wait(page, 300);
  t('Start Empty: the online-library notice follows', !(await welcomeOn(page)) && (await noticeOn(page)));
  t('it names Open5e and says what is sent', await page.evaluate(() => {
    const m = document.getElementById('onlineModal').textContent;
    return /Open5e/.test(m) && /open5e\.com/.test(m) && /IP address/.test(m) && /stays on this device/.test(m); }));
  t('nothing has gone online', A.outside.length === 0, A.outside.join(' | '));
  t('the real fonts are in use, from the file', await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('700 20px Cinzel') && document.fonts.check('16px "Crimson Pro"') &&
           [...document.fonts].filter(f => /Cinzel|Crimson Pro/.test(f.family)).some(f => f.status === 'loaded'); }));
  t('library status says it isn\'t downloaded', /not downloaded/i.test(await page.evaluate(() => document.getElementById('dbTxt').textContent)));

  // Escape: undecided, asked again next time.
  await page.keyboard.press('Escape'); await wait(page, 100);
  t('Esc closes it without deciding', !(await noticeOn(page)) && (await consent(page)) === null);
  await page.reload({ waitUntil: 'domcontentloaded' }); await wait(page, 600);
  t('…so it\'s asked again on the next visit, without the welcome', (await noticeOn(page)) && !(await welcomeOn(page)));

  // Not now.
  await page.click('#onlineDeclineBtn'); await wait(page, 300);
  t('"Not now, stay offline" is remembered', !(await noticeOn(page)) && (await consent(page)) === false);
  t('status: offline by choice', /Offline by choice/.test(await page.evaluate(() => document.getElementById('dbTxt').textContent)));
  await page.reload({ waitUntil: 'domcontentloaded' }); await wait(page, 1200);
  t('reload: no notice, still nothing online', !(await noticeOn(page)) && A.outside.length === 0, A.outside.join(' | '));

  // More ▸ Online library shows the answer.
  await page.click('#moreMenuBtn'); await wait(page, 150);
  t('More menu shows "Online library: Off"', /Online library: Off/.test(await page.locator('#mOnlineItem').textContent()));
  await page.click('#mOnlineItem'); await wait(page, 200);
  t('…and opens the notice with the current answer', await noticeOn(page) &&
    /Right now: off/.test(await page.evaluate(() => document.getElementById('onlineState').textContent)) &&
    (await page.locator('#onlineAgreeBtn').textContent()) === 'I understand and agree');
  await page.keyboard.press('Escape'); await wait(page, 100);

  // A manual Refresh always asks first.
  await page.evaluate(() => forceRefreshDB()); await wait(page, 200);
  const q = await page.evaluate(() => ({ on: document.getElementById('mtzModalBg').classList.contains('on'),
    title: document.getElementById('mtzModalHdr').textContent, msg: document.getElementById('mtzModalMsg').textContent }));
  t('Refresh asks first, naming Open5e and the IP address', q.on && /Download from Open5e/.test(q.title) && /open5e\.com/.test(q.msg) && /IP address/.test(q.msg), JSON.stringify(q));
  await page.evaluate(() => mtzModalClose(false, true)); await wait(page, 600);
  t('cancel: nothing online', A.outside.length === 0, A.outside.join(' | '));
  await page.evaluate(() => forceRefreshDB()); await wait(page, 150);
  await page.evaluate(() => mtzModalClose(true)); await wait(page, 1500);
  t('agree to the refresh: it downloads from Open5e', A.outside.some(u => /api\.open5e\.com\/v2\/creatures/.test(u)), A.outside.slice(0, 3).join(' | '));
  t('…and only Open5e', A.outside.every(u => /^https:\/\/api\.open5e\.com\//.test(u)), A.outside.filter(u => !/api\.open5e\.com/.test(u)).join(' | '));
  t('…without turning the online library on', (await consent(page)) === false);
  const afterRefresh = A.outside.length;
  await page.reload({ waitUntil: 'domcontentloaded' }); await wait(page, 1500);
  t('next visit after that one-off refresh: nothing online', A.outside.length === afterRefresh, A.outside.slice(afterRefresh).join(' | '));
  t('no page errors', A.errs.length === 0, A.errs.join(' | '));
  await A.ctx.close();

  console.log('Agreeing, then turning it off');
  const B = await freshContext(browser);
  const p2 = await B.ctx.newPage();
  await p2.goto(url, { waitUntil: 'domcontentloaded' }); await wait(p2, 800);
  t('nothing online before the answer', B.outside.length === 0, B.outside.join(' | '));
  await p2.click('#welcomeModal [data-action="loadSample"]'); await wait(p2, 400);
  t('Load Sample Encounter: the sample loads and the notice follows', (await noticeOn(p2)) && !(await welcomeOn(p2)) &&
    (await p2.evaluate(() => cbs.length)) === 7);
  t('still nothing online', B.outside.length === 0, B.outside.join(' | '));
  await p2.click('#onlineAgreeBtn'); await wait(p2, 1500);
  t('"I understand and agree" is remembered', (await consent(p2)) === true && !(await noticeOn(p2)));
  t('…and the library downloads from Open5e, and only Open5e', B.outside.some(u => /api\.open5e\.com\/v2\/(creatures|spells)/.test(u)) &&
    B.outside.every(u => /^https:\/\/api\.open5e\.com\//.test(u)), B.outside.slice(0, 4).join(' | '));
  const n1 = B.outside.length;
  await p2.reload({ waitUntil: 'domcontentloaded' }); await wait(p2, 1500);
  t('agreed: no notice or welcome on the next visit, and it may go online', !(await noticeOn(p2)) && !(await welcomeOn(p2)) && B.outside.length > n1);
  await p2.evaluate(() => openAbout()); await wait(p2, 150);
  await p2.click('#welcomeModal .welcome-btn-secondary[data-action="dismissWelcome"]'); await wait(p2, 250);
  t('About (the same screen) closes without bringing the notice back', !(await welcomeOn(p2)) && !(await noticeOn(p2)));
  await p2.evaluate(() => openOnlineNotice('settings')); await wait(p2, 150);
  t('More ▸ Online library: "Right now: on", with "Turn it off"', /Right now: on/.test(await p2.evaluate(() => document.getElementById('onlineState').textContent)) &&
    (await p2.locator('#onlineDeclineBtn').textContent()) === 'Turn it off');
  await p2.click('#onlineDeclineBtn'); await wait(p2, 200);
  t('turned off', (await consent(p2)) === false);
  const n2 = B.outside.length;
  await p2.reload({ waitUntil: 'domcontentloaded' }); await wait(p2, 1500);
  t('turned off: the next visit goes nowhere', B.outside.length === n2, B.outside.slice(n2).join(' | '));
  t('no page errors', B.errs.length === 0, B.errs.join(' | '));
  await B.ctx.close();

  console.log('Other ways past the welcome');
  for (const [how, act] of [
    ['Esc',                 (p) => p.keyboard.press('Escape')],
    ['the cross',           (p) => p.click('#welcomeModal .welcome-close')],
    ['View Help',           (p) => p.click('#welcomeModal [data-action="welcomeToHelp"]')],
  ]) {
    const W = await freshContext(browser);
    const pw = await W.ctx.newPage();
    await pw.goto(url, { waitUntil: 'domcontentloaded' }); await wait(pw, 700);
    const first = await welcomeOn(pw);
    await act(pw); await wait(pw, 300);
    t(`${how}: the notice follows the welcome`, first && !(await welcomeOn(pw)) && (await noticeOn(pw)) && W.outside.length === 0, W.outside.join(' | '));
    if (how === 'Esc') {
      await pw.reload({ waitUntil: 'domcontentloaded' }); await wait(pw, 600);
      t('…and the welcome isn\'t shown again, only the unanswered notice', !(await welcomeOn(pw)) && (await noticeOn(pw)));
    }
    await W.ctx.close();
  }
  const R = await freshContext(browser);
  const pr = await R.ctx.newPage();
  await pr.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const v = JSON.stringify({ cbs: [], round: 1, active: -1, uid: 0, combatLog: [] });
    localStorage.setItem('dev_enc_state', v); localStorage.setItem('enc_state', v);
  });
  await pr.goto(url, { waitUntil: 'domcontentloaded' }); await wait(pr, 800);
  t('someone already using it: the notice, without the welcome', !(await welcomeOn(pr)) && (await noticeOn(pr)) && R.outside.length === 0, R.outside.join(' | '));
  t('no page errors', R.errs.length === 0, R.errs.join(' | '));
  await R.ctx.close();

  console.log('Table display window');
  const C = await freshContext(browser);
  const p3 = await C.ctx.newPage();
  await p3.goto(url + '#table-display', { waitUntil: 'domcontentloaded' }); await wait(p3, 1200);
  t('the display window never asks and never fetches', C.outside.length === 0 &&
    await p3.evaluate(() => getComputedStyle(document.getElementById('onlineModal')).display === 'none'), C.outside.join(' | '));
  await C.ctx.close();

  await browser.close();
  console.log(`Privacy: ${pass} passed, ${fail} failed (${path.basename(target)} as ${build})`);
  if (fail) process.exit(1);
  console.log('✓ nothing goes online without agreement');
})().catch(e => { console.error(e); process.exit(1); });
