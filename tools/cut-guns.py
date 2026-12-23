# Cuts the gun recordings in client/sounds out of the three packs named in client/sounds/CREDITS.txt.
# Usage: python tools/cut-guns.py <folder holding the unpacked packs>. Needs numpy, scipy and soundfile.
import os, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, sosfilt, resample_poly

RAW, OUT, R = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'client', 'sounds'), 44100
idx = {f[:-4]: os.path.join(d, f) for d, _, F in os.walk(RAW) for f in F if f.endswith('.wav') and os.path.basename(d) != 'MP3'}

# one shot: recording, second it starts at, length, extra bass, low-pass
def cut(n,t,L,low=0.0,lp=None):
    p=idx[n]; r=sf.info(p).samplerate; a=max(0,t-.04); x,_=sf.read(p,start=int(a*r),stop=int((t+L+.05)*r),always_2d=True); x=x.mean(1)
    if r!=R: x=resample_poly(x,147,320)
    x=np.concatenate([np.zeros(400),x]); w=np.abs(x[:int(.16*R)]); i=int(np.argmax(w>.3*w.max())); x=sosfilt(butter(2,38,'highpass',fs=R,output='sos'),x)
    if low: x=x+low*sosfilt(butter(1,170,'lowpass',fs=R,output='sos'),x)
    if lp: x=sosfilt(butter(2,lp,'lowpass',fs=R,output='sos'),x)
    k=int(.0025*R); x=x[max(0,i-k):][:int(L*R)].copy(); f=int(.55*len(x)); x[-f:]*=np.cos(np.linspace(0,np.pi/2,f))**2; x[:k]*=np.linspace(0,1,k)
    # brings up what follows the crack, so it has a body: the quieter it falls, the more it is lifted
    e=np.sqrt(np.maximum(sosfiltfilt(butter(1,28,'lowpass',fs=R,output='sos'),x**2),0))+1e-9; e/=e.max(); m=int(np.argmax(e)); g=np.minimum(np.maximum(e,1e-4)**-0.5,9.0); g[:m]=1; x=x*g; x*=np.exp(-np.arange(len(x))/R*(1.6/L)); x[-f:]*=np.cos(np.linspace(0,np.pi/2,f))
    # the same loudness for all, with the very tip rounded off instead of clipped
    q=int(.06*R); lv=np.sqrt(np.convolve(x**2,np.ones(q)/q,'valid').max()); x=np.tanh(x*.27/lv*1.0)*.95; return x

def save(name, x):
    sf.write(os.path.join(OUT, name + '1.ogg'), x.astype('float32'), R, format='OGG', subtype='VORBIS'); print(f'{name:12} {len(x) / R:.2f}s')

for name, *a in [('g_pistol', 'X_39P', 1.41, .7, .6), ('g_revolver', 'A_42P', 5.0, .9, 1.8), ('g_smg', 'G_31P', .31, .5, .5), ('g_mpistol', 'P_30P', 4.38, .4, .5), ('g_ak47', 'C_28P', 6.02, .7, .5),
                 ('g_lmg', 'D_32P', .7, .6, .8), ('g_shotgun', 'N_30P', 1.7, 1.1, .7), ('g_sawed', 'N_26P', .79, 1.2, .5), ('g_hunting', 'B_16P', .6, 1.5, .4), ('g_silenced', 'R_35P', .48, .3, .5, 2200)]:
    save(name, cut(*a))

# the workings: whole recordings, trimmed of the silence at each end
for name, n in [('r_mag', '9mm Pistol Reload 2'), ('r_slide', '9mm Pistol Rack Full'), ('r_clip', 'AK Reload Part 2 WAV'), ('r_rack', 'AK Rack WAV'), ('r_pump', 'Pump Reload Full Fast WAV'), ('r_shell', 'Pump Shell Load WAV'),
                ('r_bolt', 'Mosin Bolt Cycle WAV'), ('r_open', '44 Magnum Open Cylinder'), ('r_shut', '44 Magnum Close Cylinder'), ('r_dry', '9mm Pistol Dry Fire')]:
    x, r = sf.read(idx[n], always_2d=True); x = x.mean(1); on = np.flatnonzero(np.abs(x) > .04 * np.abs(x).max()); x = x[max(0, on[0] - 200):on[-1] + 2000].copy(); k = min(2000, len(x)); x[-k:] *= np.linspace(1, 0, k); save(name, x * .8 / np.abs(x).max())
