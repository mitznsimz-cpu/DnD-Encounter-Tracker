#!/usr/bin/env python3
"""Build the one-page Table Card PDF.

Usage:  python3 tools/build_table_card_pdf.py index.html MitzNSimz_Encounter_Tracker_Table_Card.pdf

The card's words live in this file; the version comes from the build's About
line. Keep it to one A4 page: the script stops if it runs onto a second.
Needs: pip install reportlab
"""
import re
import sys
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, ListFlowable, ListItem, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

SRC, OUT = sys.argv[1], sys.argv[2]
m = re.search(r'MitzNSimz Encounter Tracker · (v[\d.]+)</p>', open(SRC, encoding='utf-8').read())
VERSION = m.group(1) if m else '?'

BROWN = colors.HexColor('#7A5A1A')
DARK = colors.HexColor('#1E1A12')
RULE = colors.HexColor('#D9CFB4')
LABELBG = colors.HexColor('#F7F2E4')

S = {
    'title': ParagraphStyle('title', fontName='Times-Bold', fontSize=20, leading=23, textColor=BROWN, alignment=TA_CENTER),
    'sub': ParagraphStyle('sub', fontName='Times-Italic', fontSize=10, leading=13, textColor=BROWN, alignment=TA_CENTER, spaceAfter=6),
    'h': ParagraphStyle('h', fontName='Times-Bold', fontSize=12.5, leading=15, textColor=BROWN, spaceBefore=5, spaceAfter=2.5),
    'k': ParagraphStyle('k', fontName='Times-Bold', fontSize=8.7, leading=10.6, textColor=DARK),
    'v': ParagraphStyle('v', fontName='Times-Roman', fontSize=8.7, leading=10.6, textColor=DARK),
    'b': ParagraphStyle('b', fontName='Times-Roman', fontSize=8.8, leading=11, textColor=DARK),
    'foot': ParagraphStyle('foot', fontName='Times-Italic', fontSize=8.5, leading=11, textColor=DARK, spaceBefore=4),
}

SECTIONS = [
    ('Setting up', [
        ('1. Load your party', 'Party &amp; XP &gt; Parties &gt; Add to Encounter (save it once with Save Party). Levels, AC, HP and passives come with it.'),
        ('2. Add the monsters', 'Monster DB &gt; search &gt; set a quantity &gt; Add. Several of one creature collapse into a single group.'),
        ('3. Roll initiative', "Roll Init &gt; roll everyone, or roll monsters and type in players' rolls. Sort &amp; start."),
        ('4. Go', 'Next Turn (or press N). The banner shows who is up and who is next.'),
    ]),
    ('During the fight', [
        ('Damage / heal', 'Type a number, then DMG or HEAL (in the box: Enter = damage, H = heal). Temp HP absorbs first.'),
        ('Damage type', 'Optional. Only on creatures with resistances, immunities or vulnerabilities: tap Type, pick, then DMG. Lasts one hit.'),
        ('Several at once', 'Tick the checkboxes. Fireball: the ones who failed &gt; DMG All, then the ones who saved &gt; ½ DMG.'),
        ('Conditions', 'Conditions &gt; pick &gt; set rounds and whether it ends at the start or end of their turn. It expires itself.'),
        ('Concentration', 'Mark the caster; damage brings up the save with the right DC. Two parts of one hit = one save.'),
        ('Death saves', 'Automatic for players at 0 HP. A monster with death saves goes Down at 0 HP and falls on its third failed save; switch on DS for any other.'),
        ('Bosses', "The crown on a monster's card marks a boss. Legendary actions or death saves count until you unmark it."),
        ('Reinforcements', '+1 on a card adds another on the same initiative, straight after it (a pudding that splits). Anyone added mid-fight shows NEW until its turn ends.'),
        ('Find anyone', 'Click the name in the banner for the active card; the list button beside Next Turn jumps to anyone.'),
        ('Tidy the list', 'Press H to hide defeated creatures. Press again to show them.'),
        ('Absent player', 'The person button on their card — skipped in turn order, still counts for XP.'),
        ('Quick note', 'Press L (or Notes), type, Enter: logged with whose turn it is.'),
        ('Mistake', 'Ctrl/Cmd+Z. Undo goes back 20 steps, including clearing the encounter.'),
    ]),
    ('Ending the session', [
        ('Award XP', 'Party &amp; XP shows raw, adjusted and per-player XP for what was defeated.'),
        ('Keep the log', 'Runs all session, a divider per fight. Export as text, Markdown or JSON, or copy the AI recap prompt.'),
        ('Save for later', 'Encounters &gt; Save Current Encounter. To move a fight to another device: More &gt; Quick Save (a file).'),
        ('Back up', 'More &gt; Full Backup — custom monsters, spells, parties, encounters and mini photos in one file.'),
    ]),
    ('Keyboard', [
        ('N', 'Next turn'), ('H', 'Hide / show defeated'), ('S', "Active creature's stat block"), ('/', 'Search the Monster DB'),
        ('L', 'Quick notes'), ('Space', 'Pause / resume the turn timer'), ('Ctrl/Cmd + Z', 'Undo'), ('Esc', 'Close popover or dialog'),
    ]),
]
REMEMBER = [
    "Everything is stored in this browser only — there is no sync. Export a Full Backup before changing device or clearing data. Safari can clear a site's data after a week unused unless it's on your Home Screen.",
    'Agree to the online notice once (or Refresh Monster DB) to download the monster library; after that it runs offline.',
    'Undo does not rewind the combat log — export a session summary first if you need the record.',
    'Parsed stat blocks are a starting point: check AC, HP, attacks and recharge text before saving.',
]

W = A4[0] - 30 * mm
story = [Paragraph('MitzNSimz Encounter Tracker', S['title']),
         Paragraph(f'Table Card · the one page you need beside the dice · {VERSION}', S['sub'])]
for title, rows in SECTIONS:
    story.append(Paragraph(title, S['h']))
    t = Table([[Paragraph(k, S['k']), Paragraph(v, S['v'])] for k, v in rows], colWidths=[W * .27, W * .73], hAlign='LEFT')
    t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('BACKGROUND', (0, 0), (0, -1), LABELBG),
                           ('LINEBELOW', (0, 0), (-1, -1), 0.4, RULE), ('LINEABOVE', (0, 0), (-1, 0), 0.4, RULE),
                           ('TOPPADDING', (0, 0), (-1, -1), 2.2), ('BOTTOMPADDING', (0, 0), (-1, -1), 2.2),
                           ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5)]))
    story.append(t)
story.append(Paragraph('Worth remembering', S['h']))
story.append(ListFlowable([ListItem(Paragraph(x, S['b']), leftIndent=10) for x in REMEMBER], bulletType='bullet', start='•',
                          bulletFontName='Times-Roman', bulletFontSize=9, leftIndent=10))
story.append(Spacer(1, 4))
story.append(HRFlowable(width='100%', thickness=0.6, color=BROWN, spaceBefore=2, spaceAfter=2))
story.append(Paragraph('Full detail lives in the User Guide (Help &gt; User Guide in the app). MitzNSimz — Miniatures and tools for Dungeon Masters.', S['foot']))

pages = []
doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm, topMargin=11 * mm, bottomMargin=9 * mm,
                        title=f'MitzNSimz Encounter Tracker — Table Card {VERSION}', author='MitzNSimz')
doc.build(story, onLaterPages=lambda c, d: pages.append(d.page))
if pages:
    sys.exit(f'{OUT}: the card ran onto {1 + len(pages)} pages — trim it to one.')
print(f'{OUT}: Table Card {VERSION}, one page')
