#!/usr/bin/env python3
"""Keep the page's Content-Security-Policy in step with its own scripts (v1.144).

The policy only lets the page's two inline scripts run, named by their SHA-256
fingerprints. Any change to a script changes its fingerprint, so this must run
after every edit and after the live build (which changes one line of the
script): it rewrites the script-src list in place.

Usage: python3 tools/csp.py dev/index.html [index.html ...]
       python3 tools/csp.py --check dev/index.html   (exit 1 if out of step)
"""
import base64, hashlib, re, sys

META_RE = re.compile(r'(<meta http-equiv="Content-Security-Policy" content=")([^"]*)(">)')
SCRIPT_RE = re.compile(r'<script>(.*?)</script>', re.S)

def fingerprints(html):
    return ["'sha256-%s'" % base64.b64encode(hashlib.sha256(s.encode('utf-8')).digest()).decode()
            for s in SCRIPT_RE.findall(html)]

def apply(html):
    m = META_RE.search(html)
    if not m:
        raise SystemExit('no Content-Security-Policy meta tag found')
    hashes = ' '.join(fingerprints(html))
    policy = re.sub(r"script-src [^;]*", 'script-src ' + hashes, m.group(2))
    return html[:m.start(2)] + policy + html[m.end(2):]

def main(argv):
    check = '--check' in argv
    files = [a for a in argv if a != '--check']
    bad = 0
    for f in files:
        html = open(f, encoding='utf-8').read()
        new = apply(html)
        if check:
            if new != html:
                print('out of step:', f); bad = 1
            else:
                print('in step:', f)
        elif new != html:
            open(f, 'w', encoding='utf-8').write(new); print('updated:', f)
        else:
            print('already in step:', f)
    return bad

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
