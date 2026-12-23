# Cuts the car recordings in client/sounds out of three CC0 packs by craigsmith on freesound.org (37695, 37696, 37728).
# Usage: python tools/cut-sounds.py <folder holding the unpacked packs>. Needs numpy, scipy and soundfile.
import glob, os, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, resample_poly

SRC, OUT, RATE = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'client', 'sounds'), 32000

def read(i, a, b):
    path = glob.glob(os.path.join(SRC, '**', i + '__*.wav'), recursive=True)[0]
    r = sf.info(path).samplerate
    x, _ = sf.read(path, start=int(a * r), stop=int(b * r), always_2d=True)
    return resample_poly(x.mean(1), RATE, r)

def band(x, lo, hi):
    return sosfiltfilt(butter(2, [lo, hi], 'bandpass', fs=RATE, output='sos'), x)

def save(name, x):
    sf.write(os.path.join(OUT, name + '.ogg'), x.astype('float32'), RATE, format='OGG', subtype='VORBIS')
    print(f'{name:9} {len(x) / RATE:5.2f}s  peak {np.abs(x).max():.2f}  rms {np.sqrt((x ** 2).mean()):.3f}')

def shot(name, i, a, b, fade, lo=30):  # one hit: starts at once, dies away at the end
    x = band(read(i, a, b), lo, 14000); n = int(fade * RATE); k = int(0.004 * RATE)
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; x[:k] *= np.linspace(0, 1, k)
    save(name, x * 0.9 / np.abs(x).max())

def loop(name, i, a, length, lo, hi, rms, seam=0.5):  # the end is faded into what came just before the start, so it runs on for ever
    x = band(read(i, a - seam, a + length), lo, hi); n = int(seam * RATE); w = np.linspace(0, np.pi / 2, n)
    y = x[n:].copy(); y[-n:] = y[-n:] * np.cos(w) + x[:n] * np.sin(w); save(name, y * min(rms / np.sqrt((y ** 2).mean()), 0.95 / np.abs(y).max()))

shot('wreck1', '675259', 0.31, 2.35, 0.6)
shot('wreck2', '675258', 0.33, 3.0, 1.1)
shot('wreck3', '675902', 0.77, 2.4, 0.5)
shot('wreck4', '675901', 0.05, 2.9, 1.2)
shot('dent1', '675911', 2.83, 3.66, 0.35)
shot('dent2', '675911', 3.68, 4.4, 0.4)
shot('dent3', '675911', 7.01, 7.7, 0.35)
shot('dent4', '675257', 11.03, 11.75, 0.35)
shot('dent5', '675902', 0.19, 0.75, 0.25)
shot('tumble1', '675260', 6.5, 9.7, 0.9)
shot('blowout1', '675292', 2.84, 4.0, 0.35)
shot('ignite1', '675252', 3.15, 5.3, 0.7)
shot('cardoor1', '675262', 2.27, 3.0, 0.3)
shot('cardoor2', '675262', 8.29, 9.1, 0.3)
loop('engine1', '675252', 13.0, 4.0, 35, 5000, 0.13)
loop('engine2', '675252', 52.0, 4.0, 35, 6000, 0.13)
loop('engine3', '675252', 92.0, 4.0, 35, 7000, 0.13)
loop('skid1', '675284', 33.9, 2.4, 320, 9000, 0.13)
