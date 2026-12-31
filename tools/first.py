"""Cuts the letters of the first words in index.html out of the page's own font, for src/first.woff2.   python3 tools/first.py      (fonttools, brotli)

These four kilobytes stand in the page itself, so the first words have their right letters and their right lines from the first moment on.
Whoever changes the words lets this run again."""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
WORDS = ['<b>1</b> dial', 'Turn the dial until the lamp is as bright as its ring.']
WEIGHTS = (300, 420)  # the number, everything else

page = (ROOT / 'index.html').read_text()
for w in WORDS:
    assert w in page, f'not in index.html: {w}'
letters = ''.join(sorted(set(''.join(WORDS).replace('<b>', '').replace('</b>', ''))))

font = TTFont(ROOT / 'node_modules/@fontsource-variable/recursive/files/recursive-latin-wght-normal.woff2')
axis = font['fvar'].axes[0]
instancer.instantiateVariableFont(font, {'wght': (WEIGHTS[0], max(WEIGHTS[0], min(WEIGHTS[1], axis.defaultValue)), WEIGHTS[1])}, inplace=True)
moves = font['gvar'].variations
font['gvar'].variations = {g: moves[g] if g in moves else [] for g in font.getGlyphOrder()}
o = subset.Options(hinting=False, notdef_outline=False, name_IDs=[0, 13, 14], layout_features=['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk', 'tnum'])
s = subset.Subsetter(o)
s.populate(text=letters)
s.subset(font)
font.flavor = 'woff2'
out = ROOT / 'src/first.woff2'
font.save(out)
print(f'{out.relative_to(ROOT)}: {out.stat().st_size} bytes for "{letters}"')
