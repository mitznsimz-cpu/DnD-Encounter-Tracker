"""Check 5etools homebrew files against 5etools' published homebrew schema.

A development check for the tracker's 🐉 5etools export (v1.148); the tracker
itself never needs it. The schema lives in TheGiddyLimit/5etools-utils:

    git clone --depth 1 https://github.com/TheGiddyLimit/5etools-utils.git
    python3 tools/check_5etools.py 5etools-utils/schema/brew export1.json export2.json ...

Needs the jsonschema package (pip install jsonschema). Prints VALID or INVALID
for each file, with the deepest error under each failure, and exits 1 if any
file is invalid.
"""
import json
import pathlib
import sys

from jsonschema import Draft202012Validator
from referencing import Registry, Resource


def main(argv):
    if len(argv) < 3:
        print(__doc__)
        return 2
    root = pathlib.Path(argv[1]).resolve()
    resources = []
    for f in root.rglob('*.json'):
        schema = json.loads(f.read_text(encoding='utf-8'))
        schema['$id'] = f.as_uri()          # the schema's $refs are relative file paths
        resources.append((schema['$id'], Resource.from_contents(schema)))
    validator = Draft202012Validator({'$ref': (root / 'homebrew.json').as_uri()},
                                     registry=Registry().with_resources(resources))

    def deepest(err, depth=0):
        if err.context and depth < 8:
            yield from deepest(max(err.context, key=lambda c: len(list(c.absolute_path))), depth + 1)
        else:
            yield err

    bad = 0
    for name in argv[2:]:
        data = json.loads(pathlib.Path(name).read_text(encoding='utf-8'))
        errors = sorted(validator.iter_errors(data), key=lambda e: list(e.absolute_path))
        print(('VALID   ' if not errors else 'INVALID ') + name)
        seen = set()
        for e in errors:
            for leaf in deepest(e):
                line = '/'.join(map(str, leaf.absolute_path)) + ': ' + leaf.message[:160]
                if line not in seen:
                    seen.add(line)
                    print('    ' + line)
        bad += bool(errors)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
