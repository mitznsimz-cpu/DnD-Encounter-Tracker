#!/usr/bin/env node
/*
 * MitzNSimz Encounter Tracker — static invariants runner
 *
 * Checks the release checklist and permanent regression guards against a build,
 * without needing a browser. Run on BOTH dev and prod builds before release.
 *
 * Usage:
 *   node tests/run-invariants.js                (checks ../index.html, expects prod)
 *   node tests/run-invariants.js dev.html dev   (checks a dev build)
 *
 * Requires: Node only.
 */
const fs = require('fs');
const path = require('path');

const target = process.argv[2] || path.join(__dirname, '..', 'index.html');
const buildKind = process.argv[3] || 'prod'; // 'prod' | 'dev'
const html = fs.readFileSync(target, 'utf8');

let pass = 0, fail = 0;
const t = (label, ok, detail='') => {
  if (ok) { pass++; console.log('✓ ' + label); }
  else    { fail++; console.log('✗ ' + label + (detail ? ' — ' + detail : '')); }
};

// ── 1. Version-string consistency (the 4 display strings must agree)
const versions = [
  (html.match(/<title>[^<]*?(v\d+\.\d+(?:\.\d+)?)(?: - DEV)?<\/title>/) || [])[1],
  (html.match(/letter-spacing:\.04em;flex-shrink:0">(v\d+\.\d+(?:\.\d+)?)<\/span>/) || [])[1],
  ...[...html.matchAll(/Encounter Tracker · (v\d+\.\d+(?:\.\d+)?)</g)].map(m => m[1]),
];
const vSet = new Set(versions.filter(Boolean));
t(`version strings consistent (found: ${[...vSet].join(', ') || 'none'})`,
  vSet.size === 1 && versions.filter(Boolean).length >= 4,
  `${versions.filter(Boolean).length}/4 strings, ${vSet.size} distinct`);

// ── 1b. Dev builds say so in the browser tab (Pete's release tweak, adopted v1.117+):
//        "… v1.117 - DEV" in dev, plain "… v1.117" in prod.
const devTitle = /<title>[^<]* - DEV<\/title>/.test(html);
t(`page title ${buildKind === 'prod' ? 'has no' : 'ends with'} " - DEV" for ${buildKind} build`,
  buildKind === 'prod' ? !devTitle : devTitle);

// ── 2. STORAGE_NS matches build kind
const ns = (html.match(/const STORAGE_NS = '([^']*)'/) || [])[1];
t(`STORAGE_NS is ${buildKind === 'prod' ? "''" : "'dev_'"} for ${buildKind} build`,
  buildKind === 'prod' ? ns === '' : ns === 'dev_', `got '${ns}'`);

// ── 3. No unguarded localStorage.setItem (v1.40 hardening guard)
const lines = html.split('\n');
const unguarded = [];
lines.forEach((l, i) => {
  if (l.includes('.setItem(')) {
    const ctx = lines.slice(Math.max(0, i - 8), i + 2).join('\n');
    if (!ctx.includes('try')) unguarded.push(i + 1);
  }
});
t('all localStorage.setItem calls try-guarded', unguarded.length === 0, `unguarded at lines ${unguarded.join(',')}`);

// ── 4. combatLog persisted and restored (v1.45 guard)
t('save() persists combatLog', /setItem\('enc_state',JSON\.stringify\(\{[^}]*combatLog/.test(html));
t('loadState() restores combatLog', /combatLog=Array\.isArray\(d\.combatLog\)/.test(html));
t('combatLog trimmed to cap in save()', /combatLog\.length > 2000/.test(html));

// ── 5. buildInlineSB renders all four defence rows (v1.43 guard)
const inlineSB = html.slice(html.indexOf('function buildInlineSB'), html.indexOf('function buildInlineSB') + 4000);
['Vulnerabilities', 'Resistances', 'Immunities', 'Condition Immunities'].forEach(row =>
  t(`buildInlineSB renders ${row} row`, inlineSB.includes(`'${row}'`)));

// ── 6. Stat-block cache gated on slug (v1.43 guard)
t('_sbHTMLCache read gated on m.slug', /m\.slug && _sbHTMLCache\[m\.slug\]/.test(html));
t('_sbHTMLCache write gated on m.slug', /if \(m\.slug\) _sbHTMLCache\[m\.slug\] = html/.test(html));

// ── 7. Group add respects addAsType (v1.42 guard)
const dropGroup = html.slice(html.indexOf('function dropGroup'), html.indexOf('function dropGroup') + 2500);
t('dropGroup reads addAsType for combatant type', /addAsType === 'ally'/.test(dropGroup));
t('groups pane has its own add-as toggle', /groupsPane[\s\S]{0,600}add-as-toggle|add-as-toggle[\s\S]{0,600}groupsPane/.test(html) || (html.match(/class="add-as-toggle"/g)||[]).length >= 2, `toggle instances: ${(html.match(/class="add-as-toggle"/g)||[]).length}`);

// ── 8. Logo stored once, hydrated (v1.40 guard)
// v1.115: the logo became a 135x160 WebP (~16 KB of base64, was a 107.5 KB PNG).
// Exactly one copy, small, and no large PNG creeping back in.
const logoDecl = html.match(/const MITZNSIMZ_LOGO = 'data:image\/webp;base64,([A-Za-z0-9+/=]+)'/);
t('logo embedded once as compact WebP', !!logoDecl && logoDecl[1].length < 25000 &&
  (html.match(/data:image\/webp;base64,[A-Za-z0-9+/=]{5000,}/g) || []).length === 1,
  logoDecl ? `${logoDecl[1].length} b64 chars` : 'MITZNSIMZ_LOGO not a WebP data URI');
const bigPngs = (html.match(/data:image\/png;base64,[A-Za-z0-9+/=]{20000,}/g) || []);
t('no large embedded PNG', bigPngs.length === 0, `found ${bigPngs.length}`);
t('hydrateLogos present and re-run on DOMContentLoaded', /hydrateLogos\(\);[\s\S]{0,200}DOMContentLoaded', hydrateLogos/.test(html));

// ── 9. Off-canvas panels use transform not right-offset (v1.40 guard)
t('no right:-Npx off-canvas panels remain', !/right:-\d/.test(html));

// ── 10. Hygiene
t('no console.log in shipped code', !/console\.log\(/.test(html), 'console.log found');
t('no TODO/FIXME/HACK markers', !/\b(TODO|FIXME|HACK)\b/.test(html));

// ── 11. aria-live turn announcements (v1.40 guard)
t('turn banner is aria-live', /id="bnr" aria-live="polite"/.test(html));

// ── 12. DB freshness check wired at both DB-ready points (v1.46 guard)
t('checkDBFreshness defined', /async function checkDBFreshness/.test(html));
t('freshness checked at both dbReady points', (html.match(/checkDBFreshness\(\);/g) || []).length >= 2, `hook count: ${(html.match(/checkDBFreshness\(\);/g) || []).length}`);
t('freshness note appended to refresh caption', /_freshNote\(\)/.test(html));

// ── 14. Lair pip wired end-to-end (v1.55 guard)
t('detectLairMax defined', /function detectLairMax/.test(html));
t('lair pip rendered and toggle wired', /data-action="toggleLair"/.test(html) && /toggleLair:/.test(html));
t('lair resets on round increment', /round\+\+;[\s\S]{0,120}lairUsed = 0/.test(html));
t('spawnLairCard defined and wired', /function spawnLairCard/.test(html) && (html.match(/spawnLair:/g)||[]).length >= 3);
t('roll-all preserves other-type initiative', /if \(c\.type === 'other'\) return;/.test(html));
// Every combatant-creation site that detects legendary must also detect lair —
// this is the audit that caught the v1.58 gaps (two sites missing lair fields).
const legSites = (html.match(/legendaryMax:\s*detectLegendaryMax\(m\)/g) || []).length;
const lairSites = (html.match(/lairMax:\s*detectLairMax\(m\)/g) || []).length;
t('all legendary-detecting creation sites also detect lair (' + legSites + ' sites)', legSites > 0 && legSites === lairSites, legSites + ' leg vs ' + lairSites + ' lair');
t('parser-editor path stashes legendary_desc', /populateCustomMonsterFromParser\(p\) \{\n  _cmLegendaryDesc/.test(html));
t('lair pip live-checks for existing lair card', /cbs\.some\(x => x\.statSlug === 'lair-' \+ c\.statSlug\)/.test(html));
// ── 16. Lair button state must be live, not cached (v1.59 guard)
t('lair slot placeholder in cached SB html', /<!--LAIR_SLOT-->/.test(html));
t('lair slot substituted on both return paths', /function _sbSlots\(html, m, opts\)[\s\S]{0,300}_applyLairSlot\(html, m\)/.test(html) &&
  (html.slice(html.indexOf('function buildInlineSB('), html.indexOf('function buildInlineSB(') + 9000).match(/return _sbSlots\(/g)||[]).length >= 2);   // both via _sbSlots (v1.146)
// ── 17. Hide-defeated (v1.60 guards)
t('hideDead persisted with try-guard', /try \{ localStorage\.setItem\('enc_hide_dead'/.test(html));
t('hide-defeated wired: pill, dispatcher, keyboard', /data-action="toggleHideDead"/.test(html) && /toggleHideDead: \(\) => toggleHideDead\(\)/.test(html) && /e\.key==='h'\|\|e\.key==='H'/.test(html));
t('render filter exempts active combatant', /hideDead && cbs\[i\]\.dead && i !== active/.test(html));
t('hideDead declared with core state vars (boot-safe, v1.61)', (() => {
  // Position-based rather than a fixed character window: every added state
  // line used to push hideDead out of the window and fail this spuriously.
  // What actually matters is that it is declared BEFORE anything that renders.
  const core = html.indexOf('let cbs = []');
  const hd   = html.indexOf('let hideDead = false');
  const fn   = html.indexOf('function render()');
  return core > -1 && hd > core && fn > -1 && hd < fn;
})());
// ── 18. Turn-visibility set (v1.62 guards)
t('turn chevron with reduced-motion guard', /turnPulse 2s/.test(html) && /prefers-reduced-motion: reduce\)\{\.cb\.active::before\{animation:none/.test(html));
t('active ring + inverted init circle', /box-shadow:0 0 0 2px var\(--gold\),0 0 0 5px var\(--gold-dim\)/.test(html) && /\.cb\.active \.init-b[\s\S]{0,120}background:var\(--gold\)/.test(html));
t('jumpToActive wired in both banners', /function jumpToActive/.test(html) && (html.match(/data-action="jumpToActive"/g)||[]).length === 2 && (html.match(/jumpToActive: \(\) => jumpToActive\(\)/g)||[]).length === 2);
// ── 19. buildCardHTML decomposition (v1.63 guards)
const cardHelpers = (html.match(/^function card[A-Z][A-Za-z]*HTML\(/gm)||[]).length;
t('card section helpers extracted (16+)', cardHelpers >= 16, cardHelpers + ' helpers');
const bchStart = html.indexOf('function buildCardHTML(c, ctx) {');
const bchEnd = html.indexOf('\n}', html.indexOf('<div class="cb-sb">', bchStart));
t('buildCardHTML assembler stays slim (<80 lines)', bchStart > -1 && (html.slice(bchStart, bchEnd).split('\n').length) < 80);
// ── 20. Banner visibility single-owner (v1.64 guard)
t('no inline banner display:none hack', !/bnr\.style\.display\s*=\s*'none'/.test(html) && !/bnr\){bnr\.style\.display='none'/.test(html));
t('render owns banner visibility (defensive clear)', /bnr\.style\.display = '';/.test(html));
// ── 21. Generator rules (v1.65 guards)
t('2024 ruleset uses no encounter multiplier', /xpRuleset === '2024' \? \(\(\) => 1\)/.test(html));
t('generator verifies band and classifies honestly', /classify\(adj2\) === difficulty/.test(html) && /diffLabels\[actualDiff\]/.test(html));
// ── 22. Undoable New Encounter (v1.66 guards)
t('new encounter snapshots before wipe, keeps history', /if \(cbs\.length(?: \|\| encSpots\.length)?\) pushHistory\((?:\{ spots: encSpots \})?\);\n  cbs=\[\];round=1/.test(html) && !/cbs=\[\];round=1;active=-1;uid=0;selectedIds\.clear\(\);collapsedGroups\.clear\(\);\n  combatLog=\[\]; actionHistory=\[\]/.test(html));
t('history-clearing sites refresh the undo badge', (html.match(/actionHistory=\[\]; updateUndoBtn\(\);/g)||[]).length === 2);
t('new-encounter dialog mentions Undo and that the log carries on (v1.120)', /Start a new encounter\? Undo can bring the combatants back\. The combat log carries on/.test(html));
// ── 23. Environment pipeline (v1.67 guards)
t('cache version 6 (environments in shape)', /const CACHE_VERSION = 6;/.test(html));
t('environments kept by both normalizers', (html.match(/environments:\(m\.environments\|\|\[\]\)\.map/g)||[]).length === 2);
t('env dropdown collated from DB after load', /function populateEnvDropdown/.test(html) && (html.match(/populateEnvDropdown\(\);/g)||[]).length >= 2);
t('env dropdown sorted alphabetically (v1.72)', /const names = Object\.keys\(counts\)\.sort\(\(a,b\) => a\.localeCompare\(b\)\);/.test(html));
// ── 26. No orphaned dispatcher actions (v1.74)
// Every action wired into a dispatcher must have something in the DOM that
// triggers it. The absent-player toggle was mapped, implemented and documented
// for months with NO button rendering it — this check makes that impossible.
// Exceptions: actions whose data-action is generated at runtime from a string
// argument (the spell-variant pills), so no literal appears in source.
const DYNAMIC_ACTIONS = ['spellSBVariant', 'sppopVariant'];
const mappedActions = (html.match(/^\s{2}([a-zA-Z][A-Za-z0-9_]*):\s*\((?:el|e)?[^)]*\)\s*=>/gm) || [])
  .map(s => s.trim().split(':')[0]);
const renderedActions = new Set((html.match(/data-action="([a-zA-Z][A-Za-z0-9_]*)"/g) || [])
  .map(s => s.slice(13, -1)));
// v1.115: field handlers (FIELD_ACTIONS) are triggered by data-on-input /
// data-on-change / data-on-key rather than data-action.
const fieldUses = (html.match(/data-on-(?:input|change|key)="([a-zA-Z][A-Za-z0-9_]*)"/g) || [])
  .map(s => s.slice(s.indexOf('"') + 1, -1));
fieldUses.forEach(a => renderedActions.add(a));
const orphanActions = mappedActions.filter(a => !renderedActions.has(a) && !DYNAMIC_ACTIONS.includes(a));
t('no orphaned dispatcher actions (nothing to click)', orphanActions.length === 0, orphanActions.join(', '));
t('absent toggle is reachable on player cards (v1.74)', /data-action="toggleAbsent"/.test(html) && /c\.type==='player'\?`<button class="cond-btn\$\{c\.absent\?' active':''\}"/.test(html));
t('env filter is exact match with honest fallback note', /\.includes\(env\)\);/.test(html) && /drew from all environments instead/.test(html));
// ── 24. Tiered boss+minions + sample hardening (v1.68 guards)
t('affinity tiers present in shared helper (name family → type → any)', /function genAffinityPool/.test(html) && /const tier1 = cands\.filter/.test(html) && /const tier2 = lty \? cands\.filter/.test(html));
t('variety stays within the matched tier, chosen from a window', /const kin = genAffinityPool\(boss, minionCands\)/.test(html) && /nearest\(kin, perMinion\)\.slice\(0, 5\)/.test(html) && /const others = kinNear\.filter/.test(html));
t('boss+minions is count-first with a real retinue (v1.71)', /const wantMinions = \[2,2,3,4,4,6\]/.test(html) && /const rawTarget = target \/ mult\(n\)/.test(html));
t('crowd shapes never settle for a lone monster', /const wantsCrowd = \(type === 'horde' \|\| type === 'boss_minions'\)/.test(html) && /crowdOK = !wantsCrowd \|\| sel\.length >= 3/.test(html));
t('party persisted and restored (v1.71)', /localStorage\.setItem\('enc_party'/.test(html) && /function persistParty/.test(html) && /persistParty\(\);   \/\/ party changes are saved/.test(html));
t('roster portraits re-link after reload (v1.76)', /function _adoptPlayerAvatars/.test(html) && /_syncXpAvatars\(\) \{[\s\S]{0,240}_adoptPlayerAvatars\(\);/.test(html));
// ── 27. Mini photos (v1.77 guards)
// The isolation guarantee is the important one: Refresh Database clears
// db_cache wholesale, so user photographs must live in their own store.
t('mini photos use an isolated IDB store', /const IDB_PHOTOS\s*=\s*'mini_photos'/.test(html) && /IDB_VERSION = 2/.test(html));
t('miniIndex declared with core state (boot-safe, v1.77)', /let miniIndex = \{\};[\s\S]{0,200}let hideDead = false/.test(html));
t('photo store created on upgrade, db_cache untouched', /objectStoreNames\.contains\(IDB_PHOTOS\)\) db\.createObjectStore\(IDB_PHOTOS\)/.test(html));
t('photo helpers never touch IDB_STORE', !/_photoTx[\s\S]{0,200}IDB_STORE/.test(html));
t('caps enforced with a route to the manager', /MINI_MAX_PHOTOS = \d+/.test(html) && /MINI_MAX_BYTES/.test(html) && /Manage Mini Photos/.test(html));
t('photo capture is EXIF-aware', /imageOrientation: 'from-image'/.test(html));
t('mini photos included in full backup', /miniPhotos/.test(html) && /_restoreMiniPhotos/.test(html));
t('stat block photo slot substituted live', /function _sbSlots\(html, m, opts\)[\s\S]{0,300}_applyMiniSlot\(html, m\)/.test(html) &&
  (html.slice(html.indexOf('function buildInlineSB('), html.indexOf('function buildInlineSB(') + 9000).match(/return _sbSlots\(/g)||[]).length >= 2);   // both via _sbSlots (v1.146)
// Photo actions must be reachable from EVERY surface that shows a stat block:
// the Monster DB panel, the combatant side panel (wide screens) and the inline
// card block (narrow screens). v1.77 shipped wired to only one of them.
t('photo actions wired on all stat-block surfaces (v1.78)',
  (html.match(/pickMiniPhoto:\s*\(el\) => pickMiniPhoto/g)||[]).length >= 3 &&
  /cbSBPanel'\)[\s\S]{0,400}pickMiniPhoto/.test(html));
t('DB panel shows the photo block (v1.78; from the shared stat block since v1.146)', (() => {
  const sb = html.slice(html.indexOf('function showStatBlock('), html.indexOf('function linkSpells('));
  return sb.includes('buildInlineSB(m, { lair: false })') && /setTimeout\(hydrateMiniPhotos, 0\)/.test(sb);
})());
// ── 28. Group tie-break (v1.79 guards)
t('group move works on blocks within one initiative', /function moveGroup/.test(html) && /function _tieBlocks/.test(html) && /c\.initiative === init/.test(html));
t('group move buttons wired and whole control exempt from collapse', /data-action="moveGroupUp"/.test(html) && /moveGroupUp:\s*\(el, e\)/.test(html) && /closest\('\.group-move-btns'\)\) return;/.test(html));
t('group order control is visually distinct from the collapse caret (v1.80)', /group-move-label/.test(html) && /\.group-move-btns\{[^}]*border-left/.test(html));
// Same control, different scope — the group arrows must share the per-card
// arrows' visual language (v1.81), so they can't drift into looking unrelated.
t('group and card move arrows share one visual language (v1.81)',
  /\.group-move-btn\{[^}]*background:none;border:none;color:var\(--text3\);[^}]*font-size:13px/.test(html) &&
  /\.cb-move-btn\{background:none;border:none;color:var\(--text3\)[^}]*font-size:13px/.test(html));
// ── 29. Initiative roll modes (v1.82 guards)
t('one shared roller for both roll paths', /function rollInitFor\(list, mode\)/.test(html) && /rollInitFor\(cbs\)/.test(html) && /rollInitFor\(getSelected\(\), mode\)/.test(html));
t('roll mode persisted and boot-safe', /let initRollMode = 'group';/.test(html) && /localStorage\.setItem\('enc_init_mode'/.test(html) && /let initRollMode[\s\S]{0,400}let hideDead = false/.test(html));
t('initiative bonus applied from the stat block', /initiative_bonus !== undefined && [\s\S]{0,90}dexterity \|\| 10\) - 10\) \/ 2\)/.test(html) && /d20 \+ bonus/.test(html));
t('split reroll available without changing the global mode', /bulkRerollSplit: \(\) => bulkRerollInit\('individual'\)/.test(html) && /data-action="bulkRerollSplit"/.test(html));
// ── 30. Adaptive cards, display modes, resize, dev diagnostic (v1.84)
// v1.103: container queries replaced by width classes. `container-type` on a
// scrolling element triggered a Safari repaint failure (blank combatant list),
// so the same adaptation is driven by a ResizeObserver instead. The card must
// still respond to ITS OWN width, never the viewport — that part is unchanged.
t('card layout keyed to the list width, not the viewport', /function applyListWidthClasses/.test(html) && /\.list-area\.lw-narrow \.cb\{grid-template-columns/.test(html) && !/container-type:inline-size/.test(html));
t('width classes recomputed when the list resizes', /new ResizeObserver\(\(\) => applyListWidthClasses\(\)\)\.observe\(la\)/.test(html) && /initListWidthWatcher\(\);/.test(html));
t('narrow tier lets the action row wrap', /\.list-area\.lw-tiny \.act-row\{flex-wrap:wrap/.test(html));
t('stat block display modes wired', /const SB_MODES = \['auto', 'side', 'below', 'popup'\]/.test(html) && /data-action="mSbMode"/.test(html) && /html\[data-sbmode="popup"\]/.test(html));
// A chooser, not a cycling menu item (v1.85): with four options, cycling meant
// reopening the menu up to three times, and the labels don't explain themselves.
t('display mode uses a chooser with descriptions', /function openSbModeChooser/.test(html) && /SB_MODE_DESC/.test(html) && /setSbModeChoice/.test(html) && !/function cycleSbMode/.test(html));
// The pop-up is reference material read WHILE acting on the card, so it must not
// lock the UI behind a backdrop (matches the spell popup).
t('pop-up does not block the rest of the UI', !/sbPopBackdrop/.test(html) && /sbDisplayMode==='popup' && document\.getElementById\('cbSBPanel'\)/.test(html));
t('panel width clamped on apply and on resize', /SB_MIN_W = 300/.test(html) && /window\.addEventListener\('resize', applySbWidth\)/.test(html));
t('resize grip is touch-capable', /#sbResizeGrip\{[^}]*touch-action:none/.test(html) && /pointerdown/.test(html));
// The diagnostic must be inert in prod. It is gated on STORAGE_NS, which the
// prod build empties — so no second build difference is needed.
t('layout diagnostic gated to dev builds', /const IS_DEV_BUILD = !!STORAGE_NS;/.test(html) && /if \(!IS_DEV_BUILD\) return;/.test(html));
// v1.86: the button was wired to the wrong dispatcher and revealed from the
// database-load path, so it was present but dead. Both are now pinned.
t('diagnostic button wired to the About dialog', /const WELCOME_ACTIONS = \{\n\s*openLayoutDiagnostic:/.test(html));
t('diagnostic button revealed independently of DB load', /if \(IS_DEV_BUILD\) \{ const _d = document\.getElementById\('devDiagBtn'\)[\s\S]{0,120}wireDispatcher\(document\.getElementById\('cbSBPanel'\)/.test(html));
// ── 31. Draggable pop-ups (v1.87)
t('one shared drag helper for both pop-ups', /function makeDraggable\(el, handle, opts\)/.test(html) && /makeDraggable\(sb, sbBar/.test(html) && /makeDraggable\(sp, spBar/.test(html));
// The handle must be the header only: both pop-ups scroll, and touch-action:none
// on the body would kill that scrolling on touch devices.
t('drag handle is the header, not the body', /html\[data-sbmode="popup"\] \.cb-sb-panel-bar\{cursor:move;touch-action:none/.test(html) && !/\.cb-sb-panel-body\{[^}]*touch-action:none/.test(html));
t('pop-up position clamped and re-clamped on resize', /function _clampPopPos/.test(html) && /DRAG_EDGE/.test(html) && /if \(el\.dataset\.dragged !== '1'\) return;/.test(html));
t('dragging disabled on narrow screens', /DRAG_MIN_VW = 600/.test(html) && /window\.innerWidth < DRAG_MIN_VW\) return;/.test(html));
// ── 32. More menu fits its labels and the screen (v1.88)
t('more menu wide enough for its longest label and the accent row', /min-width:260px/.test(html));
// Six swatches previously had ~2px of slack, so any font or zoom change pushed
// the last one onto a second line. Below 650px the site-wide 44px tap-target
// rule applies and wrapping is the correct answer instead.
t('accent swatches stay on one line above the touch breakpoint', /\.more-menu-accent-row\{display:flex;flex-wrap:nowrap/.test(html) && /@media \(max-width:650px\)\{\n\s*\.more-menu-accent-row\{flex-wrap:wrap/.test(html));
t('accent caption removed (saves menu height)', !/accentCaption/.test(html));
// ── 34. Restart Encounter replaces Sort Initiative (v1.92)
// The old item was misleading: the list is auto-sorted from ten call sites, so
// its only real effect was silently clearing the active turn, unrecoverably.
t('Sort Initiative removed', !/mSortInit/.test(html) && !/Sort Initiative<\/button>/.test(html));
t('Restart Encounter present and undoable', /function restartEncounterConfirmed/.test(html) && /pushHistory\(\);\s*\/\/ recoverable/.test(html) && /data-action="mRestartEnc"/.test(html));
t('restart keeps initiative and absent flags', !/_restartCombatant[\s\S]{0,900}c\.initiative =/.test(html) && !/_restartCombatant[\s\S]{0,900}c\.absent =/.test(html));
t('restart writes a combat-log marker', /Encounter restarted/.test(html));
// ── 35. Jump list (v1.94)
t('jump list present and self-closing', /function toggleJumpList/.test(html) && /function jumpToId\(id\) \{\n  closeJumpList\(\);/.test(html) && /data-action="toggleJumpList"/.test(html));
// Filtering must listen to `input`, not `keydown`: a keydown handler misses
// paste, autofill and dictation.
t('jump filter driven by the input event', /addEventListener\('input', renderJumpList\)/.test(html));
t('jump list height and position clamped to the screen', /o\.scrollEl\.style\.maxHeight = Math\.max\(140/.test(html) && /pop\.style\.left = Math\.round\(left\)/.test(html));
// ── 36. Popups escape the scrolling toolbar's clipping (v1.97)
// .toolbar-primary becomes overflow-x:auto / overflow-y:hidden below 900px, and
// an ancestor with hidden overflow CLIPS absolutely positioned descendants. Both
// popups live inside it, so on narrow screens only the sliver within the
// toolbar's own height painted: 1 of 16 More items and 0 jump rows reachable.
t('popups use fixed positioning to escape ancestor clipping', /\.jump-list\{position:fixed/.test(html) && /\.more-menu\{position:fixed/.test(html));
t('one shared popup anchoring helper', /function anchorPopupToButton\(pop, btn, opts\)/.test(html) && (html.match(/anchorPopupToButton\(/g)||[]).length >= 3);
t('popup z-index above the card list', /\.jump-list\{[^}]*z-index:620/.test(html) && /\.more-menu\{[^}]*z-index:610/.test(html));
// ── 37. Party passive scores (v1.98)
t('passives stored and normalised', /function _cleanPassives/.test(html) && /let xpPassives = \[\]/.test(html) && /passives: _cleanPassives/.test(html));
// Parties saved before v1.98 have no passives field; they must load blank, and
// clearing a field must store null rather than an empty object.
t('passives are backwards compatible', /xpPassives = pc\.party\.map\(p => _cleanPassives\(p\.passives\)\)/.test(html) && /if \(c\.passives === undefined\) c\.passives = null/.test(html));
t('passives shown read-only on player cards only', /c\.type === 'player' && c\.passives/.test(html) && /cb-passives/.test(html));
// ── AC and max HP on the roster (v1.105), same pattern as passives
t('roster AC/HP arrays kept in lock-step', /let xpAC = \[\]/.test(html) && /let xpHP = \[\]/.test(html) && /while \(xpAC\.length < xpLevels\.length\) xpAC\.push\(null\)/.test(html));
// v1.111: persistParty() saved only levels and names, so AC, HP and passives
// were blank after a relaunch even though the values were still on the cards.
t('party persistence includes AC, HP and passives', /ac: xpAC, hp: xpHP, passives: xpPassives/.test(html));
t('roster restore tolerates pre-v1.111 saves', /xpAC = _take\(_pp\.ac,/.test(html) && /while \(xpAC\.length < xpLevels\.length\) xpAC\.push\(null\)/.test(html));
// Blanks are filled from the matching card, but only blanks — a deliberate
// roster value must never be overwritten.
t('blank roster stats adopted from the player card', /function _adoptPlayerStats/.test(html) && /if \(xpAC\[i\] == null && Number\.isFinite\(\+p\.ac\)\)/.test(html) && /_adoptPlayerStats\(\);/.test(html));
// Parsed alignment was always discarded: a two-way `includes` match against the
// alignment <select> matched the blank "— choose —" option, because every
// string contains the empty string (v1.106).
t('alignment match skips the blank option', /const opts = \[\.\.\.alignEl\.options\]\.filter\(o => o\.value\.trim\(\) !== ''\)/.test(html));
// Homebrew routinely ends an ability name with ! or ? for flavour; the parser
// only accepted a full stop, which silently dropped whole Bonus Actions and
// Reactions sections (v1.112).
t('entry names may end with . ! or ?', /const ACTION_RE\s+= \/\^\(\[A-Z\]\.\*\?\)/.test(html) && /\[\.!\?\]/.test(html));
// v1.113: colon, spaced dash, markdown bold and name-on-its-own-line are all
// unambiguous and supported. A dash must be SPACED so hyphenated names
// ('Hit-and-Run') and recharge ranges ('Recharge 5-6') are untouched.
t('entry names accept colon, spaced dash and own-line forms', /\(\?:\[\.!\?\]\|:\|\\s\[/.test(html) && /ACTION_OWNLINE_RE/.test(html) && /function _nextLineIsProse/.test(html));
t('markdown emphasis stripped before matching', /replace\(\/\\\*\\\*\(\.\+\?\)\\\*\\\*\/g/.test(html));
// ── Backup reminder (v1.110): quiet, conditional, dismissible
// Safari clears script-writable storage after ~7 days without a visit, so the
// threshold must be shorter on WebKit than elsewhere.
t('backup nudge threshold is shorter on WebKit', /const limit = _isWebKit\(\) \? 5 : 30;/.test(html));
// It must never appear for someone with nothing saved.
t('backup nudge only when there is something to lose', /function _hasMaterialWorthSaving/.test(html) && /if \(!_hasMaterialWorthSaving\(\)\) return null;/.test(html));
t('backup nudge is dismissible, not a dialog', /function snoozeBackupNudge/.test(html) && /class="hpill backup-nudge"/.test(html) && !/backupNudge[\s\S]{0,120}mtzConfirm|backupNudge[\s\S]{0,120}mtzAlert/.test(html));
t('alignment prefers an exact match', /opts\.find\(o => o\.value\.trim\(\)\.toLowerCase\(\) === want\)/.test(html));
t('roster stats mirror onto the matching player by name', /function setXpStat/.test(html) && /c\.type === 'player' && \(c\.name \|\| ''\)\.trim\(\)\.toLowerCase\(\) === nm/.test(html));
// Raising max HP must not heal a wounded player; lowering it must not leave
// current HP above the new maximum.
t('max HP change respects current HP', /const wasFull = p\.currentHP >= p\.maxHP;/.test(html) && /p\.currentHP = wasFull \? num : Math\.min\(p\.currentHP, num\);/.test(html));
t('blank roster stats fall back to the card', /ac:    xpAC\[i\] \?\? \(p \? p\.ac : 10\)/.test(html) && /maxHP: xpHP\[i\] \?\? \(p \? p\.maxHP : 10\)/.test(html));
// The chip must look like the AC chip beside it, not floating text (v1.99),
// and the eye icon marks the values as PASSIVE so "PER 15" is not read as a
// modifier.
t('passive chip styled as a chip with an eye marker', /\.cb-passives\{[^}]*background:var\(--bg4\);[\s\S]{0,80}border:1px solid var\(--border2\)/.test(html) && /id="ico-eye"/.test(html) && /cbp-eye/.test(html));
t('passive chip has label/value hierarchy', /\.cbp-lbl\{font-size:9\.5px/.test(html) && /\.cbp-val\{font-size:14px/.test(html));
// ── 38. Condition timing: start vs end of turn (v1.100)
// 5e distinguishes "until the end of your next turn" from "until the start of
// your next turn"; the tracker only ever did the former.
t('conditions tick in two phases', /function _tickConditions\(c, phase\)/.test(html) && /_tickConditions\(cbs\[active\], 'end'\)/.test(html) && /_tickConditions\(alive\[ni\], 'start'\)/.test(html));
// Absent `when` must mean 'end', so existing saves and exports are untouched.
t('end-of-turn remains the default timing', /cond\.when\) \? cond\.when : 'end'/.test(html) && /if \(when === 'start'\) o\.when = 'start';/.test(html) && /const o = \{ n, dur \};/.test(html));
t('duration picker offers the timing choice', /id="durWhenStart"/.test(html) && /id="durWhenEnd"/.test(html));
// Repeat-save reminder (v1.100): optional, stored only when both parts are
// given, and it must pulse ONLY on the active card — a badge that pulses
// permanently becomes wallpaper.
t('repeat save stored only when complete', /const sv = \(ab && Number\.isFinite\(dcN\) && dcN > 0\) \? \{ ab, dc: dcN \} : null;/.test(html) && /if \(sv\) o\.save = sv;/.test(html));
t('save badge flashes only on the active card, and finitely', /\.cb\.active \.cond-save\{[^}]*animation:savePulse \.78s ease-in-out 4 alternate/.test(html) && !/^\.cond-save\{[^}]*animation/m.test(html));
t('save picker offers all six abilities', /durSaveAb/.test(html) && /value="STR"/.test(html) && /value="CHA"/.test(html) && /durSaveDC/.test(html));
// Popups must MEASURE themselves, never assume a size: the duration picker's
// hardcoded 160px height stopped being true the moment it grew a timing choice,
// putting its buttons off the bottom of the screen (v1.100).
t('small popups are measured and clamped, not hardcoded', /function placePopupNear\(pop, nearEl, opts\)/.test(html) && !/window\.innerWidth-220/.test(html) && !/usableHeight\(\)-160/.test(html));
t('popup placement flips rather than overflowing', /if \(left \+ pr\.width > vw - M\) left = r\.left - pr\.width - 6;/.test(html) && /if \(top \+ pr\.height > vh - M\) top = r\.top - pr\.height - 4;/.test(html));
// The expiry flash must be presentational only: ghosts live in a session array,
// never in the combatant, so saves, exports and undo are unaffected (v1.100).
t('expiry flash is session-only', /let _condGhosts = \[\]/.test(html) && /function condGhostsFor/.test(html) && !/c\.conditions[\s\S]{0,60}_condGhosts/.test(html));
t('expired conditions linger briefly then clear', /cond-ghost/.test(html) && /setTimeout\(\(\) => \{ _condGhosts = \[\]; render\(\); \}, 2600\)/.test(html));
// A literal \uXXXX escape is correct inside a JS string (it becomes the
// character) but renders as raw text in static HTML. v1.95 shipped "\u2630"
// on a button and "Filter by name\u2026" in a placeholder. Attribute values are
// the reliable place to catch it.
t('no literal unicode escapes in HTML attribute values', !/(title|placeholder|aria-label|alt)="[^"]*\\u[0-9a-fA-F]{4}/.test(html));
// Touch sizing must key off POINTER TYPE, not viewport width: an iPad in
// Safari's desktop mode reports ~992px, so a width-based rule never fires on
// the device that most needs larger targets (v1.96).
t('jump list sizes targets by pointer type', /@media \(pointer: coarse\)\{[\s\S]{0,220}\.jump-row\{min-height:44px/.test(html));
t('jump rows are separated to reduce mis-taps', /\.jump-rows\{[^}]*gap:2px/.test(html));
// One shared scroll path for the banner jump and the list, so both expand
// collapsed groups and reveal hidden defeated combatants identically.
t('single shared scroll-to-combatant helper', /function scrollToCombatant\(id\)/.test(html) && /function jumpToActive\(\) \{[\s\S]{0,220}scrollToCombatant\(cbs\[active\]\.id\)/.test(html));
// scrollIntoView scrolls EVERY scrollable ancestor including the document, which
// made the whole page jump on each turn advance. Scrolling must be confined to
// the list, and must not move at all when the card is already visible (v1.100).
t('turn advance scrolls the list only', /function _scrollListTo\(el, opts\)/.test(html) && /la\.scrollTo\(\{ top, behavior:/.test(html) && !/\.cb\.active'\);\s*if\(el\) el\.scrollIntoView/.test(html));
t('no scroll when the active card is already visible', /if \(fullyVisible && !o\.force\) return;/.test(html));
// Never rely on the browser to clamp a scroll target: Chromium does, Safari did
// not, and an out-of-range target scrolled past every card leaving the list
// blank near the end of the initiative order (v1.100).
t('scroll targets clamped to the scrollable range', /const maxScroll = Math\.max\(0, la\.scrollHeight - la\.clientHeight\);/.test(html) && /Math\.min\(Math\.max\(0, target\), maxScroll\)/.test(html));
// Turn scrolling must be INSTANT. Three code paths write this list's scroll
// position, and the global smooth-scroll rule turned each into an animation;
// those animations raced, and a long jump (end of the order, or wrapping back
// to the top) could be left stranded in blank space (v1.101).
t('turn scrolling is instant, not animated', /la\.scrollTo\(\{ top, behavior: 'auto' \}\)/.test(html) && !/behavior: reduce \? 'auto' : 'smooth'/.test(html));
// Safari can leave a scrolled container unpainted — cards present in the DOM
// at a valid position, but blank on screen until something invalidates paint.
// Resizing, nudging the scroll, or opening Web Inspector all fixed it, which is
// why the fault never appeared with the console open (v1.101).
t('list repaint nudged after scrolling', /function _nudgeRepaint/.test(html) && /_nudgeRepaint\(la\);/.test(html) && /el\.style\.opacity = .0\.999.;/.test(html));
// A scroll position can go out of range with no scroll at all — the content
// simply shrinks (ghosts fade, a group collapses, defeated are hidden). Chromium
// re-clamps eagerly; Safari left the list stranded past the end showing blank
// space. Observe the content and clamp, whatever the cause (v1.100).
t('list scroll guard clamps on content shrink', /function initListScrollGuard/.test(html) && /new ResizeObserver/.test(html) && /new MutationObserver/.test(html) && /initListScrollGuard\(\);/.test(html));
t('restored scroll position clamped too', /const _max = Math\.max\(0, _la0\.scrollHeight - _la0\.clientHeight\);/.test(html));
// The header collapses when the user scrolls down — right for a deliberate
// swipe, wrong for the tracker scrolling the list itself. On a tablet that made
// advancing a turn collapse the header and shift the whole layout (v1.100).
t('tracker-initiated scrolls do not collapse the header', /_autoScrollUntil = Date\.now\(\)/.test(html) && /if \(Date\.now\(\) < _autoScrollUntil\) \{ lastY = y; return; \}/.test(html));
// Safety net: after a turn advance, if no card is visible in the list, recover
// by scrolling the active one into view (v1.100).
t('recovers if the list ends up showing no cards', /const anyVisible = cards\.some/.test(html) && /_scrollListTo\(target, \{ centre: true, force: true \}\)/.test(html));
// focus() scrolls the element into view by default, which yanked the list.
t('focus restoration does not scroll', /el\.focus\(\{ preventScroll: true \}\)/.test(html));
// A plain scrollTop assignment ANIMATES under the global smooth-scroll rule,
// and needs a layout flush or maxScroll reads as 0 and clamps to the top.
t('scroll restore flushes layout and snaps', /void _la0\.scrollHeight;/.test(html) && /_la0\.scrollTo\(\{ top: _want, behavior: 'auto' \}\)/.test(html));
t('jump list reveals hidden or collapsed combatants', /collapsedGroups\.delete\(key\);[\s\S]{0,160}hideDead && c\.dead/.test(html));
t('more menu clamped into the viewport when opened', /function _clampMoreMenu/.test(html) && /_clampMoreMenu\(\);/.test(html) && /anchorPopupToButton\(menu, document\.getElementById\('moreMenuBtn'\)/.test(html));
// ── 33. About dialog has an obvious exit (v1.90)
t('About dialog has a corner close button', /class="welcome-close" data-action="dismissWelcome"/.test(html) && /\.welcome-close\{position:absolute/.test(html));
// "Start Empty" is meaningful on first run but reads as destructive when the
// same dialog is opened as About during a live encounter.
t('About relabels its dismiss button contextually', /function _setWelcomeMode/.test(html) && /\(mode === 'about'\) \? 'Close' : 'Start Empty'/.test(html) && /_setWelcomeMode\('about'\)/.test(html) && /_setWelcomeMode\('welcome'\)/.test(html));
// UI wiring must not hang off the database-load path (only one of two routes).
t('popup/resize init wired at DOM ready', (() => {
  // Position-based, not a character window: these must sit in the DOM-ready
  // wiring block (before the dispatchers are wired), NOT in the database-load
  // path — that path runs on only one of two routes, which is how the dev
  // diagnostic button shipped dead in v1.85.
  const init = html.indexOf('applySbMode(); initSbResize(); initPopupDragging();');
  const wire = html.indexOf("wireDispatcher(document.getElementById('cbSBPanel')");
  return init > -1 && wire > -1 && init < wire;
})());
if (buildKind === 'prod') t('dev diagnostic inert in prod build', /const STORAGE_NS = '';/.test(html));
t('per-card tie arrows still present (v1.79 must not replace them)', /data-action="moveCard"/.test(html) && /function moveCard\(id, dir\)/.test(html));
t('sample loader clears stale UI state, keeps the session log (v1.120)', /selectedIds\.clear\(\); collapsedGroups\.clear\(\);\s+\/\/ stale UI state/.test(html) && /_logEncounterStart\('⚔ Sample encounter loaded'\)/.test(html));
t('env dropdown wired once per load path', (html.match(/populateEnvDropdown\(\);/g)||[]).length === 2 && !/populateEnvDropdown\(\);\n\s*populateEnvDropdown\(\);/.test(html));
// ── 25. Spell-field defaults (v1.70 guard)
t('ensureCbDefaults completes spell fields before DB detection', /if \(!c\.spellSlots\) c\.spellSlots = \{\};[\s\S]{0,400}if \(c\.statSlug && dbReady/.test(html));
// ── 23. Sparse-combatant safety (v1.67 guards)
t('legendary guard is falsy-safe', /if \(!c\.legendaryMax\) return '';/.test(html) && !/c\.legendaryMax < 1/.test(html));
t('sample encounter completes fields via ensureCbDefaults', /loadSampleEncounter[\s\S]{0,1600}cbs\.forEach\(c => ensureCbDefaults\(c\)\)/.test(html));

// ── 13. Refresh preflight before destructive wipe (v1.52 guard)
const refreshFn = html.slice(html.indexOf('async function forceRefreshDBConfirmed'), html.indexOf('async function forceRefreshDBConfirmed') + 1200);
t('refresh checks reachability before idbClear', refreshFn.indexOf('open5eReachable') > -1 && refreshFn.indexOf('open5eReachable') < refreshFn.indexOf('idbClear'));

// ── v1.115: no inline event handlers; field dispatch closed in both directions
t('no inline on* event-handler attributes', !/\son[a-z]+=\\?["']/.test(html),
  (html.match(/\son[a-z]+=\\?["']/g) || []).slice(0, 5).join(' '));
const faBlock = html.slice(html.indexOf('const FIELD_ACTIONS = {'), html.indexOf('\n};', html.indexOf('const FIELD_ACTIONS = {')));
const faDefined = new Set((faBlock.match(/^\s{2}([a-zA-Z][A-Za-z0-9_]*):/gm) || []).map(x => x.trim().slice(0, -1)));
const faUndefined = [...new Set(fieldUses)].filter(a => !faDefined.has(a));
const faUnused = [...faDefined].filter(a => !fieldUses.includes(a));
t('every data-on-* names a FIELD_ACTIONS entry', faDefined.size > 0 && faUndefined.length === 0, faUndefined.join(', '));
t('every FIELD_ACTIONS entry is used', faUnused.length === 0, faUnused.join(', '));
t('field dispatcher wired for input, change and keydown',
  /\[\['input', 'onInput'\], \['change', 'onChange'\], \['keydown', 'onKey'\]\]\.forEach/.test(html));
// role="button" elements are already activated by the global keydown handler;
// a second per-element Enter handler made them fire twice (note editor, v1.114).
t('role=button elements carry no extra key handler',
  !/role="button"[^>]*data-on-key=|data-on-key="[^"]*"[^>]*role="button"/.test(html));
t('global role=button keyboard activator present',
  /t\.getAttribute\('role'\) !== 'button'\) return;[\s\S]{0,200}t\.click\(\);/.test(html));

// ── v1.115: skip-unchanged card rendering stays guarded
t('ensureCardEl skips identical HTML', /if \(el\._lastHTML !== html\) \{[\s\S]{0,400}?el\.innerHTML = html; el\._lastHTML = html;/.test(html));
t('typed-but-unapplied damage survives a card rebuild', /const typed = dIn \? dIn\.value : '';[\s\S]{0,160}if \(typed\) \{ const n = el\.querySelector\('\.dmg-in'\); if \(n\) n\.value = typed; \}/.test(html));
t('quickDmg clears the box before applying (no 6+3=63)', (() => {
  const f = html.slice(html.indexOf('function quickDmg('), html.indexOf('function quickDmg(') + 1200);
  const clr = f.indexOf("inp.value = '';"), app = f.indexOf('applyDmg(');
  return clr > -1 && app > -1 && clr < app;
})());
t('card MutationObserver watches listArea text + children',
  /_cardMO\.observe\(la, \{ childList: true, subtree: true, characterData: true \}\)/.test(html));
t('render drains outside-edit records before diffing', (() => {
  const r = html.indexOf('if (_cardMO) _markCardsFromRecords(_cardMO.takeRecords());');
  const ex = html.indexOf('const existing = {};', r);
  return r > -1 && ex > r && ex - r < 400;
})());
t('reconcileList discards its own mutation records', /function reconcileList[\s\S]{0,700}if \(_cardMO\) _cardMO\.takeRecords\(\);/.test(html));

// ── v1.115: dead code stays dead
const deadFns = ['addMonsterToCombat', 'addMonsterToGroup', 'exportEncounter', 'idbDel', 'minifySpell', 'openPartyConfigs'];
const revived = deadFns.filter(f => new RegExp('function ' + f + '\\(').test(html));
t('removed dead functions not reintroduced', revived.length === 0, revived.join(', '));

// ── v1.115: drag-reorder keeps the turn with the active combatant
t('cbDrop captures active id before splicing', (() => {
  const f = html.slice(html.indexOf('function cbDrop('), html.indexOf('function cbDrop(') + 2000);
  const cap = f.indexOf('const activeId = (active >= 0 && cbs[active]) ? cbs[active].id : -1;');
  return cap > -1 && cap < f.indexOf('cbs.splice(fromIdx, 1)');
})());
t('drag handlers delegated on listArea', /la\.addEventListener\('dragover',\s*cbDragOver\)/.test(html) &&
  /h\.addEventListener\('dragend', cbDragEnd, \{ once: true \}\)/.test(html));

// ── v1.115: optional damage types
t('one damage core for card and bulk paths', (() => {
  const body = n => html.slice(html.indexOf('function ' + n + '('), html.indexOf('function ' + n + '(') + 900);
  return /_dealDamage\(c, typedDamage\(c, amt, pick \|\| null\)\)/.test(body('applyDmg')) &&
         /_dealDamage\(/.test(body('bulkDmg')) && /_dealDamage\(/.test(body('bulkHalfDmg')) &&
         /_healCb\(/.test(body('bulkDmg')) && /_healCb\(/.test(body('applyDmg'));
})());
t('½ DMG is undoable', /function bulkHalfDmg\(\) \{[\s\S]{0,400}pushHistory\(\);/.test(html));
t('untyped damage is unchanged (typedDamage passthrough)', /const out = \{ amt, word: '', note: '', skipped: \[\] \};\s+if \(!pick\) return out;/.test(html));
t('qualified defences never auto-applied in bulk', /const plain = list => list\.some\(cl => !cl\.qual && cl\.types\.includes\(type\)\);/.test(html));
t('type button only where a type can matter', /function cardDmgTypeBtnHTML\(c\) \{\s+if \(!dmgModsFor\(c\)\) return '';/.test(html));
t('damage-type picks reset on turn advance', /_dmgPick = \{\}; resetBulkDmgType\(\); closeDmgTypePop\(\);/.test(html));
t('damage-type picks are never saved', !/function save\(\)[\s\S]{0,1500}_dmgPick/.test(html) && /let _dmgPick = \{\};/.test(html));
t('picker closes on Escape and blocks shortcuts', /e\.key==='Escape' && document\.getElementById\('dmgTypePop'\)\.classList\.contains\('on'\)\) \{ closeDmgTypePop\(\); return; \}/.test(html) &&
  /document\.getElementById\('dmgTypePop'\)\.classList\.contains\('on'\) \|\|\n\s+(?:document\.getElementById\('tdPop'\)\.classList\.contains\('on'\) \|\|\n\s+)?document\.getElementById\('logPanel'\)/.test(html));
t('bulk damage type select offers all 13 types + untyped', (() => {
  const m = html.match(/<select class="bulk-input bulk-type" id="bulkDmgType"[^>]*>([\s\S]*?)<\/select>/);
  return !!m && (m[1].match(/<option /g) || []).length === 14 && /<option value="">Untyped<\/option>/.test(m[1]);
})());

// ── v1.116: mini-shop link — Monster DB only, discreet, and untracked
t('shop link rendered from the Monster DB stat block only', (() => {
  const uses = (html.match(/\$\{shopLinkHTML\(m\)\}/g) || []).length;
  const sb = html.slice(html.indexOf('function showStatBlock('), html.indexOf('function linkSpells('));
  const inline = html.slice(html.indexOf('function buildInlineSB('), html.indexOf('function buildInlineSB(') + 6000);
  return uses === 1 && sb.includes('${shopLinkHTML(m)}') && !inline.includes('shopLink') &&
         !/function buildCardHTML[\s\S]{0,3000}shopLink/.test(html);
})());
t('shop link hidden in Wild Shape picking, with a photo, or when switched off',
  /if \(!m \|\| !shopLinksOn\(\) \|\| _transformTargetId \|\| hasMiniPhoto\(m\.slug\)\) return '';/.test(html));
t('shop link is a plain untracked link', (() => {
  const f = html.slice(html.indexOf('function shopLinkHTML('), html.indexOf('function toggleShopLinks('));
  return /const SHOP_SEARCH_URL = 'https:\/\/mitznsimz\.co\.uk\/search';/.test(html) &&
    /SHOP_SEARCH_URL \+ '\?q=' \+ encodeURIComponent\(q\) \+ '&type=product'/.test(f) &&
    /target="_blank" rel="noopener noreferrer"/.test(f) && !/utm_|fetch\(|sendBeacon|XMLHttpRequest/.test(f);
})());
t('no tracking parameters anywhere', !/utm_(source|medium|campaign)/.test(html));
t('shop links switch in More menu, remembered', /data-action="mToggleShopLinks" id="shopLinksBtn"/.test(html) &&
  /mToggleShopLinks:\(\) => \{ toggleShopLinks\(\); \}/.test(html) && /localStorage\.setItem\('enc_shopLinks'/.test(html) &&
  /loadFont\(\);\nsyncShopLinksBtn\(\);/.test(html));
t('custom monsters: mini search term round-trips', /id="cmMiniSearch"/.test(html) &&
  /mini_search: \(document\.getElementById\('cmMiniSearch'\)/.test(html) &&
  /if \(ms\) ms\.value = m\.mini_search \|\| '';/.test(html) && /'cmLegendaryDesc','cmMiniSearch'\]/.test(html));
t('DB stat block refreshes after a photo is added or removed',
  (html.match(/refreshOpenStatBlock\(slug\);/g) || []).length >= 2);
t('guide explains the shop link in the privacy section', /<b>The mini-shop link[\s\S]{0,600}no tracking code/.test(html));
// ── v1.146: one stat block everywhere — the Monster DB and the Groups preview draw buildInlineSB
t('Monster DB and Groups preview draw the shared stat block', (() => {
  const sb = html.slice(html.indexOf('function showStatBlock('), html.indexOf('function linkSpells('));
  const gp = html.slice(html.indexOf('function showStatBlockForGroup('), html.indexOf('function closeGroupSBPreview('));
  return sb.includes("buildInlineSB(m, { lair: false })") && gp.includes("buildInlineSB(m, { lair: false, mini: false })") &&
    !/prop\('Armour Class'|prop\('Damage Immunities'/.test(sb + gp) && /function _sbSlots\(html, m, opts\)/.test(html);
})());
t('guide: the same stat block everywhere', /<b>The same stat block everywhere <span style="color:var\(--gold\)">\(v1\.146\)<\/span>:<\/b>/.test(html));
// ── v1.147: stat block and spell export
t('export: every format has its writer', ['function monsterToText(', 'function monsterToMarkdown(', 'function monsterToJSON(', 'function monsterPrintHTML(',
  'function spellToText(', 'function spellToMarkdown(', 'function spellToJSON(', 'function spellPrintHTML(', 'function openEncounterSheet('].every(f => html.includes(f)));
t('export: Export buttons on the Monster DB, a card, the spell pop-up and the Spell Library', [/data-action="exportSB" data-slug="\$\{escapeHtml\(m\.slug\)\}"/,
  /id="sbExportBtn"/, /data-action="exportSppop"/, /data-action="exportSpellSB"/, /data-action="mPrintEncounter"/].every(r => r.test(html)));
t('export: the dialog and the sheet are wired', /wireDispatcher\(document\.getElementById\('exportModal'\), EXPORT_ACTIONS\)/.test(html) &&
  /wireDispatcher\(document\.getElementById\('printSheet'\),  PRINT_ACTIONS\)/.test(html) && /exportSB: +\(el\) => openExport\('monster', el\.dataset\.slug\)/.test(html));
t('export: printing shows only the sheet', /body\.ps-printing > \*:not\(#printSheet\)\{display:none!important\}/.test(html) && /<div id="printSheet" role="dialog"/.test(html));
t('export: hidden parts of the dialog stay hidden', /#exportModal \[hidden\],#printSheet \[hidden\]\{display:none!important\}/.test(html));
t('export: a photo is checked before it is printed, exported or imported', /\(_okPic\(photo\) \? '<img class="ps-photo"/.test(html) &&
  /if \(_okPic\(photo\)\) out\.photos = \{ \[c\.slug\]: photo \}/.test(html) && /if \(!addedSlugs\.has\(slug\) \|\| !_okPic\(photos\[slug\]\)\) continue;/.test(html));
t('export: a database monster exports under a custom slug', /o\.slug = 'custom_' \+ String\(m\.slug \|\| m\.name \|\| 'monster'\)/.test(html));
t('parser reads Homebrewery Markdown and skips the Source line', /\^\[ \\t\]\*\\\|\(\.\+\)\\\|\[ \\t\]\*\$\/gm/.test(html) && /\(\?:\^\|\\n\)\[ \\t\]\*Source\\s\*:\[\^\\n\]\*\\s\*\$\/i/.test(html));
t('spell reader: whole durations and "At Higher Levels."', /\\s\+\[A-Z\]\[a-z\]\*\\s\|\$\)\/\);/.test(html) && /At Higher Levels\[\.:\\s\]\+/.test(html));
t('guide: export and print', /<h3>Export and Print Stat Blocks <span style="color:var\(--gold\)">\(v1\.147\)<\/span><\/h3>/.test(html) &&
  /Can I print a stat block or share one with a friend\?/.test(html));

// ── v1.148: 5etools import and export, Obsidian export
t('5etools and Obsidian: every reader and writer is there', ['function fromFiveEtoolsFile(', 'function fromFiveEtoolsMonster(', 'function fromFiveEtoolsSpell(',
  'function toFiveEtoolsMonster(', 'function toFiveEtoolsSpell(', 'function monsterTo5etools(', 'function spellTo5etools(', 'function monsterToObsidian(',
  'function _import5etools(', 'function looksLike5etools('].every(f => html.includes(f)));
t('5etools: both Import buttons take a 5etools file', (html.match(/if \(looksLike5etools\(data\)\) \{ _import5etools\(data\); return; \}/g) || []).length === 2);
t('5etools: Parse Block and Parse Spell read pasted 5etools JSON through the text readers',
  /else if \(looksLike5etools\(obj\)\) \{[\s\S]{0,200}result = parseStatBlock\(monsterToText\(got\.monsters\[0\]\)\); result\._format = '5etools JSON';/.test(html) &&
  /if \(looksLike5etools\(o\)\) \{ const got = fromFiveEtoolsFile\(o\); if \(got\.spells\.length\) raw = spellToText\(got\.spells\[0\]\)\.slice\(0, 15000\); \}/.test(html));
t('export: 5etools and Obsidian formats; Obsidian is for monsters only', /data-fmt="fivee"/.test(html) && /data-fmt="obsidian"/.test(html) &&
  /if \(fmt === 'obsidian' && _xState\.kind !== 'monster'\) return;/.test(html) && /if \(obs\) obs\.hidden = kind !== 'monster';/.test(html));
t('5etools: lookups never read inherited properties, and merges skip __proto__',
  /const _5eGet = \(o, k\) => \(typeof k === 'string' && Object\.prototype\.hasOwnProperty\.call\(o, k\) \? o\[k\] : undefined\);/.test(html) &&
  /if \(k !== '__proto__' && k !== '_copy' && k !== '_mod'\) src\[k\] = o\[k\];/.test(html) && !/Object\.assign\(\{\}, base, m\)/.test(html));
t('5etools: entries stop at a set depth and size', /if \(e == null \|\| d > 24 \|\| out\.length > 400\) return;/.test(html) && /mons\.slice\(0, 2000\)/.test(html));
t('Obsidian: every text value is double-quoted with its breaks and quotes escaped',
  html.includes(`const _yq = s => '"' + String(s == null ? '' : s).replace(/\\\\/g, '\\\\\\\\').replace(/"/g, '\\\\"').replace(/\\r?\\n/g, '\\\\n')`));
t('editor: a new, edited or cloned monster starts with clear save and skill rows',
  /document\.querySelectorAll\('#cmSavesBody \.cm-prof-sel, #cmSkillsBody \.cm-prof-sel'\)\.forEach\(el => \{ el\.value = 'none'; \}\);/.test(html));
t('parser: spell list lines stay inside the Spellcasting entry', /const SPELL_LIST_LINE_RE = \/\^\(\?:Cantrips\?/.test(html) &&
  html.includes("const inSpells = cur && /spell/i.test(cur.name + ' ' + cur.desc);") && html.includes('if (inSpells && SPELL_LIST_LINE_RE.test(line)) { cur.desc +='));   // v1.150: on their own lines
t('guide: 5etools and Obsidian', /<h3>5etools and Obsidian <span style="color:var\(--gold\)">\(v1\.148\)<\/span><\/h3>/.test(html) &&
  /Can I use monsters from 5etools, or send mine to Obsidian\?/.test(html));

// ── v1.149: stat block text keeps its own lines
t('lines: one formatter for multi-line text, used by every stat block, the pop-ups and the printable page',
  /function fmtLines\(text, fmtLine\) \{/.test(html) && /if \(t\.indexOf\('\\n'\) === -1\) return fmtLine\(t\);/.test(html) &&
  html.includes("<div class=\"isb-action-desc\">${fmtLines(a.desc||'', l => fmtSpellText(l, _spellEdFromMonster(m)))}</div>") &&
  html.includes('${fmtLines(m.legendary_desc, escText)}') && (html.match(/fmtLines\((?:i|t)\.desc, escapeHtml\)/g) || []).length === 2 &&
  /const _xP = t => fmtLines\(t, fmtMarkText\);/.test(html));
t('lines: bullets and gaps are styled', /\.sb-pgap\{display:block;height:6px\}/.test(html) && /\.sb-li\{display:block;padding-left:1em;text-indent:-1em\}/.test(html));
t('guide: lists on their own lines', /Lists on their own lines <span style="color:var\(--gold\)">\(v1\.149\)<\/span>/.test(html));

// ── v1.150: easier to read, and D&D Beyond spellcasters paste cleanly
t('parser: a name\'s trailing parenthetical ("(1st-Level Spell; Requires a Spell Slot)") does not count towards its length',
  /const NAME_PAREN_RE = \/\^\(\?:\\d\|Cantrip\|Recharge\|Costs\?\\b\)/.test(html) && /const looksLikeName = am && nameWords <= 6 && nameCore\.length <= 45;/.test(html));
t('parser: spell list lines keep their line, without footnote asterisks; the footnote stays as a line',
  html.includes("if (inSpells && SPELL_LIST_LINE_RE.test(line)) { cur.desc += '\\n' + line.replace(") &&
  html.includes("if (inSpells && /^\\*[^\\s*]/.test(line) && !/\\*\\s*$/.test(line) && line.length <= 160) { cur.desc += '\\n' + line.slice(1); continue; }") &&
  /replace\(\/\[\^\\S\\n\]\+\/g,' '\)\.replace\(\/ \?\\n \?\/g,'\\n'\)/.test(html));
t('Monster DB stat block: the roomier spacing is back; the card keeps the compact one', /\.sb-shared \.isb-prop\{font-size:16px;line-height:1\.6;margin-bottom:8px\}/.test(html) &&
  /\.sb-shared \.isb-action-desc\{line-height:1\.7\}/.test(html) && /\.isb-prop\{font-size:15px;line-height:1\.5;margin-bottom:3px\}/.test(html));
t('stat block speeds read "30 ft., climb 30 ft."', !html.includes('`${k} ${v}ft`') && html.includes("(k === 'walk' ? '' : k + ' ') + (/^\\d+$/.test(String(v).trim()) ? String(v).trim() + ' ft.' : String(v))"));
t('+1 joins on the original\'s initiative, straight after it', /initiative: Number\.isFinite\(\+source\.initiative\) \? \+source\.initiative : 0,\n    order: \(source\.order \|\| 0\) \+ 0\.5,/.test(html));
t('guide: easier to read (v1.150)', /Easier to read <span style="color:var\(--gold\)">\(v1\.150\)<\/span>/.test(html) && /Since v1\.150 it joins on the same initiative/.test(html));

// ── v1.151: NEW pill for mid-fight arrivals; whole Monster DB results open the stat block
t('NEW: every way of adding marks arrivals made mid-fight', /function _markNewSince\(before\) \{\n  if \(active < 0\) return;/.test(html) &&
  (html.match(/const _newBefore = _cbIds\(\);/g) || []).length === 9 && (html.match(/_markNewSince\(_newBefore\);/g) || []).length === 9);
t('NEW: it clears when its turn ends, for the defeated or absent, on click, and on Restart', html.includes('if (cbs[active]) delete cbs[active].isNew;') &&
  html.includes('cbs.forEach(x => { if (x.isNew && (x.dead || x.absent)) delete x.isNew; });') && /clearNew: +\(el\) +=> clearNew\(\+el\.dataset\.id\)/.test(html) &&
  html.includes('cbs.forEach(c => { delete c.isNew; });   // v1.151'));
t('NEW: the pill is fixed text; the motion respects reduced motion', html.includes('${c.isNew ? `<button type="button" class="new-pill" data-action="clearNew" data-id="${c.id}"') &&
  /@media \(prefers-reduced-motion: reduce\)\{\.new-pill\{animation:none\}\}/.test(html));
t('Monster DB: a whole result opens its stat block, except its count box', (html.match(/class="msearch-item" data-action="openSBRow"/g) || []).length === 2 &&
  html.includes("e.target.closest('input, select, textarea, label, a')) return;"));
t('guide: new arrivals and whole-row results', /New arrivals <span style="color:var\(--gold\)">\(v1\.151\)<\/span>/.test(html) && /Click anywhere on a result <span style="color:var\(--gold\)">\(v1\.151\)<\/span>/.test(html));

// ── v1.152: shortcuts answer plain presses only
t('keys: not while typing or in a dropdown; Ctrl/Cmd+Z works with Caps Lock',
  html.includes("if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT'||e.target.isContentEditable) return;") &&
  html.includes("if((e.ctrlKey||e.metaKey) && !e.shiftKey && !e.altKey && (e.key==='z'||e.key==='Z')) { e.preventDefault(); undo(); return; }"));
t('keys: every letter shortcut and Space need a plain, single press', html.includes('const _plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat;') &&
  (html.match(/if\(_plain && /g) || []).length === 7 && html.includes("if(e.key==='/' && !e.repeat && !e.metaKey && !(e.ctrlKey && !e.altKey)) {"));
t('keys: Help and the guide list H for the defeated, and Ctrl/Cmd+Z', html.includes('<span class="help-kbd">H</span><span class="help-kbd-desc">Hide / show defeated creatures</span>') &&
  html.includes('<tr><td><b>H</b></td><td>Hide / show defeated creatures') && /Plain presses only <span style="color:var\(--gold\)">\(v1\.152\)<\/span>/.test(html));

// ── v1.117: concentration — one attack, one save; nothing lost
t('concentration DC: min 10, capped at 30 only under 2024 rules',
  /const dc = Math\.max\(10, Math\.floor\(total \/ 2\)\);\s+return xpRuleset === '2024' \? Math\.min\(30, dc\) : dc;/.test(html));
t('damage on an open check folds in; other creatures queue', /if \(fold\(_concOpen\)\) _concOpen\.parts\.push\(dmgAmt\);/.test(html) &&
  /else if \(_concOpen\) _concQueue\.push\(/.test(html));
t('Saved / Failed / Dismiss all move to the next queued check', ['concCheckDismiss', 'concCheckSave', 'concCheckFail'].every(f => {
  const b = html.slice(html.indexOf('function ' + f + '('), html.indexOf('function ' + f + '(') + 400);
  return /_nextConcCheck\(\);/.test(b);
}));
t('turn advance seals open concentration checks', /sealConcChecks\(\);\s+\/\/ later damage is a new source/.test(html));
t('the damage core passes damage taken, not a precomputed DC', /if \(c\.concentrating && c\.currentHP > 0\) showConcCheck\(c, amt\);/.test(html) && !/showConcCheck\(c, dc,/.test(html));
t('table ruleset remembered and synced after the markup loads', /localStorage\.setItem\('enc_xpRuleset', ruleset\)/.test(html) &&
  /document\.addEventListener\('DOMContentLoaded', _syncXPRulesetBtns\);/.test(html) && /\nloadXPRuleset\(\);\n/.test(html));

// ── v1.117: mobile review guards
t('exactly one page footer, none inside a dialog', (html.match(/class="app-footer"/g) || []).length === 1 &&
  !/id="cmModal"[\s\S]*?class="app-footer"[\s\S]*?id="welcomeModal"/.test(html));
t('concentration popup measures itself to fit', /function _placeConcCheck\(pop\)/.test(html) && /_placeConcCheck\(pop\);/.test(html) &&
  !/pop\.style\.top  = '120px';/.test(html));
t('list gap follows the bulk bar height', /_syncListForBulkBar\(\);\n\}/.test(html) && /new ResizeObserver\(\(\) => _syncListForBulkBar\(\)\)/.test(html));
t('stat blocks stack over the results on phones', /@media \(max-width: 650px\) \{[\s\S]{0,600}\.sbpanel\.sb-split \.sb-left, \.spell-panel\.sb-split \.sb-left\{display:none\}/.test(html));
t('form and XP grids can shrink on phones', /\.cm-grid\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/.test(html) &&
  /\.xp-grid\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/.test(html));
t('touch-sized More menu rows and concentration buttons', /@media \(pointer: coarse\)\{ \.more-menu-item\{min-height:40px\} \.conc-btn\{min-height:40px\} \}/.test(html));

// ── v1.118: the guide only sends people to More-menu items that exist.
// (It said "More ▾ → Save Encounter" long after that item became Quick Save.)
{
  const ms = html.indexOf('id="moreMenu"');
  const norm = t => t.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/[^A-Za-z0-9 &()]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const items = [...html.slice(ms, ms + 9000).matchAll(/class="more-menu-item[^"]*"[^>]*>([^<]*(?:<[^>]+>[^<]*)*?)<\/button>/g)].map(m => norm(m[1]));
  const guide = html.slice(html.indexOf('id="guideBody"'));
  const refs = [...new Set([...guide.matchAll(/More\s*(?:▾|▸)?\s*(?:→|▸|&gt;)\s*(?:<b>)?([^<.;,—(]{2,40})/g)].map(m => m[1].trim()))];
  const bad = refs.filter(r => { const n = norm(r); return !items.some(i => i.startsWith(n) || n.startsWith(i.split(' ').slice(0, 2).join(' '))); });
  t('guide names only More-menu items that exist', items.length > 10 && refs.length > 5 && bad.length === 0, bad.join(' | '));
}
t('guide does not say Quick Save fills the Encounters library',
  !/More → Quick Save\. (?:Saves everything|Next session: Encounters)/.test(html) && !/More → Quick Save at any point/.test(html));

// ── v1.120: Roll Initiative dialog, session-long log, quick notes
// (run-initiative.js and run-log.js prove the behaviour; these catch the
// obvious regressions at a glance.)
t('Add form uses a typed initiative exactly (no ±1 spread)', /const iv = init;/.test(html) && !/init\+Math\.floor\(Math\.random\(\)\*3\)-1/.test(html));
t('player characters never share a roll', /if \(m === 'individual' \|\| c\.type === 'player'\)/.test(html));
t('Roll Initiative opens the dialog: three choices, roll everyone by default',
  /function rollAll\(\) \{[\s\S]{0,160}openInitDialog\(\);/.test(html) && /const INIT_CHOICES = \['all', 'monsters', 'manual'\];/.test(html) &&
  /localStorage\.getItem\('enc_init_choice'\) \|\| 'all'/.test(html));
t('every initiative path is one undo step', (html.match(/pushHistory\(\);\n\s+_doRollAll\(\);/g) || []).length === 1 && /function _initCommit\(blankMode\) \{\n  pushHistory\(\);/.test(html));
t('no encounter path wipes the log', (html.match(/combatLog\s*=\s*\[\]/g) || []).length === 2 && (html.match(/_logEncounterStart\(/g) || []).length === 5);
t('quick notes never block the shortcuts (not an overlay)', (() => { const m = html.match(/const _overlayOpen = \(([\s\S]*?)\);/); return !!m && !/qnotes/.test(m[1]); })());
t('L leaves Ctrl/Cmd+L to the browser', /if\(_plain && \(e\.key==='l'\|\|e\.key==='L'\)/.test(html) && html.includes('const _plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat;'));   // v1.152: via _plain
t('quick notes shown as text', /'<span class="qn-t">' \+ escText\(/.test(html));
t('DM notes are saved straight away', /function addDmNote\(text\) \{[\s\S]{0,300}\{ dm: true \}\);\n  save\(\);/.test(html));
t('guide no longer claims Roll Init leaves players alone', !/players keep their own rolls/.test(html));

// ── v1.121: table display (dev preview). run-display.js proves the behaviour
// in two real windows; these catch the structural regressions at a glance.
t('table display entry gated on the dev namespace until promoted',
  /const TD_ENABLED    = !!STORAGE_NS;/.test(html) && /html:not\(\.td-on\) \.td-only\{display:none!important\}/.test(html) &&
  /class="more-menu-item td-only" data-action="mTableDisplay"/.test(html) && /if \(TD_ENABLED\) document\.documentElement\.classList\.add\('td-on'\);/.test(html));
t('display window stops the tracker before any state exists',
  (() => { const g = html.indexOf('if (TD_IS_DISPLAY) {'), st = html.indexOf('let cbs = [], round = 1'); return g > 0 && st > g && /throw tdStop;\n\}/.test(html) && /if \(e\.error === tdStop\) e\.preventDefault\(\);/.test(html); })());
t('the tracker is hidden in the display window before it paints',
  /<script>[^<]*if\(location\.hash==='#table-display'\|\|\(location\.hash==='#table-display-preview'&&window\.parent!==window\)\)document\.documentElement\.classList\.add\('td-display-mode'\);<\/script>/.test(html) &&
  /html\.td-display-mode body > :not\(#tdRoot\)\{display:none!important\}/.test(html));
t('display state is declared up front (render reads it during boot)',
  html.indexOf('let _tdLive = false') > 0 && html.indexOf('let _tdLive = false') < html.indexOf('function render()'));
t('cards gain the 📺 chip only while a display is open',
  /\$\{cardTdChipHTML\(c\)\}/.test(html) && /function cardTdChipHTML\(c\) \{\n  if \(!TD_ENABLED \|\| !_tdLive\) return '';/.test(html));
t('every render and save offers the display an update (a no-op when closed)',
  /function tdSchedule\(\) \{\n  if \(!_tdLive \|\| _tdPending\) return;/.test(html) && /  tdSchedule\(\);\n\}\n\nfunction loadState/.test(html));
t('the summary is built from an allow-list, never a copied combatant',
  (() => { const m = html.match(/function _tdRow\(c, name, S, curId\) \{([\s\S]*?)\n\}/); return !!m && /const r = \{ id: 'c' \+ c\.id, kind, name, ini: _tdInitials\(name\) \};/.test(m[1]) && !/\.\.\.c\b|Object\.assign\(\{\}, c\)|JSON\.parse\(JSON\.stringify\(c/.test(m[1]); })());
t('display messages: images only as data URIs, colours only as hex', /const TD_IMG_RE     = \/\^data:image\\\/\(\?:png\|jpeg\|webp\|gif\);base64,/.test(html) && /const TD_COLOUR_RE  = \/\^#\[0-9a-fA-F\]\{3,8\}\$\/;/.test(html));
t('display shows names and notes as text', /<div class="tdd-name">' \+ escText\(r\.name \|\| ''\)/.test(html) && /'<span class="tdd-pub">' \+ escText\(r\.pub\)/.test(html) && /banner\.textContent = /.test(html));
t('per-creature choices drop to nothing when back at the defaults', /if \(Object\.keys\(td\)\.length\) c\.td = td; else delete c\.td;/.test(html));
t('undo leaves table-display choices alone', /const _tdKeep = new Map\(cbs\.map\(c => \[c\.id, c\.td\]\)\);/.test(html));
t('the direct window link checks its sender (the opener, or the tracker around the preview)', /const from = TD_IS_PREVIEW \? window\.parent : window\.opener;\n    if \(!from \|\| e\.source !== from \|\| !_tdOriginOk\(e\)\) return;/.test(html) && /function _tdTargetOrigin\(\) \{\n  return location\.protocol === 'file:' \? '\*' : location\.origin;/.test(html));

t('quick notes stay wholly on screen; the collapsed pill drags; ⌂ sends it home (v1.121)',
  /function _qnKeepOnScreen\(store\)/.test(html) && /_qnPillDrag\(q, document\.getElementById\('qnotesPill'\)\);/.test(html) &&
  /afterMove: \(\) => _qnKeepOnScreen\(false\)/.test(html) && /data-action="qnHome"/.test(html));
t('table display: lifting the curtain does not replay the turn announcement',
  /if \(!first && _tdd\.annId !== null && ann !== _tdd\.annId\) _tddAnnounce\(s\);/.test(html));
t('table display panel: controls are updated in place, not rebuilt under the pointer',
  /function _tdPatchCreature\(row, c, names, S\)/.test(html) && /if \(box\.dataset\.key !== key\)/.test(html));

t('table display: a big fight keeps its scroll (rows reused, no smooth scrolling)',
  /function _tddRows\(list, rows, look\)/.test(html) && /_tddFit\(keepTop\);/.test(html) && /#tdRoot,#tdRoot \*\{scroll-behavior:auto!important\}/.test(html) && !/list\.innerHTML = rows\.length \? rows\.map/.test(html));

t('curtain picture: redrawn on a canvas like mini photos, never SVG; the words reach the display as text',
  /async function makeCurtainImage\(file\) \{\n  const OK = \['image\/png', 'image\/jpeg', 'image\/webp'\];/.test(html) &&
  /'<div class="tdd-cover-title">' \+ escText\(title\)/.test(html) && /'<div class="tdd-cover-sub">' \+ escText\(sub\)/.test(html));

t('bulk Remove: one question, one undo step; the card ✕ is undoable and keeps the turn (v1.122)',
  /data-action="bulkRemove"/.test(html) && /bulkRemove:      \(\)      => bulkRemove\(\),/.test(html) &&
  /function removeCb\(id\) \{\n  const c = cbs\.find\(x => x\.id === id\);\n  if \(!c\) return;\n  pushHistory\(\);\n  _removeCombatants/.test(html) &&
  /if \(actC\) active = !ids\.has\(actC\.id\) \? cbs\.indexOf\(actC\)/.test(html));

t('bulk bar: "Clear Selection" deselects, and only Remove is red (v1.122)',
  /<button class="bulk-btn" data-action="clearSelection"[^>]*>✕ Clear Selection<\/button>/.test(html) && /<button class="bulk-btn red" data-action="bulkRemove"/.test(html));

t('bulk bar sits below the notes box, menus and dialogs (v1.123)',
  /\.bulk-bar\{[^}]*z-index:440;/.test(html) && /\.bulk-bar\.on\{display:flex !important;z-index:440\}/.test(html) && /\.qnotes\{[^}]*z-index:450;/.test(html) && /\.modal-bg\{[^}]*z-index:500/.test(html));

// ── v1.124: nothing goes online without agreement; the fonts are built in.
t('no font service: fonts are built in, with their licence notice',
  !/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html) && /<style id="mtzFonts">/.test(html) &&
  /@font-face\{font-family:'Cinzel';[^}]*src:url\(data:font\/woff2;base64,/.test(html) && /SIL Open Font License, Version 1\.1/.test(html));
t('the only fetches in the file go to Open5e',
  (html.match(/\bfetch\(/g) || []).length === 3 && !/XMLHttpRequest|sendBeacon|new WebSocket|<link [^>]*href="https?:/.test(html));
t('the library downloads only with agreement (notice, or the question a Refresh asks)',
  /if \(!allowFetch && !onlineAllowed\(\)\) \{/.test(html) && /async function checkDBFreshness\(\) \{\n  if \(!onlineAllowed\(\)\) return;/.test(html) &&
  /function forceRefreshDB\(\) \{\n  mtzConfirm\('Download from Open5e\?'/.test(html) && /  loadDB\(true\)\n/.test(html));
t('first visit asks; More ▸ Online library changes the answer',
  /if \(!onlineConsent\(\)\) openOnlineNotice\('first'\);/.test(html) && /data-action="mOnline" id="mOnlineItem"/.test(html) &&
  /id="onlineAgreeBtn" data-action="onlineAgree">I understand and agree</.test(html));
t('an open stat block follows the turn unless pinned (📌 or the More menu switch)',
  /_sbFollowTurn\(\);\s+\/\/ an open stat block moves to the new turn/.test(html) && /function _sbFollowTurn\(\) \{\n  if \(!sbFollow \|\| active < 0 \|\| !dbReady\) return;/.test(html) &&
  /id="sbFollowBtn"/.test(html) && /data-action="mSbFollow"/.test(html));
t('narrower cards let the action row wrap instead of overflowing (real Cinzel)', /\.list-area\.lw-narrow \.act-row\{flex-wrap:wrap;row-gap:5px\}/.test(html));

// ── v1.126: generic parser labels, Edit for your own monsters, saves for library
// monsters, bonus action and reaction reminders.
t('parser: AC label takes either spelling and a colon', /\\bArmou\?r\\s\+Class\\s\*:\?\\s\*\(\\d\+\)/.test(html));
t('parser: Speed stops at the end of its line (never the whole block)', /const sp = kwB\(\/\\bSpeed\\s\*:\?\\s\*\(\\d\[\^\|\]\*\)\/i\);/.test(html) && !/kw\(\/Speed\\s\+\(\.\+\?\)\(\?:\\n\|\$\)\/i\)/.test(html));
t('editor: Other Speeds are saved and restored', /_cmOtherSpeedsFromText\(document\.getElementById\('cmSpeed2'\)\.value\)/.test(html) && /s\('cmSpeed2', _cmOtherSpeedsText\(m\.speed\)\)/.test(html));
t('Edit is only for your own monsters; library ones clone', /function editCustomMonster\(slug\) \{\s*const m = monsterDB\.find\(x => x\.slug === slug\);\s*if \(!m \|\| !m\._custom\) return;/.test(html) && /\$\{m\._custom \? `<button class="btn-ghost"[^`]*data-action="editCustomMonster"/.test(html));
t('saving throws read both key styles (strength_save, str_save)', /function monsterSave\(m, ability\)/.test(html) && !/\+\$\{m\[k\]\}/.test(html) && !/\+\$\{m\[ab\.slice\(0,3\)\+'_save'\]\}/.test(html));
t('reminders: bonus actions and reactions, cache kept out of saved state', /kind:'bonus', label:/.test(html) && /kind:'reaction', label:/.test(html) && /const _combatTagsCache = new WeakMap\(\);/.test(html) && !/c\._combatTags = /.test(html));

// ── v1.129: defeated foes, and death saves decide for monsters that make them.
t('defeated foes: Plain by default, four effects, never the party', /defeatFx: \['plain', 'fade', 'blood', 'skull', 'paw'\]/.test(html) && /defeatFx: 'plain', bossFx: true \};/.test(html) &&
  /const dfx = r\.dead && kind !== 'party' && TD_DEFEAT_FX\.includes\(look\.dfx\)/.test(html));
t('defeated foes: played only on the change from alive, and each fallen horde member flashes its dot', /if \(st\.dead && !was\.dead\) _tddPlayOnce\(el, 'dfx-go', TDD_DFX_PLAY\);/.test(html) &&
  /if \(p === 'd' && was\.pips\[i\] !== 'd' && dots\[i\]\)/.test(html));
t('defeated foes: Hide defeated keeps a fallen monster a moment for the effect', /if \(hideDead && c\.dead && i !== active && !_tdJustFell\(c, S\)\) return;/.test(html) && /const TD_DEFEAT_HOLD = 1800;/.test(html));
t('boss moment: legendary actions or death saves, or marked on the card; nothing sent until it falls', /return \+c\.legendaryMax > 0 \|\| !!c\.deathSavesEnabled;/.test(html) && /function _tdIsBoss\(c\) \{ return isBoss\(c\); \}/.test(html) &&
  /data-action="tdBossOn"/.test(html) && /const fell = _tdFell\(S, /.test(html) && /if \(!t \|\| t === 1 \|\| c\.absent \|\| _tdOff\(c\) \|\| !_tdIsBoss\(c\)\) return;/.test(html));
t('your cards: their own choice (More ▸ Defeated monsters), never the party', /function cardDefeatFx\(c\) \{\n  if \(c && !c\.dead && _cardFellAt\) _cardFellAt\.delete\(c\.id\);[^\n]*\n  if \(!c \|\| !c\.dead \|\| c\.type === 'player' \|\| c\.type === 'npc'/.test(html) &&
  /return TD_DEFEAT_FX\.includes\(cardDfx\) \? cardDfx : '';/.test(html) && /localStorage\.getItem\('enc_dfx_cards'\)/.test(html) && /data-action="mDfx"/.test(html));
t('every card without a picture has a lettered icon, as on the table display (party accent, monsters red, others teal)',
  /c\.type === 'monster' \? ' cb-avatar-foe' : ' cb-avatar-other';\n    avatarHTML = `<span class="cb-avatar cb-avatar-chip\$\{tone\}" aria-hidden="true">\$\{escapeHtml\(_tdInitials\(c\.name\)\)\}<\/span>`;/.test(html));
t('your cards: the mark plays once as a monster falls (not on load), and renders during it leave it be', /function _cardFallPlaying\(c\) \{\n  if \(!_cardFellAt\) \{ _cardFellAt = new Map\(\); cbs\.forEach\(x => \{ if \(x\.dead\) _cardFellAt\.set\(x\.id, 1\); \}\); \}/.test(html) &&
  /\$\{_cardFallPlaying\(c\) \? ' dfx-go' : ''\}/.test(html));
t('table display panel: seven folding sections, remembered, Creatures open to start', (html.match(/<details class="td-sec" data-sec="/g) || []).length === 7 && /return \(st && typeof st === 'object'\) \? st : \{ creatures: true \};/.test(html));
t('display high contrast has a Day version: black on white', /html\.td-display-mode\[data-td-contrast\]\[data-theme="light"\] #tdRoot\{--bg:#fff;/.test(html));
t('table controls floater: dev only, shown only while driving a display, T and 🎛 toggle it, position remembered', /<div class="tdf td-only" id="tdFloat" data-open="0" hidden>/.test(html) &&
  /f\.hidden = !\(TD_ENABLED && _tdLive && _tdFloatShown\(\)\);/.test(html) && /TD_ENABLED && _tdLive && !document\.getElementById\('sbpanel'\)/.test(html) && /storeKey: 'enc_tdfloat_pos'/.test(html));
t('table controls floater: in its corner it never grows over the toolbar', /function _tdFloatFit\(\)/.test(html) && /window\.innerHeight - below - 16 - bulk - 10/.test(html));
t('table controls floater: — folds it to a pill that drags like the notes pill; the pill never shows banner words', /data-action="tdFloatMin"/.test(html) && /_pillDrag\(f, pill, 'enc_tdfloat_pos', _tdFloatKeepOnScreen\);/.test(html) &&
  /function _qnPillDrag\(q, pill\) \{ _pillDrag\(q, pill, 'enc_qnotes_pos', \(\) => _qnKeepOnScreen\(false\)\); \}/.test(html) && /_tdBanner && \['📢', 'Banner'\]/.test(html));
t('table display: each defeat effect plays once (classes come off after; changed rows swap in place)', /const TDD_DFX_PLAY = 2000;/.test(html) && /if \(st\.dead && !was\.dead\) _tddPlayOnce\(el, 'dfx-go', TDD_DFX_PLAY\);/.test(html) && /if \(el\) \{ el\.replaceWith\(ne\); keep\.add\(ne\); \}/.test(html));
t('bosses: a general mark on the creature (c.boss), 👑 on the card beside ☠ DS, never for the party; old td.boss migrates', /if \(c\.boss === true \|\| c\.boss === false\) return c\.boss;/.test(html) &&
  /data-action="toggleBoss"/.test(html) && /if \(!c \|\| c\.type === 'player' \|\| c\.type === 'npc'/.test(html) && /if \(typeof c\.boss !== 'boolean'\) c\.boss = c\.td\.boss === 'on';/.test(html));
t('generator: the boss of a Boss / Boss + Minions build joins marked 👑', /const bossSlug = \(type === 'boss' \|\| type === 'boss_minions'\) && selected\[0\] \? selected\[0\]\.slug : null;/.test(html) &&
  /if \(boss\) cbs\.slice\(_hz0\)\.forEach\(c => \{ c\.boss = true; \}\);/.test(html) && /addGeneratedMonster\(slug, count, boss\)\);/.test(html));
t('table display: 📺 brings the window forward, ⚙ opens the panel, ⏻ turns it off (and a hello doesn\'t turn it back on)', /data-action="tdFront"/.test(html) && /data-action="tdTurnOff"/.test(html) &&
  /_tdLive = false; _tdYielded = true; _tdTurnedOff = why === 'closed' \? 'closed' : true;/.test(html) && /\} else if \(m\.k === 'off'\) \{/.test(html));
t('table display: the last display window closing turns it off after a moment (a reload says hello in time)', /const TD_AUTO_OFF_MS = 3000;/.test(html) && /if \(_tdLive && !_tdDisplays\.size\) _tdAutoOffTimer = setTimeout\(\(\) => \{ if \(_tdLive && !_tdDisplays\.size\) tdTurnOff\('closed'\); \}, TD_AUTO_OFF_MS\);/.test(html) &&
  /if \(m\.k === 'hello'\) \{\n    clearTimeout\(_tdAutoOffTimer\);/.test(html));
t("players' view: the display itself in a frame, never counted as a display, shaped like the real window", /const TD_IS_PREVIEW = location\.hash === TD_PREVIEW_HASH && window\.parent !== window;/.test(html) &&
  /if \(m\.pv\) \{\n    if \(m\.k === 'hello'\) \{ if \(_tdLive\) \{ _tdLastJson = ''; tdPublish\(\); \} return; \}\n    if \(m\.k !== 'img\?'\) return;/.test(html) && /fr\.src = location\.href\.split\('#'\)\[0\] \+ TD_PREVIEW_HASH;/.test(html) && /if \(m\.k === 'dim'\) \{/.test(html));
t('party roster: pictures saved with the party, blanks stay blank, rows removed together, old rows never copied back, pictures checked (v1.142)',
  /avatars: \(xpAvatars \|\| \[\]\)\.slice\(0, xpLevels\.length\)\.map\(a => _okPic\(a\) \? a : null\)/.test(html) && /xpAC = _take\(_pp\.ac, _posNum\);/.test(html) &&
  /\[xpLevels, xpNames, xpAvatars, xpAC, xpHP, xpPassives\]\.forEach\(a => \{ if \(Array\.isArray\(a\)\) a\.splice\(i, 1\); \}\);/.test(html) &&
  /if \(!el \|\| !m \|\| !m\.classList\.contains\('on'\)\) return;/.test(html) && /if \(_okPic\(c\.avatar\)\) \{\n    avatarHTML/.test(html) &&
  /if \(c\.avatar != null && !_okPic\(c\.avatar\)\) delete c\.avatar;/.test(html));
t('pictures from files: mini photos and backup parties checked like portraits (v1.143)', /if \(!_okPic\(dataURI\)\) return \{ ok: false, reason: 'type'/.test(html) && /if \(_okPic\(v\)\) \{ _miniMem\.set\(slug, v\); return v; \}/.test(html) &&
  /if \(!_okPic\(uri\)\) \{ skipped\+\+; continue; \}/.test(html) && /\.map\(_cleanPartyConfig\)\.filter\(Boolean\);   \/\/ v1\.143/.test(html) && !/uri\.startsWith\('data:image\/'\)/.test(html));
t('security policy: only this page\'s own scripts run (fingerprints in step; run tools/csp.py after every edit and after the live build)', (() => {
  const meta = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1] || '';
  const fps = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => "'sha256-" + require('crypto').createHash('sha256').update(m[1], 'utf8').digest('base64') + "'");
  return fps.length === 2 && fps.every(f => meta.includes(f)) && /connect-src https:\/\/api\.open5e\.com;/.test(meta) && /img-src 'self' data: blob:;/.test(meta) && !/unsafe-eval|script-src[^;]*unsafe-inline/.test(meta)
    && html.indexOf('Content-Security-Policy') < html.indexOf('<script>');
})());
t('every stored record is checked on the way in: round, groups, roster passives, condition rounds and save DCs, spell slots (v1.144)',
  /function _takeEncState\(d\) \{/.test(html) && /function _cleanGroup\(g\) \{/.test(html) && /xpPassives = _take\(_pp\.passives, _cleanPassives\);/.test(html) &&
  /if \(x\.save != null\) \{/.test(html) && /const OPEN5E_PAGE_RE = /.test(html));
t('high contrast for the DM\'s screen: both themes, remembered, wins over the accent swatches', /:root\[data-contrast="high"\]:not\(\[data-theme="light"\]\)\{/.test(html) && /:root\[data-contrast="high"\]\[data-theme="light"\]\{/.test(html) &&
  /localStorage\.setItem\('enc_contrast', on \? 'high' : 'off'\)/.test(html) && /data-action="mToggleContrast"/.test(html));
t('death saves: a monster making them is Down at 0 HP until the last fails, on the display and when HP is set', /if \(!c\.dead && c\.deathSavesEnabled && max > 0 && cur <= 0\) return \{ s: 'down'/.test(html) &&
  /if\(c\.currentHP===0&&c\.type!=='player'&&!c\.deathSavesEnabled\) c\.dead=true;/.test(html));

// ── v1.128: spotlight, AC reveal, foes on their first turn, condition lines.
t('spotlight: up to 10 pictures per encounter, kept under td:spot:<id>, ids checked on the way in', /const TD_SPOT_MAX = 10;/.test(html) &&
  /const _tdSpotKey = id => 'td:spot:' \+ id;/.test(html) && /\/\^s\[a-z0-9\]\{4,16\}\$\/\.test\(x\.id\)/.test(html));
t('spotlight: saved with the encounter (state, library, files, Full Backup) and undone with New Encounter',
  /combatLog, \.\.\.\(encSpots\.length \? \{spots: encSpots\} : \{\}\)\}\)\);/.test(html) && /data:Object\.assign\(\{cbs,round,active,uid\}, encSpots\.length \? \{spots: encSpots\} : \{\}\)/.test(html) &&
  /if \(Object\.keys\(spotPictures\)\.length\) payload\.spotPictures = spotPictures;/.test(html) && /pushHistory\(\{ spots: encSpots \}\)/.test(html) &&
  /if \(Array\.isArray\(prev\.spots\)\) \{ encSpots = _spotClean\(prev\.spots\);/.test(html));
t('spotlight: pictures nothing uses are deleted, counting the library and undo history', /function _spotRefs\(\)/.test(html) && /actionHistory\.forEach\(h => \{ if \(h\.indexOf\('"spots"'\) < 0\) return;/.test(html));
t('spotlight: rides on every summary, held or curtain, and its caption is drawn as text', /const spot = _tdSpotSummary\(\);\n  if \(spot\) s = Object\.assign\(\{\}, s, \{ spot \}\);/.test(html) &&
  /'<div class="tdd-spot-cap">' \+ escText\(cap\) \+ '<\/div>'/.test(html));
t('AC reveal: only when revealed, never for a lair card, same name and AC together', /function _tdAcOf\(c\) \{ return \(c && c\.td && c\.td\.acShown && _tdAcAllowed\(c\)\)/.test(html) &&
  /function _tdAcAllowed\(c\) \{ return !!c && !_tdIsLair\(c\)/.test(html) && /function _tdAcKin\(c\)/.test(html));
t('first turn: worked out from the turn (round, position, a group acting together), hidden like hidden creatures',
  /function _tdHasActed\(c\) \{\n  if \(round > 1\) return true;\n  if \(active < 0\) return false;/.test(html) && /if \(_tdHiddenNow\(c, S\)\) \{ if \(S\.hiddenAs === 'unknown'/.test(html) &&
  /list\.some\(c => _tdHiddenNow\(c\) \|\| _tdAliasOf\(c\)\)/.test(html));
t('condition lines: official conditions only, from the reviewed reminders, per edition', /if \(!r \|\| r\.kind !== 'std' \|\| seen\.has\(n\)\) return;/.test(html) &&
  /const ed = xpRuleset === '2024' \? 'y2024' : 'y2014'/.test(html) && /'<span class="tdd-tip"><b>' \+ escText\(x\.n\) \+ '<\/b> ' \+ escText\(x\.t\) \+ '<\/span>'/.test(html));

// ── v1.127: hazards, curtain slides, rules reminders, and three parser fixes.
t('hazards: a ticked custom monster joins as an Other card with its stat block', /function _hazardCards\(m, from\)/.test(html) &&
  (html.match(/_hazardCards\(m, _hz0\);/g) || []).length >= 5 && /hazard: document\.getElementById\('cmHazard'\)\?\.checked \? true : undefined/.test(html));
t('hazards: defeated at 0 HP, unlike lair cards', /c\.currentHP === 0 && c\.type !== 'player' && \(c\.type !== 'other' \|\| c\.hazard\)/.test(html));
t('parser: the size is the first size word ("Huge swarm of Large beasts")', /\\b\(Tiny\|Small\|Medium\|Large\|Huge\|Gargantuan\)\\b\/i\);/.test(html) && !/for \(const sz of SIZES\) \{\s*if \(line\.toLowerCase\(\)\.includes/.test(html));
t('parser: a field label starting the next line ends the field', /const LINE_KW = /.test(html) && /passive\\b\|telepathy/.test(html));
t('curtain: up to 10 pictures, four modes, an interval', /const TD_SLIDE_MAX = 10;/.test(html) && /curtainMode: \['standard', 'pictures', 'rules', 'mix'\]/.test(html) && /const TD_INTERVALS  = \[5, 10, 20, 30, 60\];/.test(html));
t('curtain: ten reminder slides, worded per edition', (html.match(/\{ id: '[a-z]+', h: '/g) || []).length === 10 && /it\['x' \+ ed\] \|\| it\.x/.test(html));
t('curtain: slide captions and reminder text drawn as text on the display', /'<div class="tdd-cap ' \+ pos \+ '">' \+ escText\(cap\)/.test(html) && /'<span><b>' \+ escText\(it\.b\) \+ '<\/b> ' \+ escText\(it\.x\)/.test(html));
t('curtain: pictures in the Full Backup; a restore replaces the device\'s', /if \(tableDisplay\) payload\.tableDisplay = tableDisplay;/.test(html) && /async function _restoreCurtain\(td\)/.test(html));

// ── v1.125: a first visit gets the welcome screen, then the online notice.
t('first visit: the welcome screen first, then the online notice (and only at start-up)',
  /_firstRunNotices\(\);   \/\/ welcome screen first on a first visit/.test(html) && /const _FIRST_VISIT = \(\(\) => \{/.test(html) &&
  /mo\.observe\(m, \{ attributes: true, attributeFilter: \['class'\] \}\);/.test(html) &&
  (html.match(/showWelcomeIfNeeded\(\);/g) || []).length === 1);

// ── v1.119: shared files are data, never markup. Log entries, descriptions and
// loaded encounters once reached the page as raw HTML (run-escape.js proves the
// behaviour; these stop the obvious regressions at a glance).
t('text escaper escapes & < > and nothing else',
  /function escText\(s\) \{\n  if \(s == null\) return '';\n  return String\(s\)\.replace\(\/&\/g, '&amp;'\)\.replace\(\/<\/g, '&lt;'\)\.replace\(\/>\/g, '&gt;'\);\n\}/.test(html));
t('combat log shows entries as text',
  (html.match(/escText\(e\.text\)/g) || []).length === 2 && !/\+ e\.text \+/.test(html) && /function _logType\(e\)/.test(html));
t('stat block descriptions are escaped before formatting', /function fmtSpellText\(text, edition\)\{\n  if\(!text\) return '';\n  const t = escText\(text\)/.test(html));
t('loaded encounters get numeric fields back on every load path',
  /function ensureCbDefaults\(c\) \{\n  _normaliseCbTypes\(c\);/.test(html) && /combatLog=Array\.isArray\(d\.combatLog\)\?d\.combatLog\.filter\(e => e && typeof e === 'object'\):\[\];\n\s+cbs\.forEach\(c => _normaliseCbTypes\(c\)\); \}/.test(html));

console.log(`\nInvariants: ${pass} passed, ${fail} failed (${path.basename(target)} as ${buildKind})`);
process.exit(fail ? 1 : 0);
