// Shared by the Playwright runners (v1.124): every browser context they open
// starts as a returning user who has already answered the online-library
// notice with "Not now", so the notice doesn't cover the page and nothing is
// fetched. run-privacy.js tests the notice itself, and doesn't use this.
//
// The answer is written once per context, from a blank local page that is then
// closed, rather than by a script that runs as each page loads: storage touched
// that early made a later quick reload sometimes read storage from before the
// test's own writes.
const fs = require('fs'), os = require('os'), path = require('path');
const blank = path.join(os.tmpdir(), 'mtz-consent-blank.html');
try { fs.writeFileSync(blank, '<!doctype html><title>seed</title>'); } catch (e) {}

module.exports = function answeredOffline(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (opts) => {
    const ctx = await newContext(opts);
    const p = await ctx.newPage();
    await p.goto('file://' + blank);
    await p.evaluate(() => {
      const v = JSON.stringify({ ok: false, at: '2026-01-01T00:00:00.000Z' });
      if (!localStorage.getItem('dev_enc_online')) localStorage.setItem('dev_enc_online', v);
      if (!localStorage.getItem('enc_online')) localStorage.setItem('enc_online', v);
    });
    await p.waitForTimeout(150);
    await p.close();
    return ctx;
  };
  browser.newPage = async (opts) => { const ctx = await browser.newContext(opts); return ctx.newPage(); };
  return browser;
};
