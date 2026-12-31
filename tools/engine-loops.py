# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5","scipy==1.18.1","soundfile==0.14.0","pyloudnorm==0.2.0"]
# ///
"""Prepare original, non-musical Sound effects as seamless Web Audio buffers.

Run uv run tools/engine-loops.py. The source WAVs remain unmodified in
.local/audio/sources. The matching private continuation files are never served.
"""
from pathlib import Path
import hashlib, json
import numpy as np
from scipy import signal
from scipy.ndimage import gaussian_filter1d
import soundfile as sf
from pyloudnorm import Meter

root = Path(__file__).resolve().parents[1]
src = root / '.local/audio/sources'
dest = root / 'public/sound'
dest.mkdir(exist_ok=True, parents=True)
rate = 48000
meter = Meter(rate)
# The rear sample builds in level past 16 s. Stay in its earlier, stable part.
# The blades in the prop and rotor recordings require phase-matched joins.
#               offset, loop, overlap, high-pass, EQ (Hz, Q, dB)
profiles = {
    'intake': (1.3, 17.375, 3.4, 48, [(150,3,2),(315,1.1,2.4),(1000,.55,6),(1760,4.7,3.8),(3370,.72,3.2)]),
    'exhaust': (1.05, 12.69, 2.45, 37, [(121,1.4,1),(390,.7,1),(1450,.65,3)]),
    'air': (1.5, 13.41, 2.8, 151, [(335,1.35,-4.7),(1820,.72,2.5),(4250,.75,1.8)]),
    'prop': (2.05, 10.83, .205, 43, [(130,4,-3.3),(540,.84,3.4)]),
    'rotor': (3.15, 7.04, .40, 35, [(85,.74,2),(340,1.3,2.5)]),
}
def db(x):
    return 20*np.log10(np.maximum(1e-12,x))
def peak(data, hz, q, gain):
    a=10**(gain/40)
    w=2*np.pi*hz/rate
    v=np.sin(w)/(2*q)
    return signal.lfilter([1+v*a,-2*np.cos(w),1-v*a],[1+v/a,-2*np.cos(w),1-v/a],data)
def level(data):
    # Slow offline correction. Leave sub-second acoustic variation intact.
    n=rate//20
    power=np.mean(data.reshape(-1,n)**2,axis=1)
    smooth=gaussian_filter1d(power,11)
    gain=np.sqrt(np.median(smooth)/np.maximum(smooth,1e-12))
    return data*np.interp(np.arange(len(data)),(np.arange(len(gain))+.5)*n,np.clip(gain,.35,3.5))
def loop(x, first, period, overlap, tonal):
    i,n,K=[round(v*rate) for v in (first,period,overlap)]
    start=x[i:i+K]
    if tonal:
        # Locate a similar phase of the blades, then equalise crossfade power
        # according to measured correlation, avoiding a beat or level bump.
        r=round((.048 if K<14000 else .24)*rate)
        block=x[i+n-r:i+n+r+K]
        cross=signal.correlate(block,start,'valid')
        power=np.cumsum(np.r_[0,block*block])
        corr=cross/np.sqrt((power[K:]-power[:-K])*np.dot(start,start))
        n+=int(corr.argmax())-r
    end=x[i+n:i+n+K]
    rho=np.clip(np.corrcoef(start,end)[0,1],-.45,1)
    t=.5-.5*np.cos(np.linspace(0,np.pi,K))
    fade=(end*(1-t)+start*t)/np.sqrt((1-t)**2+t*t+2*rho*t*(1-t))
    # Put the file boundary within consecutive, untouched source samples.
    return np.concatenate([x[i+K:i+n],fade])
def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()
manifest={'source':'Original Sound effects for 3Dair. Simulated exterior audio, no radio or actual flight audio.', 'files':{}}
for number,(name,(first,period,join,hi,eq)) in enumerate(profiles.items()):
    origin=src/(name+'.wav')
    data,sr=sf.read(origin)
    assert sr==rate and data.ndim==2
    mono=data.mean(axis=1)
    mono=signal.sosfilt(signal.butter(3,hi,btype='highpass',fs=rate,output='sos'),mono)
    for band in eq:mono=peak(mono,*band)
    out=loop(level(mono),first,period,join,name in ('prop','rotor'))
    out*=10**((-22-meter.integrated_loudness(out))/20)
    rng=np.random.default_rng(20261227+number)
    out+=(rng.random(len(out))-rng.random(len(out))+.5)/32768
    path=dest/(name+'.wav')
    assert db(np.abs(out).max())<-3
    sf.write(path,out,rate,subtype='PCM_16')
    data,_=sf.read(path)
    seam=abs(data[-1]-data[0])
    assert seam<np.quantile(abs(np.diff(data)),.99998)
    rms=db(np.sqrt(np.mean(data[:len(data)//rate*rate].reshape(-1,rate)**2,axis=1)))
    print(name,len(data)/rate,'s',round(meter.integrated_loudness(data),1),'LUFS, peak',round(db(abs(data).max()),2),'dB, range',round(np.ptp(rms),2),'dB, step',round(seam,6))
    manifest['files'][name]={'samples':len(out),'sampleRate':sr,'sourceSha256':sha(origin),'sha256':sha(path)}
(dest/'sources.json').write_text(json.dumps(manifest,indent=2)+'\n')
