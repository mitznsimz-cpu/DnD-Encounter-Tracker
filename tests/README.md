# MitzNSimz Encounter Tracker — Tests

Regression suite for the single-file tracker (`index.html`). **Fourteen runners**, run before every
release against both the dev and prod builds. They follow the dev build: while a feature is on the
dev URL only, the live `index.html` passes the suite as it stood at its own release commit. Most of what they check exists because a bug got
through once — each guard below is a scar with a lesson.

## What's here

| File | Needs | What it checks |
|---|---|---|
| `run-parser.js` | Node only | `parseStatBlock()` against **18 fixtures** in `fixtures/` per `expectations.json` — D&D Beyond pipe format, markdown-link pastes, boundary-keyword traps ("plus any six languages", "understands Giant but can't speak"), Gear lines, fractional CRs, legendary sections, official book-style formatting with lair/regional effects, and homebrew section delimiters (`!`, `?`, no punctuation). |
| `run-invariants.js` | Node only | **~270 static guards**: version strings, `STORAGE_NS` and the " - DEV" tab title per build (dev has both, prod neither), guarded `localStorage` writes, combat-log cap, card-helper decomposition, generator rules, undo snapshots, **no orphaned dispatcher actions**, **no inline `on*=` handlers** and a closed `FIELD_ACTIONS` map, skip-unchanged card rendering, the compact WebP logo, the single damage core, the mini-shop link (Monster DB only, plain untracked link, no `utm_` anywhere), text escaping for the log, descriptions and loaded encounters, and no `console.log`/TODO. |
| `run-cardhtml.js` | Playwright | **44 golden SHA-256 hashes** of `buildCardHTML` output across 20+ synthetic combatant states (types, dead/dying/bloodied, conditions, concentration, recharge, legendary, both lair-pip cases, spellcasting, X/Day, absent, an armed damage type, edge values) in active/inactive/grouped variants. Refactors must be **byte-identical**. |
| `run-cardfit.js` | Playwright | Every child of a combatant card stays inside it across 12 panel- and viewport-driven widths plus a phone — measured with the worst-case damage row (type button armed with its longest label). |
| `run-generator.js` | Playwright | Random-encounter difficulty: every difficulty × shape × ruleset must land in the requested XP band, plus a party-scaling assertion. One statistical miss per cell tolerated; a systematic maths error fails outright. |
| `run-boot.js` | Playwright | Cold start with a realistic **saved mid-combat encounter** (player, lair card, boss, dead monsters, log, hide-defeated on): zero page errors, state and preferences restored, correct filtering. Also loads the sample encounter **with a populated monster DB** — the exact combination that once crashed on boot — and checks the **mini-shop link** rules: Monster DB only, search terms (name, custom term, creature type), no referrer, hidden in combat / Wild Shape picking / with a mini photo / when switched off. |
| `run-viewport.js` | Playwright | Layout sweep at 5 viewports with a loaded encounter: zero page errors, logos hydrated, no scroll-leak, More menu fits, list reachable; **every More-menu item can be scrolled to and tapped** and the menu's scroll doesn't chain to the page; **with the bulk bar open the last combatant still scrolls clear of it**; the custom-monster dialog is on screen and centred. |
| `run-escape.js` | Playwright | Shared files are data, never markup (v1.119): seeds hostile markup into every text field of an encounter, the combat log, a saved party, a library entry, a custom monster and a custom spell, then opens each view that shows them (cards and card stat blocks, Monster DB results and stat block, group preview, spell pop-up, sheet and lists, log, jump list, XP panel, generator, concentration check). Also loads a **doctored encounter** whose numbers arrive as text, through the library and from browser storage at start-up. Fails if any payload runs or injects an element, or if a typed note's markup isn't shown as plain text. |
| `run-initiative.js` | Playwright | The Roll Initiative dialog (v1.120): the three choices (roll everyone stays the default and one keypress), the reset warning only when a fight is under way, the entry list's fixed order (players first, absent players left out, one row per monster group or per creature), nothing re-sorting while rolls are typed, blanks asked about (roll them, or leave them at the bottom), one undo step and one log line, the remembered choice. Also: player characters never share a roll, and identical monsters added with a typed initiative all get exactly that number. |
| `run-display.js` | Playwright | The table display (v1.121, dev preview), in two real windows. The display window never runs the tracker (no state, nothing written, the tracker's screen never shows, and the stop is silent). **Never sent:** every message to the display is inspected by key and by value, through two full rounds and every health option, and fails on AC, notes, raw HP, stat links, hidden creatures or real names under an alias, or on monster HP numbers unless health is set to exact. Also: live updates with no turn change, the hidden-turn rule, renumbering around a hidden creature, the ??? preset, reveals (logged, and kept through Undo), every health option and the per-creature override, death saves, concentration, notes and the banner, Curtain, Hold, the display's own +/−/0 keys, theme following, the timer mirror, the initiative call-out, re-sync after either window reloads, pictures sent by key on request, markup staying text, the direct-window route without BroadcastChannel, auto-fit at four screen sizes with 4 to 24 combatants, and the phone note. On the live build: the entry points are hidden.  Curtain (v1.127): several pictures at once, captions at the top, middle or bottom (markup shown as text), the interval, slides changing on their own, pictures sent once and not again on each change, reorder and remove, ten rules reminder slides reworded for 2024, unticked slides left out, pictures and reminders alternating, reduced motion, the slideshow stopping when the curtain lifts and carrying on from the next slide, the pictures in a Full Backup and a restore replacing the device's, and the single pre-v1.127 picture becoming slide 1. v1.128: no AC is sent until revealed; Show the AC marks every creature with the same name and AC, shows under an alias, never for a hidden creature or a lair card, is logged once and comes off again. Foes on their first turn: the party alone before the fight, each foe joining on its turn (a group together, Up next never reading ahead), Show it now, ??? rows, a foe that falls before acting, everyone from round 2. Condition lines: off by default, official conditions only, reworded for 2024. Spotlight: pictures redrawn and saved with the encounter, sent by key with the caption (markup as text), shown full screen and left be while the fight updates underneath, no zoom with reduced motion, Clear, a timed one going on both sides, over the curtain and while held, a creature's own picture framed under its alias (revealing the picture, not the name), New Encounter and Undo, the library, the photo store tidied when nothing uses a picture, encounter files and the Full Backup carrying them, and the never-sent scan through all of it. v1.129, defeated foes: Plain by default; an effect plays as a monster falls and its final look shows without replaying after a reconnect; a monster making death saves is Down until the third failure (also when its HP is set to 0); never for the party; a fallen horde member's dot flashes and the shared picture changes with the last; Hide defeated keeps the row a moment, then drops it; reduced motion goes straight to the final look; healing restores the picture. v1.130, the boss moment: nothing sent before a boss falls; a monster with legendary actions gets "Defeated!" under its alias with the chosen effect, and it leaves the summary after a few seconds; an ordinary monster doesn't, unless marked with 👑 on its card's chip; a monster with death saves counts as a boss; unticking the big moment, or hiding the boss, leaves it out; a display connecting mid-moment doesn't play it. v1.132, your cards: their own choice in More ▸ Defeated monsters (Plain to start, five options, remembered); a monster with no picture gets a lettered icon carrying the mark, one with a picture gets it on the picture, with no animation; never the party; Plain leaves cards as they were. v1.133: the mark plays once on your card as a monster falls, renders during it don't restart it, and a reload shows the look without playing; the panel's six sections fold (only Creatures open to start), show their state when folded, are remembered, open and close all, and open where the chip's More settings… and Spotlight settings… point; high contrast is white on black by night and black on white by day, with readable health colours. v1.134: the floating table controls (none before a display opens; 🎛 and T toggle it; each creature's show/hide, name, AC and Show it now; monster health; the banner on Enter and Clear; the curtain; where to add spotlight pictures; focus kept; open remembered) and High Contrast on the DM's screen (More menu, menu stays open, plain background by day and night, remembered, separate from the display's). v1.135: at 1024×600, 390×844 and 360×640 the box leaves the toolbar reachable and stays on screen. v1.136: — folds the box to a 🎛 Table pill (status words, never the banner text; remembered; the pill drags; click or T opens it); each defeat effect plays once (rows above changing or the turn moving on never replay it); the panel's Effects and Text and contrast parts. |
| `run-privacy.js` | Playwright | Nothing goes online without agreement (v1.124). Records every request a page makes and fails on anything that isn't the file itself. First visit: the online-library notice shows, names Open5e and the IP address, and nothing at all is fetched (fonts are built in). Esc leaves it undecided; *Not now* is remembered across reloads; ↺ Refresh asks first, fetches only from Open5e once agreed, and doesn't turn the online library on; *I understand and agree* lets the library download; More ▸ Online library shows the answer and turns it off again. The table display window never asks and never fetches. Open5e is answered locally, so no network is needed. |
| `run-monsters.js` | Playwright | Custom monsters and card reminders (v1.126). A pasted stat block with British spelling and scores split across lines reaches the editor with a clean AC and Speed; saves, skills, other speeds and the bonus action are saved. ✏ Edit opens your own monster as itself and saves it in place (no copy), keeping all of that; library monsters offer Clone &amp; Edit only, and a clone keeps speeds, saves and bonus actions. After an edit, cards in the encounter are offered the new AC and max HP with damage kept. Library saving throws show in the stat block, signed. Hazards (v1.127): the guide's stampede parses as a Huge swarm, and ticked as a Hazard it joins as an Other card with its stat block, rolls initiative once, keeps it through Roll Init, earns no XP, shows its recharge and reaction, and is defeated at 0 HP. Cards: the ⚔ reminder lists bonus actions and reactions (older "as a bonus action" traits too), the reaction button gets its dot and names, the reminder lights on the creature's own turn only, the pop-up opens the stat block, and the reminder cache is never saved with the encounter. |
| `run-log.js` | Playwright | The session-long log and quick notes (v1.120): New Encounter, the library and Quick Load add dividers instead of wiping the log; a previous day's log asks Fresh / Keep going / Export then fresh (and Escape still leaves the divider); Clear survives a reload. Quick notes: L opens and focuses the box, notes are stamped with whose turn it is and shown as text, the Notes only / Everything filter, Esc closes, N still works with the notes open, hidden while the full log is open, drag position and open state survive a reload, the box is never left partly off screen (open or collapsed), the collapsed pill drags while a plain click still opens it, ⌂ sends it home, and on a phone the box spans the width above the bulk-actions bar. |
| `run-damage.js` | Playwright | The damage core shared by every DMG/HEAL button (v1.115): defence-line parsing (incl. 2024 combined immunities and comma-joined custom tags), immunity/resistance/vulnerability maths, conditional defences flagged but never auto-applied, untyped log text unchanged, concentration DC from damage actually taken, bulk paths matching the card (undo, death-save bosses, Heal All), the card's type button, one-hit picks and input clearing; and **concentration checks** — multi-part hits fold into one save, AoE checks queue instead of overwriting, turn advance starts a new check, the 2024 DC cap of 30, and the remembered 2014/2024 ruleset. |

## Running

```bash
# Playwright (Chromium) is needed for twelve of the fourteen runners:
npm install -g playwright && playwright install chromium
export NODE_PATH=$(npm root -g)

# Full gate — run every one of these before a release:
node tests/run-parser.js      index.html
node tests/run-invariants.js  index.html prod     # use "dev" for the dev build
node tests/run-cardhtml.js    index.html
node tests/run-cardfit.js     index.html
node tests/run-generator.js   index.html
node tests/run-boot.js        index.html
node tests/run-viewport.js    index.html
node tests/run-damage.js      index.html
node tests/run-escape.js      index.html
node tests/run-initiative.js  index.html
node tests/run-log.js         index.html
node tests/run-display.js     index.html
node tests/run-privacy.js     index.html
node tests/run-monsters.js    index.html
```

The other Playwright runners start every page as a returning user who has already answered the
online-library notice with *Not now* (`tests/_consent.js`), so the notice doesn't cover the page
and nothing is fetched; `run-privacy.js` is the one that tests the notice itself. The helper writes
that answer once per browser context, from a blank local page it then closes. Don't seed storage
from a script that runs as each page loads: in Chromium that made a quick reload sometimes read
storage from before the test's own writes.

Each runner exits non-zero on failure, so they chain with `&&` in a script or CI step.

## Updating goldens deliberately

When card markup is *meant* to change:

```bash
node tests/run-cardhtml.js index.html --record
```

This rewrites `goldens-cardhtml.json` (hashes) and `goldens-cardhtml-dump.json` (full output, handy
for diffing when a hash changes unexpectedly). Only record when the change is intended — the whole
point is that an accidental change is loud.

## Adding a fixture

Drop the raw stat-block text into `fixtures/` and add its expected fields to `expectations.json`.
Convention: whenever a real paste breaks the parser, it becomes a fixture in the same commit as the
fix, so the same break can never return quietly.
