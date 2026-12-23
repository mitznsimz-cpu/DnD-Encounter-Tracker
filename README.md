# MitzNSimz Encounter Tracker

A fast, offline‑friendly combat tracker for **Dungeons & Dragons 5th Edition** — built for Dungeon Masters who run their games at the table with physical minis and just want the bookkeeping handled.

**▶ Use it here: https://mitznsimz-cpu.github.io/DnD-Encounter-Tracker/index.html**

No install, no account, no setup. It runs entirely in your browser, works on desktop, tablet and phone, and keeps everything on your own device.

📖 **[User Guide (PDF)](MitzNSimz_Encounter_Tracker_User_Guide.pdf)** · 🃏 **[Table Card — one printable page for beside the dice](MitzNSimz_Encounter_Tracker_Table_Card.pdf)**
Both are also built into the app under **Help**.

---

## What it does

- **Initiative & turn tracking** — add players and monsters, roll initiative and step through turns. **Roll Init** offers three ways to start: roll everyone, roll the monsters and type in the players' rolls, or type in every roll yourself. The entry list holds still until **Sort & start**, so nothing jumps while the table calls out numbers. Monsters roll with their own initiative bonus; a mob of identical creatures shares one roll by default, or switch to individual rolls. Round counter, current‑turn highlight, an optional turn timer, and **Restart Encounter** to run the same fight again from round 1 at full health.
- **HP, damage & healing** — apply damage or healing in a click, with quick maths, temporary HP, bloodied indicators and death/unconscious handling.
- **Damage types, only when they matter** — damage is untyped unless you choose otherwise. On a creature whose stat block lists resistances, immunities or vulnerabilities, a small **Type** button lets you pick the damage type, and the hit is halved, doubled or ignored accordingly. Conditional defences ("from nonmagical attacks") are never applied without your say‑so.
- **Never lose the turn** — the active combatant's card carries a pulsing marker, a highlight ring and an inverted initiative circle; click the name in the turn banner to scroll straight back to it after wandering off. In a big fight, the **☰** list beside Next Turn jumps to anyone — type a few letters to filter.
- **Bulk actions & groups** — select several combatants for one‑click area damage (full, or half for those who saved), optionally with a damage type that each creature resolves against its own stat block. Identical monsters collapse into a single group line so eight goblins take one row. Remove a whole selection from the encounter in one go (one undo step).
- **New arrivals stand out** — anyone added once the fight is under way (+1, the Monster DB, groups, Add Combatant…) gets a green **NEW** pill until its first turn ends, or until you click it. +1 copies join on the original's initiative, straight after it, which suits a black pudding that splits.
- **Hide the fallen** — once bodies pile up, one click (or the **H** key) hides defeated combatants so you only scroll past living ones. Nothing is deleted.
- **Absent players** — mark someone absent and they're skipped in turn order while still counting toward party size for XP.
- **Undo** — Ctrl/Cmd+Z reverses the last twenty actions, including clearing the whole encounter by accident.
- **Conditions with rule reminders** — apply any of the 5e conditions to a combatant. Tap the ⓘ on a condition for a short, plain‑language reminder of what it does, with **2014 / 2024** edition pills for the conditions whose rules changed between editions. Durations end at the **start or end** of the creature's turn — the distinction the rules draw — and can carry a repeat saving throw (e.g. CON 13) as a reminder. Add your own custom “Other” marker for anything the list doesn’t cover.
- **Monster database (Open5e)** — search thousands of monsters with full stat blocks, cached offline after first load. The Monster DB, the Groups preview and a combatant's stat block all show the same stat block, with the same details in the same order, and spell lists, bullet lists and paragraphs inside a trait keep their own lines. The Monster DB shows it with roomier spacing; beside the cards it stays compact. Click anywhere on a search result to open its stat block. Filter by ruleset (2014 / 2024) and by **source book** (e.g. SRD only, or specific bestiaries) with a multi‑select Sources filter.
- **Export and print** — any monster or spell as a printable stat block or spell card (print it, or save it as a PDF), plain text, Markdown (Homebrewery style), JSON, a **5etools** homebrew file, or (for creatures) an **Obsidian** block for the Fantasy Statblocks plugin, with its mini photo where the format allows. Text and Markdown paste straight back into the parsers; JSON imports on another device. **More → Print Stat Blocks** puts the whole encounter on one page.
- **5etools homebrew in** — custom monsters and spells import from 5etools homebrew files, and Parse Block / Parse Spell read a pasted 5etools creature or spell. 5etools' tags become plain text; a creature that builds on another in the same file comes in complete.
- **Spell reference** — full spell stat blocks, including 2014 / 2024 versions where they differ, viewable inline.
- **Monster machinery tracked for you** — legendary action budgets (multi‑cost actions spend correctly), lair actions on initiative count 20 which can be promoted to their own combatant card, recharge abilities, spell slots, innate and at‑will casting, X/Day abilities, and wild shape / polymorph that swaps the stat block and swaps it back. Small reminder pills flag each creature's defences, easily forgotten traits (Multiattack, bonus actions, reactions, Magic Resistance, Pack Tactics) and start‑ or end‑of‑turn abilities such as regeneration. A creature's bonus action reminder lights up on its own turn.
- **Concentration & death saves** — concentration prompts the saving throw with the right DC when the caster takes damage. A hit entered in parts (slashing, then fire) still gets one save, casters caught in the same blast each get their check in turn, and the 2024 cap of DC 30 applies when you play by the 2024 rules. Death saves track successes, failures, stabilisation and a Revivify countdown. A monster that makes death saves goes *Down* at 0 HP and is only defeated on its third failed save.
- **Combat log & quick notes** — a timestamped log by round that runs for the whole session, with a divider for each new fight. A floating **📝 Notes** box (or **L**) lets you jot things down mid-fight without opening the log; each note is stamped with whose turn it is. Exportable as plain text, Markdown (Obsidian‑ready) or JSON, plus an AI‑ready recap prompt and an end‑of‑session summary for your players.
- **Custom content** — create your own monsters and spells, or paste a stat block (D&D Beyond, PDF, Homebrewery, plain text or **Tetra‑cube** Markdown / `.monster` JSON) and let the parser do the work — it's a time‑saver rather than a guarantee, so give AC, HP, attacks and recharge text a glance before saving. Your own monsters can be edited in place (✏ Edit) or copied first (⎘ Clone & Edit); library monsters are cloned. Tick **Hazard** on one of your own monsters (a stampede, say) and it joins as an Other card that keeps its stat block: no XP, its own initiative, hit points that can be whittled down.
- **Random encounter generator** — a bit of cheeky fun for when you can't decide what to throw at the party. Build by difficulty and shape (horde, skirmish, boss, boss + minions), filtered by environment and by its own independent source‑book selection. Every result is checked against the real XP thresholds for *your* party before it's offered, and minions are picked to suit the boss — a Hobgoblin Captain arrives with hobgoblins, not random wildlife. It's a prompt to run or adapt, not a ruling.
- **Bosses** — the 👑 button on any monster card marks it as a boss, with a crown by its name. Monsters with legendary actions or death saves count as bosses until you unmark them, and the encounter generator crowns the boss in its Boss and Boss + Minions builds.
- **Parties** — save your regular party once (levels, AC, HP, portraits, and optionally passive Perception, Investigation and Insight, which then show on each player's card), then drop them into any encounter at full health. Your roster is remembered between sessions, so XP thresholds and generated encounters always use your real party. Update a saved party in place, and export / import parties between devices.
- **XP & difficulty** — live Easy / Medium / Hard / Deadly readout that updates as monsters fall, for both the 2014 and 2024 rulesets.
- **Encounter library** — save an encounter mid‑session (**📚 Encounters → Save Current Encounter**) and resume later exactly where you left off — HP, conditions, round and all. **Quick Save** in the More menu downloads the fight as a file instead, to carry it to another device.
- **Photos of your painted minis** — attach a photo of your own miniature to any monster and it appears in the stat block and on that creature's card, so the table sees the real thing. Photos are cropped, shrunk and kept on your device only.
- **Backup & transfer** — everything you create (encounters, parties, monster groups, custom monsters and custom spells) can be exported to a JSON file and re‑imported on another device.
- **Appearance** — Day / Night themes, six accent colours, a high‑legibility font option, **High Contrast** (plain, strong colours and firmer lines), and respect for your device’s reduce‑motion and text‑size settings. Cards without a portrait or mini photo get a lettered icon, and **More → Defeated monsters** gives a fallen monster's card the look you choose: Plain, Fade, Blood drip, Skull or Paw stamp.
- **Keyboard** — **N** next turn, **H** hide/show defeated, **S** the active creature's stat block, **/** search the Monster DB, **L** quick notes, **Space** pause the turn timer, **Ctrl/Cmd+Z** undo, **Esc** close.

## Designed for the table

This is a **tracker**, not a virtual tabletop. There’s deliberately no map or grid — it’s built to sit alongside your physical tiles and miniatures and handle the fiddly parts of combat, fast, on whatever screen you have to hand.

## Privacy & offline use

Everything lives in your browser (via `localStorage` and `IndexedDB`). **Nothing goes online until you agree.** On your first visit a short notice explains the one outside service the tracker uses, [Open5e](https://open5e.com), for the free SRD monster and spell data, and asks first; say *Not now* and the tracker connects to nothing. Once you agree it downloads the library (roughly 30–60 seconds) and checks for updates when it opens; after that it runs entirely offline at the table. **↺ Refresh Monster DB** always asks before it downloads, and **More → Online library** changes your answer at any time. The fonts (Cinzel and Crimson Pro) are built into the file under the SIL Open Font License, so no font service is contacted either; see `LICENSE-FONTS.txt`. You'll only need a connection again to refresh the database on demand, or to re‑fetch it on a new browser or device. Nothing you create is uploaded anywhere — there’s no account and no server. Player portraits and mini photos, for example, are shrunk to a small copy and stored only on your device; the original image is never kept or sent.

Files from other people are treated purely as data. Encounters, parties, custom monsters and spells you import — and stat blocks you paste from the web — are only ever shown as text: a name or description containing code displays as plain characters and can't run in your browser. Everything that comes in (files, what's saved in your browser, pasted text, the Open5e data) is checked and reshaped on the way in, and the page carries a Content Security Policy as a safety net: the browser runs only the tracker's own code, shows pictures only from the tracker itself, and contacts no site but Open5e.

Stat blocks in the Monster DB end with one optional link that searches the MitzNSimz miniatures shop for that creature. It's an ordinary link: nothing is sent unless you click it, it carries no tracking, and it can be switched off under **More → Mini Shop Links**.

> Because all data is local, it can be lost if you clear your browser storage, uninstall the browser, or change devices. Safari can also clear a site's data after about a week without a visit, unless you've added it to your Home Screen. Use **More → Full Backup** now and then to keep a copy.

## How it’s built

- A single, self‑contained `index.html` — vanilla HTML, CSS and JavaScript with **no build step and no framework**.
- State persisted locally in `localStorage` and `IndexedDB`.
- Monster and spell data from the **[Open5e](https://open5e.com) v2 API**, downloaded with the user's agreement and cached.
- Fonts built in (Cinzel and Crimson Pro, SIL Open Font License 1.1; see `LICENSE-FONTS.txt`).
- Designed to be hosted as a static page (it runs from GitHub Pages).

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | The entire application |
| `dev/index.html` | Development build — the same app with its own separate storage (so testing never touches your real data) and “DEV” in the tab title |
| `tests/` | Automated release checks (below) |
| `tools/` | `csp.py` (the security policy's script fingerprints); `build_guide_pdf.py` / `build_table_card_pdf.py`, which build the two PDFs below from the live `index.html` (needs `pip install reportlab beautifulsoup4`); and `check_5etools.py`, which checks 5etools exports against 5etools' published homebrew schema (needs `pip install jsonschema` and a copy of the schema; see the file) |
| `MitzNSimz_Encounter_Tracker_User_Guide.pdf` | User guide, linked from inside the app |
| `MitzNSimz_Encounter_Tracker_Table_Card.pdf` | One‑page quick reference, linked from inside the app |

## Tests

Seventeen Node runners guard every release, run against both the dev and the live build. They use
[Playwright](https://playwright.dev/) (Chromium) and run against the built file directly — there's
nothing to compile:

```bash
npm install -g playwright && playwright install chromium
export NODE_PATH=$(npm root -g)

node tests/run-parser.js      index.html   # stat-block parser fixtures
node tests/run-invariants.js  index.html   # structural rules that must always hold
                                           # (add "dev" when checking dev/index.html)
node tests/run-cardhtml.js    index.html   # combatant-card markup, byte-identical to goldens
node tests/run-cardfit.js     index.html   # card contents stay inside the card at every width
node tests/run-generator.js   index.html   # encounter difficulty band adherence
node tests/run-boot.js        index.html   # cold start with a saved mid-combat encounter
node tests/run-viewport.js    index.html   # layout sweep: phone, tablet, laptop, desktop
node tests/run-damage.js      index.html   # damage, healing, damage types and concentration
node tests/run-escape.js      index.html   # shared files and pasted text show as text, never as code
node tests/run-initiative.js  index.html   # Roll Initiative dialog, entry list, player rolls
node tests/run-log.js         index.html   # session-long log and quick notes
node tests/run-display.js     index.html   # table display (dev preview): sync, privacy, fit
node tests/run-privacy.js     index.html   # nothing goes online without agreement
node tests/run-monsters.js    index.html   # custom monsters: parse, edit, clone; card reminders
node tests/run-party.js       index.html   # Party & XP roster: pictures, stats, rows, imports
node tests/run-hostile.js     index.html   # hostile data in every stored record and reader; security policy
node tests/run-export.js      index.html   # export: text/Markdown round trips, JSON with photos, printable pages, 5etools and Obsidian
```

The page's Content Security Policy names its two inline scripts by fingerprint, so **after every edit, and after building the live `index.html` from `dev/index.html`, run `python3 tools/csp.py <file>`** (it rewrites the fingerprints in place; `--check` only reports). A page whose fingerprints are out of step will not run, and the invariants and `run-hostile.js` fail.

For a live release, rebuild the guide PDFs from the new `index.html`:

```bash
python3 tools/build_guide_pdf.py      index.html MitzNSimz_Encounter_Tracker_User_Guide.pdf
python3 tools/build_table_card_pdf.py index.html MitzNSimz_Encounter_Tracker_Table_Card.pdf
```

The User Guide is the in-app guide (Help ▸ User Guide), less anything shown on the dev build only; the Table Card's words live in its script.

`run-cardhtml.js --record` deliberately re‑records the golden hashes when card markup is meant to
change. The invariants mostly encode lessons from real bugs — for instance, that every action wired
into an event dispatcher must have something in the interface that actually triggers it.

## Data & attribution

Monster and spell data are provided by **[Open5e](https://open5e.com)**, an open‑source project serving the D&D 5e SRD and other open‑licensed tabletop content. That data remains subject to its original licensing and attribution requirements, including the Open Game License and Creative Commons terms as applicable. This project is an independent tool and is not affiliated with, endorsed or sponsored by Wizards of the Coast or Open5e.

## Feedback & bugs

Found a bug or have an idea? Please open an issue:
**https://github.com/mitznsimz-cpu/DnD-Encounter-Tracker/issues**

Including your device, browser and the steps to reproduce is a big help. Please also quote the **version shown in the app header** — a cached older copy is the commonest cause of “it's broken” — and, if a control seems to do nothing at all, anything red in the browser console (F12).

## Acknowledgements

With thanks to the beta testers whose detailed reports and ideas have shaped this tool: Andi, Nigel, Adam, Sharron, [@Porky_Plays](https://instagram.com/Porky_Plays), [@chaosmistressuk](https://instagram.com/chaosmistressuk) and [@spookiigourd](https://instagram.com/spookiigourd).

## License

© 2026 MitzNSimz.

This software is released under the **[PolyForm Noncommercial License 1.0.0](https://github.com/mitznsimz-cpu/DnD-Encounter-Tracker/blob/main/LICENSE)**. In short, you’re free to use, share and modify it for any **non‑commercial** purpose — personal use, hobby games, study, and use by charitable, educational or other noncommercial organisations — provided the license and copyright notice travel with it. See the license for the exact terms, which govern.

**Commercial use** (anything with an anticipated commercial application) is **not** granted by this license. If you’d like to use the tracker commercially, please get in touch via [MitzNSimz.co.uk](https://mitznsimz.co.uk) to discuss a separate arrangement.

---

<p align="center">⚔ Made by <a href="https://mitznsimz.co.uk">MitzNSimz</a> — miniatures and tools for Dungeon Masters · ☕ <a href="https://ko-fi.com/mitznsimz">Support on Ko‑fi</a></p>
