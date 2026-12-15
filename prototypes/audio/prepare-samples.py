"""PROTOTYPE - throwaway. Trims raw Salamander FLACs to the attack and writes a manifest.
Usage: python -I prepare-samples.py <folder with original/ and accurate/>
Raw files: github.com/sfzinstruments/SalamanderGrandPiano (CC-BY 3.0) and
Accurate-Salamander 6.3 on archive.org (CC-BY 4.0), layers 8, 10 and 12."""
import sys, os, re, json, subprocess, numpy as np
raw = sys.argv[1]; here = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(here, 'samples')
NAMES = ['C','Cs','D','Ds','E','F','Fs','G','Gs','A','As','B']
midi = lambda n: NAMES.index(n[:-1]) + 12 * (int(n[-1]) + 1)
def decode(p):
    b = subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','2','-ar','48000','-'],capture_output=True,check=True).stdout
    return np.frombuffer(b, np.float32).reshape(-1, 2).copy()
# per-key tuning (cents) and volume (dB) live in the SFZ, not in the audio
sfz = open(os.path.join(raw,'accurate','Accurate-SalamanderGrandPiano_flat.Recommended.sfz'), encoding='utf8', errors='replace').read()
tune, vol, cur = {}, {}, 0
for line in sfz.splitlines():
    if line.startswith('<group>'):
        m = re.search(r'tune=([+-]?\d+)', line); cur = int(m[1]) if m else 0
    m = re.match(r'<region> sample=.*?\d{3}_[A-G]#?\dv(\d\d)\.flac volume=([+-][\d.]+) lokey=(\d+) hikey=\3 ', line)
    if m: tune.setdefault(int(m[3]), cur); vol[(int(m[3]), int(m[1]))] = float(m[2])
sets = []
for src in ('original', 'accurate'):
    for layer in (8, 10, 12):
        d = os.path.join(out, f'{src}-{layer}'); os.makedirs(d, exist_ok=True)
        before, after, frames, size, rms, notes = [], [], 0, 0, [], []
        for f in sorted(os.listdir(os.path.join(raw, src))):
            m = re.match(rf'([A-G]s?\d)v{layer}\.flac$', f)
            if not m: continue
            a = decode(os.path.join(raw, src, f)); mono = np.abs(a).max(1); pk = mono[:24000].max()
            aud = int(np.argmax(mono > pk * 0.1))                    # audible: -20 dB below peak
            on = int(np.argmax(mono > pk * 0.0316))                  # attack begins: -30 dB
            cut = max(0, on - 48); a = a[cut:]; a[:48] *= np.linspace(0, 1, 48)[:, None]
            before.append(aud / 48); after.append((aud - cut) / 48); frames += len(a)
            rms.append(np.sqrt((a[:24000] ** 2).mean())); k = midi(m[1]); notes.append(k)
            p = os.path.join(d, f'{k}.flac')
            subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ac','2','-ar','48000','-i','-','-af','aresample=osf=s16:dither_method=triangular','-sample_fmt','s16','-compression_level','12',p],input=a.astype(np.float32).tobytes(),check=True)
            size += os.path.getsize(p)
        keys = {k: [tune.get(k, 0), vol.get((k, layer), 0)] if src == 'accurate' else [0, 0] for k in range(21, 109)}
        s = dict(id=f'{src}-{layer}', notes=sorted(notes), keys=keys, loudnessDb=round(float(20*np.log10(np.mean(rms))), 2))
        sets.append(s)
        print(f"{s['id']:12} n={len(notes)} audible after: before trim median {np.median(before):.1f} max {max(before):.1f} ms | after trim median {np.median(after):.1f} max {max(after):.1f} ms | {size/1e6:.1f} MB FLAC | {frames*8/1e6:.0f} MB decoded | loudness {s['loudnessDb']} dB")
json.dump(sets, open(os.path.join(out, 'manifest.json'), 'w'))
