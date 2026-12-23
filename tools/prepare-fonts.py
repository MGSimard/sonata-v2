"""Cuts the three typefaces down to the weights, sizes and features Sonata uses, and splits each in two.

Usage: python tools/prepare-fonts.py
Needs fonttools and brotli. Downloads missing originals to assets/fonts/ from pinned versions and checks them.
Writes public/fonts/<name>-core.woff2 and <name>-extended.woff2, and their unicode-range lines in src/fonts.css.

core:     all of LATIN, whether or not anything shows it yet, so new text never needs the fonts cut again. index.html preloads it.
extended: every other alphabet the typeface covers, such as Polish, Czech or Cyrillic. Loads only when a page shows one.
"""
import hashlib, io, os, re, sys, urllib.request
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
originals, fonts, css = (os.path.join(root, *path) for path in (('assets', 'fonts'), ('public', 'fonts'), ('src', 'fonts.css')))
GOOGLE = 'https://raw.githubusercontent.com/google/fonts/'

# The subsets Google serves. LATIN is every letter of Western Europe, all digits, the whole keyboard and typographic punctuation.
LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'
VIETNAMESE = 'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB'


FONTS = {
    'newsreader': {
        'source': ('991ce1de6075188e6b8977a5aa9fcd3610a4e946/ofl/newsreader/Newsreader%5Bopsz%2Cwght%5D.ttf',
                   '8a08d13f8a6c0d51be379a60af84f945f65369a67e509ee3c3bdcc421254d7c1'),
        'covers': ', '.join((LATIN, LATIN_EXT, VIETNAMESE)),
        # The optical size follows the text size, and that follows the browser's, which goes down to 9px: 1.125rem is then 10px.
        'axes': {'wght': 300, 'opsz': (10, 18, 72)},
        # Browsers drop ligatures from text with letter spacing, and all of it has some.
        'features': ['kern', 'mark', 'mkmk', 'rvrn'],
    },
    'figtree': {
        'source': ('7888febb355d9e2c2c4aa357d20734e383f2198f/ofl/figtree/Figtree%5Bwght%5D.ttf',
                   '26ad3db9b31ff7dde67a91ff515d022d2f495cd506590699cf264f0bfe6fb714'),
        'covers': ', '.join((LATIN, LATIN_EXT)),
        'axes': {'wght': (300, 500)},
        # Browsers use the last three on their own around a fraction slash, as in 1⁄2.
        'features': ['kern', 'mark', 'mkmk', 'ccmp', 'rvrn', 'tnum', 'frac', 'numr', 'dnom'],
    },
    'fira-code': {
        'source': ('30485dad1f47216a16c95042e455d0a3105e031c/ofl/firacode/FiraCode%5Bwght%5D.ttf',
                   '9335b082b3c7850d98a64b584f3417f65355f3471278bb5eeb8c6c0e8657aeeb'),
        'covers': 'U+0000-10FFFF',
        'axes': {'wght': (300, 400)},
        # Without its coding ligatures, which no Sheet or number triggers. They would add 10 KB to the core.
        'features': ['zero', 'mark', 'mkmk', 'frac', 'numr', 'dnom'],
    },
}


def original(name, path, sha256):
    file = os.path.join(originals, f'{name}.ttf')
    if not os.path.exists(file):
        os.makedirs(originals, exist_ok=True)
        with urllib.request.urlopen(GOOGLE + path) as response, open(file, 'wb') as out:
            out.write(response.read())
    with open(file, 'rb') as saved:
        data = saved.read()
    if hashlib.sha256(data).hexdigest() != sha256:
        sys.exit(f'{file} is not the pinned version.')
    return data


def in_ranges(ranges):
    codes = set()
    for part in ranges.split(', '):
        low, _, high = part[2:].partition('-')
        codes.update(range(int(low, 16), int(high or low, 16) + 1))
    return codes


def as_ranges(codes, gap=0, avoid=frozenset()):
    """A gap lets a range span that many characters the font lacks, for a shorter list. They still fall through to the next font."""
    runs = []
    for code in sorted(codes):
        if runs and code - runs[-1][1] <= gap + 1 and avoid.isdisjoint(range(runs[-1][1] + 1, code)):
            runs[-1][1] = code
        else:
            runs.append([code, code])
    return ', '.join(f'U+{low:04X}' + (f'-{high:04X}' if high > low else '') for low, high in runs)


# Browsers size text fields by these. Cutting would recalculate them from the characters left, so they stay the original's.
WHOLE_FONT = {
    'OS/2': ('xAvgCharWidth',),
    'hhea': ('advanceWidthMax', 'minLeftSideBearing', 'minRightSideBearing', 'xMaxExtent'),
    'head': ('xMin', 'yMin', 'xMax', 'yMax'),
}


def cut(data, codes, axes, features):
    font = TTFont(io.BytesIO(data), recalcTimestamp=False)
    whole = {(table, field): getattr(font[table], field) for table, fields in WHOLE_FONT.items() for field in fields}
    options = Options()
    options.layout_features = features
    options.name_IDs = [0, 1, 2]
    options.notdef_outline = False
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=codes)
    subsetter.subset(font)
    # The originals don't mark overlapping outlines, and marking them would make some browsers smooth them differently.
    font = instancer.instantiateVariableFont(font, axes, overlap=instancer.OverlapMode.KEEP_AND_DONT_SET_FLAGS)
    cut_font = io.BytesIO()
    font.save(cut_font)
    # Saving is what recalculates them, so they go back in a second pass that doesn't.
    font = TTFont(cut_font, recalcBBoxes=False, recalcTimestamp=False)
    for (table, field), value in whole.items():
        setattr(font[table], field, value)
    font.flavor = 'woff2'
    out = io.BytesIO()
    font.save(out)
    return out.getvalue()


with open(css, encoding='utf-8') as file:
    rules = file.read()
for name, font in FONTS.items():
    data = original(name, *font['source'])
    covered = {code for code in TTFont(io.BytesIO(data)).getBestCmap() if code >= 0x20} & in_ranges(font['covers'])
    core = in_ranges(LATIN) & covered
    extended = covered - core
    for part, codes, ranges in (('core', core, as_ranges(core, 16, covered - core)),
                                ('extended', extended, as_ranges(extended, 16, core))):
        file_name = f'{name}-{part}.woff2'
        cut_font = cut(data, codes, font['axes'], font['features'])
        with open(os.path.join(fonts, file_name), 'wb') as out:
            out.write(cut_font)
        rules, changed = re.subn(rf'({re.escape(file_name)}"\) format\("woff2"\);\n  unicode-range: )[^;]*', lambda match: match[1] + ranges, rules)
        if changed != 1:
            sys.exit(f'src/fonts.css has no rule with a unicode-range for {file_name}.')
        print(f'{file_name:28}{len(cut_font):8,} bytes {len(codes):5} characters')
with open(css, 'w', encoding='utf-8', newline='\n') as file:
    file.write(rules)
