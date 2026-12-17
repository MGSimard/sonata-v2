"""Builds the Bright, Mellow and Felt soundfonts. prepare-grand.py builds Grand, which these are levelled against.

Usage: python -I tools/prepare-soundfonts.py [bright] [mellow] [felt]
Needs ffmpeg and numpy. Downloads missing recordings to assets/soundfonts/source/ from pinned versions and checks them.
Writes public/samples/<name>-<VERSION>/ and src/audio/<name>.json.
Files are cached forever by browsers, so bump VERSION whenever their contents change.

full:  stereo, up to 20 seconds each (13 for Bright)
small: mono, up to 9 seconds each, for phones
"""
import hashlib, io, json, os, re, shutil, subprocess, sys, urllib.parse, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np

VERSION, RATE, SMALL_SECONDS = 1, 48000, 9
NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B']
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
samples_dir, audio_dir = os.path.join(root, 'public', 'samples'), os.path.join(root, 'src', 'audio')

VCSL = 'https://raw.githubusercontent.com/sgossner/VCSL/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/Chordophones/Zithers/Grand%20Piano%2C%20Steinway%20B/NoSus/'
FELT = 'https://huggingface.co/datasets/cueharbor/starter-instruments/resolve/0b2c26e132a14c4e593201b4e6705483f7d1eb89/felt-piano/samples/'
NOCT = ('https://archive.org/download/httpswww.ir.isas.jaxa.jpcyamauchaccuratesalamander/'
        'NoctSalamanderGrandPianoV6.3_48khz24bit_flac.zip')
NOCT_SFZ = 'sfz_live/Noct-SalamanderGrandPiano_treble2.0db.Recommended.sfz'

STEINWAY = range(22, 105, 2)
SALAMANDER = range(21, 109, 3)
# Noct's velocity layer for Mellow, of 16. Lower layers are played more gently: less hammer, darker.
MELLOW_LAYER = 3


def name(note, sharp):
    return NAMES[note % 12].replace('s', sharp), note // 12 - 1


def steinway_file(note):
    letter, octave = name(note, '#')
    return f'JHPiano_NoSus_Close_{letter}{octave}_vl4_rr1.wav'


def noct_file(note):
    letter, octave = name(note, '#')
    return f'{note:03}_{letter}{octave}v{MELLOW_LAYER:02}.flac'


def felt_file(note):
    letter, octave = name(note, 's')
    return f'{letter}{octave}_{note:03}_v2_rr1.wav'


# sha256 covers every recording used, in note order.
SOURCES = {
    'bright': {'notes': STEINWAY, 'file': steinway_file, 'url': VCSL, 'seconds': 13, 'sha256': '62e70ad63230f82c75a2d0071e873e4156437ebb517264341ef22ee11038d5a8'},
    'mellow': {'notes': SALAMANDER, 'file': noct_file, 'zip': NOCT, 'seconds': 20, 'sha256': '995aaa698a60f8e0cb38ba216b9b6189a5115de9731be21daf63d9104675e11c'},
    'felt': {'notes': SALAMANDER, 'file': felt_file, 'url': FELT, 'seconds': 20, 'sha256': 'b90d49d7803529be7038317017b8eedec5725b2983f045dde3a1dd2f09450a6b'},
}


CREDITS = {
    'bright': '''Steinway B (close microphones, no pedal, layer 4) from the Versilian Community Sample Library (https://github.com/sgossner/VCSL), CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/).
Trimmed, shortened, levelled, retuned where needed and converted for Sonata.
''',
    'mellow': f'''Noct-Salamander Grand Piano 6.3, layer {MELLOW_LAYER}, by Chisato Yamauchi (https://www.ir.isas.jaxa.jp/~cyamauch/AccurateSalamander/), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
Based on the Salamander Grand Piano by Alexander Holm, CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).
Trimmed, shortened, levelled and converted for Sonata.
''',
    'felt': '''Fuchs & Möhr Felt Piano by Tom Guder (https://www.polyphone.io/en/soundfonts/pianos/683-fuchs-mohr-felt-piano), public domain.
Every third key, trimmed, shortened, levelled, retuned where needed and converted for Sonata.
''',
}


class RemoteFile(io.RawIOBase):
    """Reads parts of a file on the web, to take a few recordings out of an 850 MB zip."""

    def __init__(self, url):
        with self.ask(url, 0, 0) as response:
            self.url, self.size = response.url, int(response.headers['Content-Range'].split('/')[1])
        self.position = 0

    def ask(self, url, start, end):
        return urllib.request.urlopen(urllib.request.Request(url, headers={'Range': f'bytes={start}-{end}'}), timeout=90)

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=0):
        self.position = offset + (0, self.position, self.size)[whence]
        return self.position

    def readinto(self, buffer):
        if self.position >= self.size:
            return 0
        with self.ask(self.url, self.position, min(self.size, self.position + len(buffer)) - 1) as response:
            data = response.read()
        buffer[:len(data)] = data
        self.position += len(data)
        return len(data)


def save(path, data):
    """Writes in one step, so an interrupted run never leaves half a file."""
    with open(path + '.part', 'wb') as file:
        file.write(data)
    os.replace(path + '.part', path)


def fetch(soundfont, source, folder):
    os.makedirs(folder, exist_ok=True)
    missing = [f for f in map(source['file'], source['notes']) if not os.path.exists(os.path.join(folder, f))]
    if 'url' in source:
        def download(file):
            with urllib.request.urlopen(source['url'] + urllib.parse.quote(file), timeout=90) as response:
                save(os.path.join(folder, file), response.read())
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(download, missing))
    else:
        sfz = os.path.basename(NOCT_SFZ)
        missing += [] if os.path.exists(os.path.join(folder, sfz)) else [sfz]
        if missing:
            with zipfile.ZipFile(io.BufferedReader(RemoteFile(source['zip']), 1 << 16)) as archive:
                for entry in archive.namelist():
                    if os.path.basename(entry) in missing and (not entry.endswith('.sfz') or entry.endswith(NOCT_SFZ)):
                        save(os.path.join(folder, os.path.basename(entry)), archive.read(entry))
    digest = hashlib.sha256()
    for note in source['notes']:
        with open(os.path.join(folder, source['file'](note)), 'rb') as file:
            digest.update(file.read())
    if digest.hexdigest() != source['sha256']:
        sys.exit(f'{soundfont}: the recordings in {folder} are not the expected ones ({digest.hexdigest()})')


def decode(path):
    args = ['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-']
    data = subprocess.run(args, capture_output=True, check=True).stdout
    return np.frombuffer(data, np.float32).reshape(-1, 2).copy()


def encode(samples, path):
    args = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(samples.shape[1]), '-ar', str(RATE), '-i', '-',
            '-af', 'aresample=osf=s16:dither_method=triangular', '-sample_fmt', 's16', '-compression_level', '12', path]
    subprocess.run(args, input=samples.astype(np.float32).tobytes(), check=True)


def trim(samples):
    """Cuts the near-silence before the hammer strike, leaving a 1 ms fade in."""
    level = np.abs(samples).max(1)
    attack = int(np.argmax(level > level[:RATE // 2].max() * 10 ** (-30 / 20)))
    samples = samples[max(0, attack - 48):].copy()
    samples[:48] *= np.linspace(0, 1, 48)[:, None]
    return samples


def shorten(samples, seconds):
    """Ends a recording once it is 66 dB below its attack, and by `seconds` at the latest."""
    blocks = np.abs(samples[:len(samples) // 4800 * 4800]).reshape(-1, 4800, 2).max((1, 2))
    audible = (np.nonzero(blocks > blocks.max() * 10 ** (-66 / 20))[0][-1] + 1) * 4800
    end = min(len(samples), int(audible), seconds * RATE)
    if end == len(samples):
        return samples
    samples = samples[:end].copy()
    fade = min(3 * RATE, end // 3)
    samples[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
    return samples


def loudness(samples):
    """Loudness of the first half second in dB, weighted for hearing (K-weighting)."""
    size = RATE // 2
    samples = np.pad(samples[:size], ((0, max(0, size - len(samples))), (0, 0)))
    squared = np.fft.rfftfreq(size, 1 / RATE) ** 2
    weight = (squared / (squared + 38 ** 2)) ** 2 * (1 + (10 ** .4 - 1) * (squared / (squared + 1680 ** 2)) ** 2)
    power = (np.abs(np.fft.rfft(samples, axis=0)) ** 2).mean(1)
    return 10 * np.log10((power * weight).sum() * 2 / size ** 2 + 1e-15)


def mistuning(samples, note):
    """Cents away from equal temperament, from the first partials. Strings sound their partials a little sharp."""
    samples = samples[RATE // 10:RATE // 10 + RATE * 2].mean(1)
    size, expected = 2 ** 19, 440 * 2 ** ((note - 69) / 12)
    spectrum, step = np.abs(np.fft.rfft(samples * np.hanning(len(samples)), size)), RATE / size
    partials = []
    for k in range(1, 9):
        centre = expected * k * np.sqrt(1 + k * k * (3e-4 if note < 60 else 4e-4))
        if centre > 9000:
            break
        low, high = int(centre * .97 / step), int(centre * 1.035 / step)
        peak = low + int(np.argmax(spectrum[low:high]))
        if peak not in (low, high - 1):
            partials.append((k, peak * step, spectrum[peak]))
    if not partials:
        return None
    loudest = max(strength for _, _, strength in partials)
    clear = [p for p in partials if p[2] > loudest * .02]
    if note >= 72 or len(clear) < 2:
        k, frequency, _ = (partials if note >= 72 else clear)[0]
        return 1200 * np.log2(frequency / (1 if note >= 72 else k) / expected)
    k = np.array([p[0] for p in clear], float)
    squares = np.array([(p[1] / p[0]) ** 2 for p in clear])
    weight = np.sqrt([p[2] for p in clear])
    terms = np.stack([np.ones_like(k), k * k], 1)
    for _ in range(4):  # fit, then trust the partials that disagree less
        fit = np.linalg.lstsq(terms * weight[:, None], squares * weight, rcond=None)[0]
        error = np.abs(squares - terms @ fit)
        weight = weight / (1 + (error / (np.median(error) + 1e-9) / 3) ** 2)
    return 1200 * np.log2(np.sqrt(abs(fit[0])) / expected)


def smooth(values, degree):
    """A curve through per-note values that ignores outliers."""
    notes, y = np.array(list(values), float), np.array(list(values.values()), float)
    weight = np.ones_like(y)
    for _ in range(8):
        curve = np.polyfit((notes - 64) / 44, y, degree, w=weight)
        error = y - np.polyval(curve, (notes - 64) / 44)
        weight = 1 / (1 + (error / (np.median(np.abs(error)) * 1.5 + .3)) ** 2)
    return lambda note: float(np.polyval(curve, (note - 64) / 44))


def corrections(recordings):
    """Cents to correct each recording by. Errors under 4 cents are within what `mistuning` can tell."""
    measured = {note: mistuning(samples, note) for note, samples in recordings.items() if note <= 96}
    measured = {note: cents for note, cents in measured.items() if cents is not None and abs(cents) < 60}
    stretch = smooth(measured, 3)
    errors = {note: cents - stretch(note) for note, cents in measured.items()}
    return {note: round(-error, 1) if abs(error) > 4 else 0 for note, error in errors.items()}


def published_tuning(path):
    """Noct's tuning of each key, in cents."""
    tuning, cents = {}, 0
    for line in open(path, encoding='utf8', errors='replace'):
        if line.startswith('<group>'):
            match = re.search(r'tune=([+-]?\d+)', line)
            cents = int(match[1]) if match else 0
        match = re.match(r'<region> sample=.*v' + f'{MELLOW_LAYER:02}' + r'\.flac .*?lokey=(\d+) ', line)
        if match:
            tuning[int(match[1])] = cents
    assert len(tuning) == 88, f'expected 88 keys in the SFZ, found {len(tuning)}'
    return tuning


def grand_loudness():
    """How loud Grand plays each key, smoothed."""
    with open(os.path.join(audio_dir, 'grand.json')) as file:
        grand = json.load(file)
    full = grand['variants']['full']
    levels = {}
    for note in map(int, full['bytes']):
        recording = trim(decode(os.path.join(root, 'public', grand['path'], 'full', f'{note}.flac')))
        levels[note] = loudness(recording * 10 ** ((full['gainDb'] + grand['keys'][str(note)][2]) / 20))
    return smooth(levels, 4)


def build(soundfont, source, target):
    folder = os.path.join(root, 'assets', 'soundfonts', 'source', soundfont)
    fetch(soundfont, source, folder)
    recordings = {note: trim(decode(os.path.join(folder, source['file'](note)))) for note in source['notes']}
    levels = {note: loudness(samples) for note, samples in recordings.items()}
    nearest = {key: min(recordings, key=lambda note: (abs(note - key), note)) for key in range(21, 109)}
    if soundfont == 'mellow':
        tuning = published_tuning(os.path.join(folder, os.path.basename(NOCT_SFZ)))
    else:
        corrected = corrections(recordings)
        tuning = {key: corrected.get(note, 0) for key, note in nearest.items()}

    path = f'samples/{soundfont}-{VERSION}'
    out = os.path.join(root, 'public', path)
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    with open(os.path.join(out, 'CREDITS.txt'), 'w', encoding='utf8', newline='\n') as file:
        file.write(CREDITS[soundfont])
    variants = {}
    for variant in ('full', 'small'):
        os.makedirs(os.path.join(out, variant))
        sizes, frames, quieter = {}, 0, []
        for note, samples in recordings.items():
            if variant == 'full':
                samples = recordings[note] = shorten(samples, source['seconds'])
            else:
                samples = shorten(samples, SMALL_SECONDS).mean(1, keepdims=True)
                quieter.append(levels[note] - loudness(samples))
            file = os.path.join(out, variant, f'{note}.flac')
            encode(samples, file)
            sizes[note] = os.path.getsize(file)
            frames += samples.size
        # Mixing two microphones down to one loses some level, which the phone set gets back here.
        variants[variant] = {'bytes': sizes, 'gainDb': round(float(np.mean(quieter)), 2) if quieter else 0}
        print(f'{soundfont} {variant}: {sum(sizes.values()) / 1e6:.1f} MB to download, {frames * 4 / 1e6:.0f} MB decoded')

    # note -> [recording it is played from, tuning in cents, volume in dB]
    keys = {key: [note, tuning[key], round(target(key) - levels[note], 2)] for key, note in nearest.items()}
    with open(os.path.join(audio_dir, f'{soundfont}.json'), 'w', newline='\n') as file:
        json.dump({'path': path, 'variants': variants, 'keys': keys}, file, separators=(',', ':'))
        file.write('\n')


target = grand_loudness()
for soundfont in sys.argv[1:] or SOURCES:
    build(soundfont, SOURCES[soundfont], target)
