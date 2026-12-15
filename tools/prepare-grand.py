"""Builds the Grand soundfont from Accurate-Salamander 6.3 (CC-BY 4.0), velocity layer 10.

Usage: python -I tools/prepare-grand.py <folder with the raw FLACs and SFZ>
Needs ffmpeg and numpy. Writes public/samples/grand-1/ and src/audio/grand.json.
Files are cached forever by browsers, so bump VERSION whenever their contents change.

full:  stereo, whole recordings (about 162 MB once decoded)
small: mono, at most 9 seconds each (about 45 MB once decoded), for phones
"""
import json, os, re, shutil, subprocess, sys
import numpy as np

VERSION, LAYER, RATE, SMALL_SECONDS = 1, 10, 48000, 9
SFZ = 'Accurate-SalamanderGrandPiano_flat.Recommended.sfz'
NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B']
TARGET_DB = -32  # loudness of one note after gain, which leaves about 12 dB of headroom for chords

raw = sys.argv[1]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, 'public', 'samples', f'grand-{VERSION}')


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
    samples = samples[max(0, attack - 48):]
    samples[:48] *= np.linspace(0, 1, 48)[:, None]
    return samples


def shorten(samples):
    mono = samples.mean(1, keepdims=True)[:SMALL_SECONDS * RATE]
    if len(samples) > len(mono):
        fade = 3 * RATE
        mono[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
    return mono


# Each key's tuning (cents) and volume (dB) live in the SFZ, not in the audio.
tune, volume, cents = {}, {}, 0
for line in open(os.path.join(raw, SFZ), encoding='utf8', errors='replace'):
    if line.startswith('<group>'):
        match = re.search(r'tune=([+-]?\d+)', line)
        cents = int(match[1]) if match else 0
    match = re.match(r'<region> sample=.*?\d{3}_[A-G]#?\dv(\d\d)\.flac volume=([+-][\d.]+) lokey=(\d+) hikey=\3 ', line)
    if match and int(match[1]) == LAYER:
        tune[int(match[3])], volume[int(match[3])] = cents, float(match[2])
assert len(tune) == 88, f'expected 88 keys in the SFZ, found {len(tune)}'

shutil.rmtree(out, ignore_errors=True)
manifest = {'path': f'samples/grand-{VERSION}', 'variants': {}}
recordings = {}
for name in os.listdir(raw):
    match = re.match(rf'([A-G]s?)(\d)v{LAYER}\.flac$', name)
    if match:
        recordings[NAMES.index(match[1]) + 12 * (int(match[2]) + 1)] = trim(decode(os.path.join(raw, name)))
assert len(recordings) == 30

for variant, shape in (('full', lambda samples: samples), ('small', shorten)):
    folder = os.path.join(out, variant)
    os.makedirs(folder)
    files, loudness, frames = {}, [], 0
    for note, samples in sorted(recordings.items()):
        samples = shape(samples)
        path = os.path.join(folder, f'{note}.flac')
        encode(samples, path)
        files[note] = os.path.getsize(path)
        loudness.append(np.sqrt((samples[:RATE // 2] ** 2).mean()))
        frames += samples.size
    gain = TARGET_DB - 20 * np.log10(np.mean(loudness))
    manifest['variants'][variant] = {'bytes': files, 'gainDb': round(float(gain), 2)}
    print(f'{variant}: {sum(files.values()) / 1e6:.1f} MB to download, {frames * 4 / 1e6:.0f} MB decoded')

# note -> [recording it is played from, tuning in cents, volume in dB]
manifest['keys'] = {note: [min(recordings, key=lambda r: (abs(r - note), r)), tune[note], volume[note]]
                    for note in range(21, 109)}
with open(os.path.join(root, 'src', 'audio', 'grand.json'), 'w', newline='\n') as file:
    json.dump(manifest, file, separators=(',', ':'))
    file.write('\n')
