#!/usr/bin/env python3
"""Build the User Guide PDF from the in-app guide (Help > User Guide).

Usage:  python3 tools/build_guide_pdf.py index.html MitzNSimz_Encounter_Tracker_User_Guide.pdf

Reads the guide from the *live* build (index.html), leaves out everything marked
.td-only (the Table Display, which shows on the dev build only) and the contents
list, and lays the rest out on A4 with ReportLab's built-in fonts. The version
comes from the build's About line. Needs: pip install reportlab beautifulsoup4
"""
import re
import sys
from bs4 import BeautifulSoup, NavigableString, Tag
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (HRFlowable, KeepTogether, ListFlowable, ListItem, Paragraph,
                                SimpleDocTemplate, Spacer, Table, TableStyle)

SRC, OUT = sys.argv[1], sys.argv[2]
html = open(SRC, encoding='utf-8').read()
m = re.search(r'MitzNSimz Encounter Tracker · (v[\d.]+)</p>', html)
VERSION = m.group(1) if m else '?'

BROWN = colors.HexColor('#7A5A1A')
DARK = colors.HexColor('#2B2418')
MUTED = colors.HexColor('#6B6252')
RULE = colors.HexColor('#C8B98F')
TIPBG = colors.HexColor('#F6F0E0')
WARNBG = colors.HexColor('#FBEDE6')

st = {
    'title': ParagraphStyle('title', fontName='Times-Bold', fontSize=28, leading=30, textColor=BROWN),
    'sub': ParagraphStyle('sub', fontName='Times-Roman', fontSize=12, leading=15, textColor=BROWN, spaceAfter=10),
    'part': ParagraphStyle('part', keepWithNext=1, fontName='Helvetica', fontSize=9, leading=12, textColor=DARK, spaceBefore=8, spaceAfter=6),
    'h2': ParagraphStyle('h2', keepWithNext=1, fontName='Times-Bold', fontSize=17, leading=20, textColor=BROWN, spaceBefore=12, spaceAfter=6),
    'h3': ParagraphStyle('h3', keepWithNext=1, fontName='Times-Bold', fontSize=12, leading=15, textColor=BROWN, spaceBefore=8, spaceAfter=3),
    'h4': ParagraphStyle('h4', keepWithNext=1, fontName='Times-Bold', fontSize=10.5, leading=13, textColor=DARK, spaceBefore=6, spaceAfter=2),
    'p': ParagraphStyle('p', fontName='Helvetica', fontSize=9, leading=12.6, textColor=DARK, spaceAfter=5, alignment=TA_LEFT),
    'li': ParagraphStyle('li', fontName='Helvetica', fontSize=9, leading=12.6, textColor=DARK),
    'td': ParagraphStyle('td', fontName='Helvetica', fontSize=8.5, leading=11, textColor=DARK),
    'th': ParagraphStyle('th', fontName='Helvetica-Bold', fontSize=8.5, leading=11, textColor=BROWN),
    'tip': ParagraphStyle('tip', fontName='Helvetica-Oblique', fontSize=9, leading=12.6, textColor=DARK),
    'sb': ParagraphStyle('sb', fontName='Times-Roman', fontSize=9.5, leading=12.5, textColor=DARK),
}

# Built-in fonts only cover Windows-1252, so swap the app's symbols for plain ones
# and drop the rest (emoji). Arrows in menu paths read as ">".
SWAP = {'▸': '>', '→': '>', '←': '<', '↔': '<>', '⇄': '<>', '✕': 'x', '✓': '', '✔': '', '★': '*', '☆': '*',
        '−': '-', '≥': '>=', '≤': '<=', '≈': '~', '\u2009': ' ', '\u202f': ' ', '\u00a0': ' ', '↺': '', '⏻': '',
        '▾': '', '▼': '', '▲': '', '◐': '', '⚠': '', '💡': ''}

def clean(t):
    t = ''.join(SWAP.get(ch, ch) for ch in t)
    out = []
    for ch in t:
        try:
            ch.encode('cp1252')
            out.append(ch)
        except UnicodeEncodeError:
            pass
    return re.sub(r'\(\s*\)', '', re.sub(r'[ \t]+', ' ', ''.join(out)))   # an emoji-only bracket, e.g. "Monster Groups (📦)"

def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def inline(node):
    """The node's contents as ReportLab paragraph markup."""
    parts = []
    for ch in node.children:
        if isinstance(ch, NavigableString):
            parts.append(esc(clean(str(ch))))
        elif isinstance(ch, Tag):
            if ch.name in ('svg', 'script', 'style'):
                continue
            if ch.name == 'br':
                parts.append('<br/>')
            elif ch.name in ('b', 'strong'):
                parts.append('<b>' + inline(ch) + '</b>')
            elif ch.name in ('i', 'em'):
                parts.append('<i>' + inline(ch) + '</i>')
            elif ch.name == 'code' or ch.name == 'kbd':
                parts.append('<font name="Courier" color="#7A5A1A">' + inline(ch) + '</font>')
            elif ch.name in ('ul', 'ol', 'table', 'div') and node.name in ('li', 'td', 'th'):
                parts.append(' ' + inline(ch) + ' ')
            else:
                parts.append(inline(ch))
    return ''.join(parts)

def para(node, style):
    txt = re.sub(r'\s+', ' ', inline(node)).strip()
    txt = re.sub(r'(<br/>\s*)+$', '', txt)
    return Paragraph(txt, style) if txt else None

def table(node):
    rows, header = [], False
    for tr in node.find_all('tr'):
        cells = tr.find_all(['td', 'th'], recursive=False)
        if not cells:
            continue
        is_head = all(c.name == 'th' for c in cells)
        header = header or (is_head and not rows)
        rows.append([para(c, st['th'] if c.name == 'th' else st['td']) or Paragraph('', st['td']) for c in cells])
    if not rows:
        return None
    n = max(len(r) for r in rows)
    rows = [r + [Paragraph('', st['td'])] * (n - len(r)) for r in rows]
    width = A4[0] - 36 * mm
    widths = {1: [width], 2: [width * .32, width * .68], 3: [width * .1, width * .3, width * .6],
              4: [width * .22, width * .2, width * .2, width * .38]}.get(n, [width / n] * n)
    t = Table(rows, colWidths=widths, repeatRows=1 if header else 0, hAlign='LEFT')
    style = [('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), 0.4, RULE),
             ('TOPPADDING', (0, 0), (-1, -1), 3), ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
             ('LEFTPADDING', (0, 0), (-1, -1), 4), ('RIGHTPADDING', (0, 0), (-1, -1), 4)]
    if header:
        style.append(('LINEBELOW', (0, 0), (-1, 0), 0.8, BROWN))
    t.setStyle(TableStyle(style))
    return t

def lst(node):
    items = []
    for li in node.find_all('li', recursive=False):
        p = para(li, st['li'])
        if p:
            items.append(ListItem(p, leftIndent=12))
    if not items:
        return None
    if node.name == 'ul':
        return ListFlowable(items, bulletType='bullet', start='•', bulletFontName='Helvetica', bulletFontSize=9,
                            leftIndent=14, spaceAfter=5)
    return ListFlowable(items, bulletType='1', bulletFontName='Helvetica', bulletFontSize=9, leftIndent=14, spaceAfter=5)

def boxed(flow, bg):
    t = Table([[flow]], colWidths=[A4[0] - 36 * mm], hAlign='LEFT')
    t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), bg), ('BOX', (0, 0), (-1, -1), 0.5, RULE),
                           ('LEFTPADDING', (0, 0), (-1, -1), 7), ('RIGHTPADDING', (0, 0), (-1, -1), 7),
                           ('TOPPADDING', (0, 0), (-1, -1), 5), ('BOTTOMPADDING', (0, 0), (-1, -1), 5)]))
    return t

story = [Paragraph('User Guide', st['title']), Paragraph(f'MitzNSimz Encounter Tracker · {VERSION}', st['sub'])]
soup = BeautifulSoup(html[html.index('<div class="guide-body" id="guideBody">'):], 'html.parser')
body = soup.find('div', id='guideBody')
for e in body.select('.td-only, .guide-toc, svg, script, style'):
    e.decompose()

def walk(container):
    for node in container.children:
        if not isinstance(node, Tag):
            if str(node).strip():
                p = Paragraph(esc(clean(str(node).strip())), st['p'])
                story.append(p)
            continue
        cls = node.get('class') or []
        name = node.name
        if name == 'p' and 'guide-part-banner' in cls:
            story.append(Spacer(1, 4))
            story.append(HRFlowable(width='100%', thickness=0.8, color=BROWN, spaceBefore=6, spaceAfter=3))
            p = para(node, st['part'])
            if p:
                story.append(p)
        elif name in ('h2', 'h3', 'h4'):
            p = para(node, st[name])
            if p:
                story.append(p)
        elif name == 'p':
            p = para(node, st['p'])
            if p:
                story.append(p)
        elif name in ('ul', 'ol'):
            f = lst(node)
            if f:
                story.append(f)
        elif name == 'table':
            f = table(node)
            if f:
                story.append(f)
                story.append(Spacer(1, 6))
        elif name == 'div' and ('tip' in cls or 'warn' in cls):
            p = para(node, st['tip'])
            if p:
                story.append(KeepTogether([boxed(p, WARNBG if 'warn' in cls else TIPBG), Spacer(1, 6)]))
        elif name == 'div' and 'guide-sb' in cls:
            lines = []
            for ch in node.children:
                if isinstance(ch, Tag) and ch.name in ('p', 'div'):
                    q = para(ch, st['sb'])
                    if q:
                        lines.append(q)
            if not lines:
                q = para(node, st['sb'])
                lines = [q] if q else []
            if lines:
                story.append(boxed(lines, TIPBG))
                story.append(Spacer(1, 6))
        elif name == 'hr':
            story.append(HRFlowable(width='100%', thickness=0.5, color=RULE, spaceBefore=4, spaceAfter=4))
        elif name in ('div', 'section', 'span'):
            walk(node)
        elif name == 'br':
            continue
        else:
            p = para(node, st['p'])
            if p:
                story.append(p)

walk(body)

def page(canvas, doc):
    canvas.saveState()
    canvas.setFont('Helvetica', 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(18 * mm, 10 * mm, f'MitzNSimz Encounter Tracker · User Guide · {VERSION}')
    canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, str(doc.page))
    canvas.restoreState()

doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm,
                        title=f'MitzNSimz Encounter Tracker — User Guide {VERSION}', author='MitzNSimz')
doc.build(story, onFirstPage=page, onLaterPages=page)
print(f'{OUT}: User Guide {VERSION}')
