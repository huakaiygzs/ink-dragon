#!/usr/bin/env python3
"""Original procedural score + sound design for 墨龙 (Ink Dragon).

Everything is synthesized from scratch with numpy/scipy: guqin, guzheng, dizi,
strings, choir, dagu drums, gongs, synthesized dragon roar, water, wind, brush
and seal foley. No samples or generative audio models are used.
Output: 48 kHz stereo 16-bit WAV, exactly 20.0 s.
"""
import math
import wave
import sys
import numpy as np
from scipy import signal

SR = 48000
DUR = 20.0
N = int(SR * DUR)
rng = np.random.default_rng(20240518)

mixL = np.zeros(N, dtype=np.float64)
mixR = np.zeros(N, dtype=np.float64)
sendL = np.zeros(N, dtype=np.float64)
sendR = np.zeros(N, dtype=np.float64)

# ----------------------------------------------------------------------------
# helpers
# ----------------------------------------------------------------------------
def midi(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)

def sec(n):
    return np.arange(int(n), dtype=np.float64) / SR

def env_ad(n, attack, decay, curve=4.0):
    t = sec(n)
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    d = np.exp(-np.clip(t - attack, 0, None) * curve / max(decay, 1e-4))
    return a * d

def smooth_curve(t, pts):
    """Piecewise smooth interpolation through (time, value) points."""
    xs = np.array([p[0] for p in pts])
    ys = np.array([p[1] for p in pts])
    idx = np.clip(np.searchsorted(xs, t, side='right') - 1, 0, len(xs) - 2)
    x0, x1 = xs[idx], xs[idx + 1]
    u = np.clip((t - x0) / np.maximum(x1 - x0, 1e-9), 0, 1)
    u = u * u * (3 - 2 * u)
    return ys[idx] * (1 - u) + ys[idx + 1] * u

def add(sig, t0, gain=1.0, pan=0.0, send=0.25):
    """Mix a mono signal into the stereo bus at time t0 (seconds)."""
    if sig is None:
        return
    i0 = int(round(t0 * SR))
    if i0 >= N:
        return
    if i0 < 0:
        sig = sig[-i0:]
        i0 = 0
    n = min(len(sig), N - i0)
    if n <= 0:
        return
    s = sig[:n] * gain
    p = np.clip(pan, -0.9, 0.9)
    l = math.cos((p + 1) * math.pi / 4)
    r = math.sin((p + 1) * math.pi / 4)
    mixL[i0:i0 + n] += s * l
    mixR[i0:i0 + n] += s * r
    sendL[i0:i0 + n] += s * l * send
    sendR[i0:i0 + n] += s * r * send

def add_stereo(sl, sr, t0, gain=1.0, send=0.25):
    i0 = int(round(t0 * SR))
    if i0 >= N:
        return
    n = min(len(sl), N - i0)
    if n <= 0:
        return
    mixL[i0:i0 + n] += sl[:n] * gain
    mixR[i0:i0 + n] += sr[:n] * gain
    sendL[i0:i0 + n] += sl[:n] * gain * send
    sendR[i0:i0 + n] += sr[:n] * gain * send

def bandpass(x, lo, hi, order=2):
    sos = signal.butter(order, [lo / (SR / 2), hi / (SR / 2)], btype='band', output='sos')
    return signal.sosfilt(sos, x)

def lowpass(x, fc, order=2):
    sos = signal.butter(order, min(fc, SR * 0.49) / (SR / 2), btype='low', output='sos')
    return signal.sosfilt(sos, x)

def highpass(x, fc, order=2):
    sos = signal.butter(order, fc / (SR / 2), btype='high', output='sos')
    return signal.sosfilt(sos, x)

def resonator(x, f, q):
    b, a = signal.iirpeak(f / (SR / 2), q)
    return signal.lfilter(b, a, x)

def smooth_noise(n, cutoff_hz):
    x = rng.standard_normal(n)
    sos = signal.butter(2, cutoff_hz / (SR / 2), btype='low', output='sos')
    y = signal.sosfilt(sos, x)
    return y / (np.max(np.abs(y)) + 1e-9)


# ----------------------------------------------------------------------------
# instruments
# ----------------------------------------------------------------------------
def pluck(freq, dur=3.0, bright=0.5, body=1.0, slide=0.0, vib=0.0):
    """Additive plucked string: guqin (bright~0.3) / guzheng (bright~0.8)."""
    n = int(dur * SR)
    t = sec(n)
    # tiny pitch gesture for guqin slides
    if slide != 0.0:
        glide = slide * (1 - np.exp(-t * 9.0)) * 0.5
    else:
        glide = 0.0
    vibd = vib * np.sin(2 * math.pi * 4.8 * t) * np.clip((t - 0.25) * 2.0, 0, 1)
    phase_mod = 1.0 + glide + vibd * 0.0035
    ph = 2 * math.pi * freq * np.cumsum(phase_mod) / SR
    sig = np.zeros(n)
    nh = 18 if bright > 0.5 else 12
    for k in range(1, nh + 1):
        if freq * k > SR * 0.45:
            break
        a = (1.0 / (k ** (1.55 - 0.55 * bright))) * math.exp(-0.04 * k * (1.2 - bright))
        # slight inharmonicity
        stretch = 1.0 + 0.00012 * k * k
        dec = np.exp(-t * (0.55 + 0.28 * k * (1.15 - bright * 0.45)) * (2.7 / max(dur, 1.0)))
        sig += a * np.sin(ph * k * stretch + rng.uniform(0, 6.28)) * dec
    # pick / nail transient
    click = rng.standard_normal(n) * np.exp(-t * 90.0)
    click = bandpass(click, 900, 5200 if bright > 0.5 else 2600) * (0.20 + 0.25 * bright)
    sig += click
    # wooden body thump
    sig += 0.30 * body * np.sin(2 * math.pi * (freq * 0.5) * t) * np.exp(-t * 12.0)
    sig *= np.clip(t / 0.004, 0, 1)
    sig *= np.clip((dur - t) / 0.25, 0, 1)
    return sig * 0.5

def dizi(freq, dur, amp=0.5, bend=0.0, vib_depth=0.008, breath=0.35):
    n = int(dur * SR)
    t = sec(n)
    vib = np.sin(2 * math.pi * 5.1 * t + rng.uniform(0, 6.28)) * vib_depth * np.clip((t - 0.15) * 2.2, 0, 1)
    pitch = 1.0 + bend * np.exp(-t * 14.0) + vib
    ph = 2 * math.pi * freq * np.cumsum(pitch) / SR
    sig = (0.62 * np.sin(ph) + 0.24 * np.sin(2 * ph + 0.3) + 0.13 * np.sin(3 * ph + 0.8)
           + 0.055 * np.sin(4 * ph + 1.1) + 0.03 * np.sin(5 * ph))
    # breath noise shaped by resonators around the first harmonics
    nz = rng.standard_normal(n)
    air = 0.55 * resonator(nz, freq, 14) + 0.40 * resonator(nz, freq * 2, 12) + 0.30 * resonator(nz, 3200, 2.5)
    air = air / (np.max(np.abs(air)) + 1e-9)
    sig = sig + air * (breath * (0.75 + 0.25 * np.sin(2 * math.pi * 5.1 * t)))
    # attack chiff and breath envelope
    env = np.clip(t / 0.055, 0, 1) * np.clip((dur - t) / 0.16, 0, 1)
    env *= 0.82 + 0.18 * np.exp(-t * 6.0)
    chiff = rng.standard_normal(n) * np.exp(-t * 55.0)
    sig += bandpass(chiff, max(500, freq), min(6000, freq * 6)) * 0.35
    return sig * env * amp * 0.55

def string_voice(freq, n, cutoff=1400.0, detune=0.004, vib=0.003, phase_seed=0.0):
    t = sec(n)
    drift = detune * np.sin(2 * math.pi * rng.uniform(0.1, 0.28) * t + rng.uniform(0, 6.28))
    v = vib * np.sin(2 * math.pi * 5.0 * t + rng.uniform(0, 6.28))
    ph = 2 * math.pi * freq * np.cumsum(1.0 + drift + v) / SR + phase_seed
    sig = np.zeros(n)
    k = 1
    while k <= 22 and freq * k < min(cutoff * 3.0, SR * 0.42):
        wt = 1.0 / k
        if freq * k > cutoff:
            wt *= math.exp(-(freq * k - cutoff) / (cutoff * 0.8))
        sig += wt * np.sin(k * ph + rng.uniform(0, 0.2))
        k += 1
    return sig

def string_pad(freqs, t0, dur, amp=0.3, cutoff=1500.0, attack=0.6, release=0.8, vib=0.0028, bright=0.0):
    n = int((dur + release) * SR)
    t = sec(n)
    L = np.zeros(n)
    R = np.zeros(n)
    for f in freqs:
        for v in range(3):
            det = 0.0025 * (v - 1) * (1.0 + bright * 0.6)
            fv = f * (1.0 + det)
            s = string_voice(fv, n, cutoff=cutoff * (1.0 + 0.08 * (v - 1)), detune=0.0015, vib=vib, phase_seed=rng.uniform(0, 6.28))
            if v == 0:
                L += s * 0.62
                R += s * 0.22
            elif v == 1:
                L += s * 0.42
                R += s * 0.42
            else:
                L += s * 0.22
                R += s * 0.62
    env = np.clip(t / attack, 0, 1) ** 1.4 * np.clip((dur + release - t) / release, 0, 1) ** 1.3
    # gentle swell
    env *= 0.86 + 0.14 * np.sin(2 * math.pi * (0.11 * t + 0.3))
    L = L * env * amp / max(1, len(freqs)) * 0.33
    R = R * env * amp / max(1, len(freqs)) * 0.33
    add_stereo(L, R, t0, 1.0, send=0.42)

def choir(freqs, t0, dur, amp=0.3, attack=0.7, release=1.0, vowel=0.0):
    """Formant-weighted vocal pad. vowel 0='ah', 1='oh/oo'."""
    formants = [(730, 1.0, 90), (1090, 0.55, 110), (2440, 0.22, 160), (3300, 0.10, 220)]
    if vowel > 0.5:
        formants = [(420, 1.0, 80), (800, 0.45, 90), (2300, 0.10, 150)]
    n = int((dur + release) * SR)
    t = sec(n)
    L = np.zeros(n)
    R = np.zeros(n)
    for f in freqs:
        for v in range(4):
            fv = f * (1.0 + 0.004 * (v - 1.5))
            vib = 0.0045 * np.sin(2 * math.pi * rng.uniform(4.7, 5.4) * t + rng.uniform(0, 6.28))
            ph = 2 * math.pi * fv * np.cumsum(1.0 + vib) / SR + rng.uniform(0, 6.28)
            s = np.zeros(n)
            for k in range(1, int(min(3200 / fv, 24)) + 1):
                fk = fv * k
                gain = 0.0
                for (fc, a, bw) in formants:
                    gain += a * math.exp(-0.5 * ((fk - fc) / (bw * 1.5)) ** 2)
                # add a little unfiltered body
                gain += 0.12 / k
                s += (gain / (k ** 0.25)) * np.sin(k * ph + rng.uniform(0, 0.3))
            pan = 0.5 + 0.35 * (v - 1.5) / 1.5
            L += s * math.cos(pan * math.pi / 2)
            R += s * math.sin(pan * math.pi / 2)
    env = np.clip(t / attack, 0, 1) ** 1.5 * np.clip((dur + release - t) / release, 0, 1) ** 1.4
    env *= 0.88 + 0.12 * np.sin(2 * math.pi * 0.17 * t)
    scale = env * amp / max(1, len(freqs)) * 0.20
    add_stereo(L * scale, R * scale, t0, 1.0, send=0.55)

def dagu(f0=58.0, amp=1.0, dur=1.4, pan=0.0, hard=0.6, send=0.22):
    n = int(dur * SR)
    t = sec(n)
    # pitch-dropping low membrane
    pitch = f0 * (1.0 + (1.6 + hard) * np.exp(-t * 28.0))
    ph = 2 * math.pi * np.cumsum(pitch) / SR
    sig = np.sin(ph) * np.exp(-t * (3.0 + 1.2 * (1 - amp * 0.3)))
    # membrane modes
    modes = [(1.59, 0.42, 8.0), (2.14, 0.30, 11.0), (2.30, 0.24, 13.0), (2.65, 0.17, 16.0), (3.16, 0.12, 21.0)]
    for ratio, a, d in modes:
        sig += a * np.sin(2 * math.pi * f0 * ratio * t + rng.uniform(0, 1)) * np.exp(-t * d)
    # skin hit
    nz = rng.standard_normal(n)
    hit = bandpass(nz, 180, 1800) * np.exp(-t * 46.0) * (0.45 + 0.35 * hard)
    hit += bandpass(nz, 1800, 5200) * np.exp(-t * 110.0) * 0.22 * hard
    sig = sig + hit
    sig *= np.clip(t / 0.0025, 0, 1) * np.clip((dur - t) / 0.2, 0, 1)
    add(sig * 0.62 * amp, 0.0, 1.0, pan, send) if False else None
    return sig * 0.62 * amp

def add_dagu(t0, f0=58.0, amp=1.0, pan=0.0, dur=1.4, hard=0.6, send=0.22):
    i0 = int(t0 * SR)
    s = dagu(f0, amp, dur, pan, hard, send)
    add(s, t0, 1.0, pan, send)

def gong(f0=96.0, dur=4.0, amp=0.5, pan=0.0, send=0.4, bright=0.5):
    n = int(dur * SR)
    t = sec(n)
    ratios = [1.0, 1.48, 2.01, 2.57, 3.03, 3.68, 4.13, 5.21, 6.37, 7.82]
    amps = [1.0, 0.7, 0.55, 0.44, 0.34, 0.28, 0.20, 0.16, 0.11, 0.07]
    sig = np.zeros(n)
    for i, (r, a) in enumerate(zip(ratios, amps)):
        beat = 1.0 + 0.004 * np.sin(2 * math.pi * (0.7 + 0.4 * i) * t)
        dec = 0.75 + 0.30 * i
        sig += a * (1.0 + bright * (0.4 if i > 5 else 0.0)) * np.sin(2 * math.pi * f0 * r * t * beat + rng.uniform(0, 6.28)) * np.exp(-t * dec / dur * 2.4)
    # shimmering crash bloom
    nz = rng.standard_normal(n)
    crash = bandpass(nz, 2200, 9000) * (1 - np.exp(-t * 55.0)) * np.exp(-t * 2.3 / dur * 1.6)
    sig += crash * 0.35 * bright
    # low bloom
    sig += 0.45 * np.sin(2 * math.pi * f0 * 0.5 * t) * np.exp(-t * 2.8 / dur)
    sig *= np.clip(t / 0.012, 0, 1) * np.clip((dur - t) / 0.3, 0, 1)
    add(sig * 0.5 * amp, 0.0, 1.0, pan, send) if False else None
    return sig * 0.5 * amp

def add_gong(t0, f0=96.0, dur=4.0, amp=0.5, pan=0.0, send=0.4, bright=0.5):
    add(gong(f0, dur, amp, pan, send, bright), t0, 1.0, pan, send)

def cymbal_swell(t0, dur=1.5, amp=0.5, pan=0.0, reverse=False):
    n = int(dur * SR)
    t = sec(n)
    nz = rng.standard_normal(n)
    x = highpass(bandpass(nz, 2500, 11000), 1800)
    env = (t / dur) ** 2.6 if reverse else np.exp(-t * 3.2 / dur * 2.0) * (1 - np.exp(-t * 80))
    if reverse:
        env *= np.clip((dur - t) / 0.03, 0, 1)
    add(x * env * 0.35 * amp, t0, 1.0, pan, 0.42)

def whoosh(t0, dur, amp=0.5, f0=200.0, f1=4800.0, curve=1.4, pan_from=-0.5, pan_to=0.5, sharp=False, send=0.25):
    """Stereo band-swept noise whoosh."""
    n = int(dur * SR)
    t = sec(n)
    u = t / dur
    # sweep parameter
    sw = u ** curve if not sharp else np.sin(u * math.pi) ** 1.4
    nzL = rng.standard_normal(n)
    nzR = rng.standard_normal(n)
    bands = 7
    edges = np.geomspace(min(f0, f1) * 0.7, max(f0, f1) * 1.4, bands + 1)
    outL = np.zeros(n)
    outR = np.zeros(n)
    center = np.geomspace(f0, f1, bands)
    target = np.log(f0) + (np.log(f1) - np.log(f0)) * sw
    for b in range(bands):
        lo, hi = edges[b], edges[b + 1]
        gl = bandpass(nzL, lo, hi, 2)
        gr = bandpass(nzR, lo, hi, 2)
        w = np.exp(-0.5 * ((target - math.log(center[b])) / 0.52) ** 2)
        outL += gl * w
        outR += gr * w
    if sharp:
        env = np.exp(-((u - 0.46) / 0.20) ** 2) + 0.25 * np.exp(-((u - 0.25) / 0.12) ** 2)
    else:
        env = np.clip(u / 0.22, 0, 1) ** 1.6 * np.clip((1 - u) / 0.35, 0, 1) ** 1.8
    # add low air body
    low = bandpass(rng.standard_normal(n), 60, 220) * 0.45
    envp = env * amp * 0.42
    p = pan_from + (pan_to - pan_from) * u
    gl = np.cos((p + 1) * math.pi / 4)
    gr = np.sin((p + 1) * math.pi / 4)
    # equal-power pan applied gradually; blend with centered
    pl = 0.5 + 0.5 * gl
    pr = 0.5 + 0.5 * gr
    sl = (outL * 0.8 + low * 0.5 + outR * 0.2) * envp * pl * 1.4
    sr_ = (outR * 0.8 + low * 0.5 + outL * 0.2) * envp * pr * 1.4
    add_stereo(sl, sr_, t0, 1.0, send)

def water_drop(t0=0.0, f0=1150.0, amp=0.5, pan=0.0, big=False):
    dur = 0.65
    n = int(dur * SR)
    t = sec(n)
    # bubble chirp (upward pitch glissando)
    f = f0 * (1.0 + 0.55 * (1 - np.exp(-t * 32.0))) * (1.0 + 0.08 * np.sin(2 * math.pi * 30 * t))
    ph = 2 * math.pi * np.cumsum(f) / SR
    chirp = np.sin(ph) * np.exp(-t * (13.0 if not big else 6.0))
    chirp2 = 0.4 * np.sin(2.05 * ph) * np.exp(-t * 24.0)
    nz = rng.standard_normal(n)
    splash = bandpass(nz, 700, 5200) * (1 - np.exp(-t * (180 if not big else 70))) * np.exp(-t * (22 if not big else 9.0))
    low = np.sin(2 * math.pi * 110 * t) * np.exp(-t * 16.0) * (0.5 if not big else 1.6)
    sig = (chirp + chirp2) * 0.55 + splash * (0.28 + (0.35 if big else 0)) + low * 0.25
    sig *= np.clip(t / 0.002, 0, 1) * np.clip((dur - t) / 0.05, 0, 1)
    add(sig * amp, t0, 1.0, pan, 0.3)

def sub_boom(t0, amp=0.8, f0=46.0, dur=2.4, send=0.16):
    n = int(dur * SR)
    t = sec(n)
    f = f0 * (1.0 + 0.9 * np.exp(-t * 9.0))
    ph = 2 * math.pi * np.cumsum(f) / SR
    sig = np.sin(ph) * np.exp(-t * 2.0) * np.clip(t / 0.004, 0, 1)
    sig += 0.35 * np.sin(ph * 0.5) * np.exp(-t * 1.6)
    nz = lowpass(rng.standard_normal(n), 160, 2) * np.exp(-t * 5.5) * 1.3
    sig = sig + nz
    sig *= np.clip((dur - t) / 0.4, 0, 1)
    add(sig * 0.6 * amp, t0, 1.0, 0.0, send)

def dragon_roar(t0, dur=1.55, amp=0.9):
    """Layered creature roar: growl glottal pulse + formants + breath + metallic shriek."""
    n = int(dur * SR)
    t = sec(n)
    u = t / dur
    # pitch contour: rises, peaks, falls
    base = 62.0 + 26.0 * np.exp(-((u - 0.32) / 0.30) ** 2) - 16.0 * u
    jitter = 1.0 + 0.025 * smooth_noise(n, 28.0) + 0.012 * np.sin(2 * math.pi * 7.3 * t)
    ph = 2 * math.pi * np.cumsum(base * jitter) / SR
    # rich glottal source (band-limited saw + subharmonics)
    src = np.zeros(n)
    for k in range(1, 28):
        src += (1.0 / k ** 0.85) * np.sin(k * ph + 0.03 * k * k)
    # subharmonic growl and roughness AM
    rough = 0.55 + 0.45 * np.tanh(3.0 * np.sin(2 * math.pi * (26.0 + 9.0 * np.sin(2 * math.pi * 2.1 * t)) * t))
    src *= rough
    # formant resonators for a large throat / open maw
    roarL = (0.65 * resonator(src, 280, 4.2) + 0.95 * resonator(src, 640, 5.5) + 0.75 * resonator(src, 1180, 6.5)
             + 0.40 * resonator(src, 2250, 7.0) + 0.22 * resonator(src, 3400, 6.0))
    # breath noise layer
    nz = rng.standard_normal(n)
    breath = (0.7 * resonator(nz, 520, 2.2) + 0.5 * resonator(nz, 1400, 2.5) + 0.35 * resonator(nz, 3100, 2.0)) * rough
    # terrifying high scrape
    screech = np.sin(2 * math.pi * np.cumsum(1120 + 180 * np.sin(2 * math.pi * 3.1 * t) + 60 * smooth_noise(n, 12)) / SR)
    screech *= (0.5 + 0.5 * np.sin(2 * math.pi * 41 * t)) ** 2
    # envelope: sharp inhale swell, burst, decay
    env = (np.clip(t / 0.10, 0, 1) ** 1.3) * (1.0 - 0.2 * np.clip((t - 0.25) / 0.3, 0, 1))
    env *= np.exp(-np.clip(u - 0.52, 0, None) * 5.2) * np.clip((dur - t) / 0.25, 0, 1)
    center = 0.75
    monster = roarL + breath * 0.55 + screech * 0.10 * (0.5 + 0.5 * np.sin(2 * math.pi * 6.5 * t + 1.0))
    monster = monster / (np.max(np.abs(monster)) + 1e-9)
    # stereo widening via delayed copies / detuned layers
    detL = resonator(src * 0.98 + 0.1 * nz, 600 * 0.985, 5.0) * 0.35
    detR = resonator(src * 1.02 + 0.1 * np.roll(nz, 37), 600 * 1.015, 5.0) * 0.35
    L = monster * 0.80 + detL
    R = monster * 0.80 + detR
    L = L * env + 0.15 * nz * env * np.exp(-t * 2)
    R = R * env + 0.15 * np.roll(nz, 53) * env * np.exp(-t * 2)
    gain = amp * 0.32
    add_stereo(L * gain, R * gain, t0, 1.0, send=0.36)
    # chest thump accompanying the roar
    add_dagu(t0 + 0.03, f0=42.0, amp=0.85 * amp, pan=0.0, dur=1.8, hard=0.9, send=0.25)

def chime(freq, dur=2.0, amp=0.3, pan=0.0, inharm=0.0):
    n = int(dur * SR)
    t = sec(n)
    sig = np.sin(2 * math.pi * freq * t) * np.exp(-t * 2.4 / dur * 2.2)
    sig += 0.35 * np.sin(2 * math.pi * freq * (2.0 + inharm) * t) * np.exp(-t * 5.0 / dur * 2.2)
    sig += 0.18 * np.sin(2 * math.pi * freq * (3.01 - inharm) * t) * np.exp(-t * 8.0 / dur * 2.2)
    sig += 0.10 * np.sin(2 * math.pi * freq * 4.07 * t) * np.exp(-t * 12.0 / dur)
    sig *= np.clip(t / 0.004, 0, 1) * np.clip((dur - t) / 0.1, 0, 1)
    add(sig * amp * 0.4, 0.0, 1.0, pan, 0.45) if False else None
    return sig * amp * 0.4

def scale_shimmer(t0, dur=1.0, density=34, amp=0.3, f_lo=2400, f_hi=7200, pan_width=0.8):
    """Tiny metallic scale pings scattered in stereo."""
    count = int(dur * density)
    for _ in range(count):
        tt = t0 + rng.uniform(0, dur)
        f = f_lo * (f_hi / f_lo) ** rng.uniform(0, 1)
        d = rng.uniform(0.035, 0.14)
        n = int(d * SR)
        t = sec(n)
        s = (np.sin(2 * math.pi * f * t) + 0.5 * np.sin(2 * math.pi * f * 1.53 * t)) * np.exp(-t * (5.5 / d))
        s *= np.clip(t / 0.001, 0, 1)
        add(s * amp * rng.uniform(0.25, 1.0) * 0.25, tt, 1.0, rng.uniform(-pan_width, pan_width), 0.38)

def brush_stroke(t0, dur, amp=0.5, weight=0.6, pan=0.0):
    """Foley: a single wet brush stroke on xuan paper."""
    n = int(dur * SR)
    t = sec(n)
    u = t / dur
    nz = rng.standard_normal(n)
    # paper friction: band-limited noise whose brightness follows pressure
    bright = bandpass(nz, 1400, 5200) * (0.32 + 0.30 * np.sin(u * math.pi))
    mid = bandpass(rng.standard_normal(n), 450, 1500) * 0.55
    low = bandpass(rng.standard_normal(n), 110, 340) * 0.48 * weight
    env = np.sin(np.clip(u, 0, 1) * math.pi) ** 0.55
    env *= np.clip(u / 0.04, 0, 1) * np.clip((1 - u) / 0.08, 0, 1)
    # small pressure wobble
    env *= 0.82 + 0.18 * np.sin(2 * math.pi * (1.5 + 2.0 * rng.random()) * t + rng.uniform(0, 6.28))
    sig = (bright * 0.6 + mid + low) * env
    # tiny paper crackle
    cr = (rng.random(n) > 0.9985).astype(np.float64) * rng.standard_normal(n)
    cr = bandpass(cr, 1800, 6000) * 6.0 * env
    sig = sig + cr
    add(sig * amp * 0.42, t0, 1.0, pan, 0.18)

def seal_stamp(t0, amp=0.8, pan=0.15):
    dur = 0.7
    n = int(dur * SR)
    t = sec(n)
    thud = np.sin(2 * math.pi * np.cumsum(92 * (1 + 0.8 * np.exp(-t * 34))) / SR) * np.exp(-t * 15.0)
    mid = np.sin(2 * math.pi * 205 * t) * np.exp(-t * 25.0) * 0.45
    nz = rng.standard_normal(n)
    slap = bandpass(nz, 500, 3200) * np.exp(-t * 55.0) * 0.7
    paper = bandpass(nz, 140, 700) * np.exp(-t * 20.0) * 0.35
    sig = thud + mid + slap + paper
    sig *= np.clip(t / 0.0015, 0, 1)
    add(sig * 0.62 * amp, t0, 1.0, pan, 0.22)

def guqin_harmonic(freq, dur=3.5, amp=0.5, pan=0.0):
    """Ethereal guqin harmonic (泛音) — pure bell-like pluck with long shimmering tail."""
    n = int(dur * SR)
    t = sec(n)
    sig = (
        np.sin(2 * math.pi * freq * t) * np.exp(-t * 2.0 / dur)
        + 0.42 * np.sin(2 * math.pi * freq * 2.0 * t + 0.4) * np.exp(-t * 3.4 / dur)
        + 0.20 * np.sin(2 * math.pi * freq * 3.0 * t + 0.9) * np.exp(-t * 5.2 / dur)
        + 0.09 * np.sin(2 * math.pi * freq * 4.02 * t) * np.exp(-t * 8.0 / dur)
    )
    # gentle shimmer and harmonic swell
    sig *= 1.0 + 0.06 * np.sin(2 * math.pi * 3.1 * t + 0.5)
    click = bandpass(rng.standard_normal(n), 1200, 5000) * np.exp(-t * 130.0) * 0.28
    sig = sig + click
    # low warm body
    sig += 0.16 * np.sin(2 * math.pi * freq * 0.5 * t) * np.exp(-t * 6.0 / dur)
    sig *= np.clip(t / 0.004, 0, 1) * np.clip((dur - t) / 0.8, 0, 1)
    add(sig * amp * 0.42, 0.0, 1.0, pan, 0.55) if False else None
    return sig * amp * 0.42

def add_sig(sig, t0, gain=1.0, pan=0.0, send=0.3):
    add(sig, t0, gain, pan, send)

# ----------------------------------------------------------------------------
# ambience beds (air / water)
# ----------------------------------------------------------------------------
def air_bed():
    n = N
    t = sec(n)
    nzL = rng.standard_normal(n)
    nzR = rng.standard_normal(n)
    # slow breathing paper-room air
    aL = lowpass(bandpass(nzL, 180, 1600), 900) * 0.5 + bandpass(nzL, 3000, 7000) * 0.07
    aR = lowpass(bandpass(nzR, 180, 1600), 900) * 0.5 + bandpass(nzR, 3000, 7000) * 0.07
    # level automation: quiet through intro, lifted in landscape, massive in climax
    level = smooth_curve(t, [
        (0, 0.05), (2.4, 0.07), (3.2, 0.12), (4.8, 0.15), (5.2, 0.08), (7.8, 0.10),
        (8.1, 0.24), (8.9, 0.10), (10.0, 0.16), (10.6, 0.05), (12.0, 0.09),
        (12.6, 0.22), (13.9, 0.24), (14.3, 0.10), (16.4, 0.06), (17.2, 0.035), (20.0, 0.025)])
    flutter = 0.8 + 0.2 * smooth_noise(n, 0.6)
    mixL[:] += aL * level * flutter * 0.15
    mixR[:] += aR * level * flutter * 0.15
    # water swirl bed: 0.2-5.5s
    wl = bandpass(nzL, 260, 1900)
    wr = bandpass(nzR, 260, 1900)
    wlv = smooth_curve(t, [(0, 0.0), (0.35, 0.045), (1.2, 0.055), (1.42, 0.03), (1.65, 0.16), (2.45, 0.15), (3.1, 0.045), (5.2, 0.012), (6.0, 0.0)])
    wmod = 0.65 + 0.35 * np.sin(2 * math.pi * 0.85 * t + 0.5 * np.sin(2 * math.pi * 0.21 * t))
    mixL[:] += wl * wlv * wmod * 0.42
    mixR[:] += wr * wlv * (0.65 + 0.35 * np.sin(2 * math.pi * 0.9 * t + 1.7)) * 0.42

air_bed()

# ----------------------------------------------------------------------------
# ACT I — 0.0–2.5s : Ink drop, water, guqin
# ----------------------------------------------------------------------------
# opening guqin notes (D yu mode)
add_sig(pluck(midi(38), dur=4.2, bright=0.33, body=1.25, slide=0.0, vib=0.5), 0.05, 0.85, -0.12, 0.45)   # D2
add_sig(pluck(midi(50), dur=3.6, bright=0.38, body=1.0, slide=0.0, vib=0.8), 0.62, 0.60, 0.18, 0.5)    # D3
add_sig(pluck(midi(57), dur=3.0, bright=0.40, body=0.9, slide=0.008, vib=0.7), 1.18, 0.46, -0.22, 0.5)  # A3
add_sig(pluck(midi(65), dur=2.6, bright=0.45, body=0.7, slide=0.0, vib=0.9), 1.97, 0.32, 0.26, 0.55)   # F4
add_sig(pluck(midi(62), dur=2.8, bright=0.42, body=0.7, slide=0.01, vib=0.8), 2.78, 0.34, -0.18, 0.55)  # D4
# high guqin harmonic glints
add_sig(guqin_harmonic(midi(74), 2.8, 0.24, -0.25), 0.32, 1.0, -0.25, 0.55)
add_sig(guqin_harmonic(midi(81), 2.2, 0.14, 0.3), 1.62, 1.0, 0.3, 0.6)
# water drop suspended, falling, impact
water_drop(0.16, f0=1380, amp=0.34, pan=-0.12)
water_drop(0.88, f0=1180, amp=0.20, pan=0.1)
water_drop(1.43, f0=760, amp=0.95, pan=0.0, big=True)
sub_boom(1.43, amp=0.30, f0=52, dur=1.7, send=0.22)
whoosh(1.45, 1.35, amp=0.34, f0=500, f1=1400, curve=2.4, pan_from=-0.25, pan_to=0.25, sharp=False, send=0.3)
# bubbling swirl details
for i in range(9):
    water_drop(1.55 + i * 0.11 + rng.uniform(-0.02, 0.02), f0=rng.uniform(700, 1700), amp=rng.uniform(0.04, 0.11), pan=rng.uniform(-0.5, 0.5))

# ----------------------------------------------------------------------------
# ACT II — 2.5–5.0s : Landscape forms; dizi, guzheng, low strings, cranes
# ----------------------------------------------------------------------------
# guzheng rising arpeggio, wider and sparklier
gz_notes = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77]
for i, m in enumerate(gz_notes):
    tt = 2.55 + i * 0.075 + rng.uniform(-0.006, 0.006)
    add_sig(pluck(midi(m), dur=2.2, bright=0.82, body=0.55), tt, 0.30 + 0.012 * i, -0.55 + 1.1 * i / len(gz_notes), 0.46)
# harp-like descending answer at 3.3
for i, m in enumerate([77, 74, 72, 69, 67, 65]):
    add_sig(pluck(midi(m), dur=1.8, bright=0.78, body=0.5), 3.32 + i * 0.085, 0.22, 0.5 - i * 0.18, 0.5)
# low strings enter
string_pad([midi(38), midi(45), midi(50)], 2.35, 2.9, amp=0.72, cutoff=650, attack=0.9, release=1.0, vib=0.002)
string_pad([midi(50), midi(53), midi(57)], 3.55, 1.6, amp=0.45, cutoff=1250, attack=0.8, release=0.8, vib=0.003)
# dizi melody (ethereal, breathy)
dizi_mel = [
    (2.82, 0.62, 74, 0.46, 0.0),   # D5
    (3.40, 0.34, 77, 0.46, 0.0),   # F5
    (3.72, 0.62, 81, 0.52, 0.008), # A5
    (4.30, 0.30, 79, 0.0, 0.0),    # G5 -> passing (use 67? keep pentatonic 79 not in D yu; use 77)
]
# use strictly pentatonic D F G A C
dizi_mel = [
    (2.82, 0.60, 74, 0.42, 0.0),
    (3.40, 0.34, 77, 0.42, 0.0),
    (3.74, 0.62, 81, 0.48, 0.008),
    (4.34, 0.30, 79, 0.0, 0.0),
]
dizi_mel[3] = (4.34, 0.62, 84, 0.50, 0.012)   # C6 lift
dizi_mel.append((3.22, 1.65, 69, 0.26, -0.004))  # A4 soft lower harmony
for (tt, dd, m, aa, bb) in dizi_mel:
    add_sig(dizi(midi(m), dd, amp=aa, bend=bb, vib_depth=0.0075, breath=0.42), tt, 1.0, 0.18 + 0.08 * math.sin(tt * 2), 0.48)
# airy shimmer / sun halo
for i, m in enumerate([86, 93, 98]):
    add_sig(chime(midi(m), dur=2.6, amp=0.14, pan=-0.5 + 0.5 * i, inharm=0.002), 3.5 + i * 0.34, 1.0, -0.5 + 0.5 * i, 0.6)
# cranes: soft wing pulse (air)
for tt in [3.25, 3.85, 4.42]:
    whoosh(tt, 0.42, amp=0.10, f0=550, f1=1300, curve=1.0, pan_from=-0.3, pan_to=0.4, sharp=True, send=0.35)
# warm low pulse under the landscape
add_dagu(4.70, f0=46.0, amp=0.34, pan=0.0, dur=1.6, hard=0.25, send=0.3)

# ----------------------------------------------------------------------------
# ACT III — 5.0–8.0s : Ink bursts, dragon rises, gold scales ignite — epic build
# ----------------------------------------------------------------------------
sub_boom(4.98, amp=0.62, f0=44, dur=2.2)
add_gong(5.02, f0=88.0, dur=3.6, amp=0.48, pan=-0.1, send=0.45, bright=0.45)
whoosh(4.92, 1.05, amp=0.62, f0=130, f1=2600, curve=0.8, pan_from=-0.2, pan_to=0.25, sharp=True, send=0.3)
# low string ostinato in D minor / yu mode: D D F G | D D A C
bass_seq = [
    (5.35, 0.50, 38), (5.85, 0.48, 38), (6.30, 0.46, 41), (6.66, 0.44, 43),
    (6.98, 0.44, 38), (7.30, 0.40, 38), (7.58, 0.38, 45), (7.82, 0.34, 48),
]
for tt, dd, m in bass_seq:
    add_sig(pluck(midi(m), dur=dd * 1.8 + 0.6, bright=0.45, body=1.2), tt, 0.50, -0.1, 0.35)
    add_sig(pluck(midi(m + 12), dur=dd * 1.6 + 0.4, bright=0.5, body=0.7), tt + 0.012, 0.27, 0.2, 0.4)
# low strings + choir swell
string_pad([midi(38), midi(45)], 5.1, 2.9, amp=0.70, cutoff=520, attack=0.5, release=0.5, vib=0.002)
string_pad([midi(50), midi(53), midi(57), midi(62)], 6.15, 1.85, amp=0.66, cutoff=1500, attack=0.7, release=0.5, vib=0.003)
choir([midi(50), midi(57), midi(62), midi(65)], 6.3, 1.7, amp=0.50, attack=0.9, release=0.5, vowel=0.0)
# dagu drums — heartbeat growing into charge
drums3 = [
    (5.30, 0.55, 58, -0.2, 0.35), (5.95, 0.50, 58, 0.1, 0.4), (6.42, 0.60, 56, -0.1, 0.5),
    (6.72, 0.46, 58, 0.25, 0.5), (6.94, 0.52, 58, -0.25, 0.6), (7.18, 0.70, 54, 0.1, 0.7),
    (7.50, 0.58, 58, -0.15, 0.7), (7.72, 0.52, 58, 0.2, 0.8), (7.87, 0.66, 54, 0.0, 0.85),
]
for tt, aa, ff, pp, hh in drums3:
    add_dagu(tt, f0=ff, amp=aa, pan=pp, dur=1.2, hard=hh, send=0.25)
# rim / woodblock ticks for tension
for tt in [6.52, 6.62, 6.83, 7.06, 7.10, 7.38, 7.44, 7.62, 7.66, 7.78, 7.94]:
    n = int(0.06 * SR); t = sec(n)
    s = bandpass(rng.standard_normal(n), 900, 2600) * np.exp(-t * 65) * 0.18 + np.sin(2 * math.pi * 520 * t) * np.exp(-t * 88) * 0.10
    add(s, tt, 1.0, rng.uniform(-0.5, 0.5), 0.25)
# heroic dizi melody over the ascent
dizi3 = [
    (5.62, 0.52, 74, 0.42, 0.03), (6.15, 0.34, 77, 0.40, 0.0), (6.50, 0.56, 81, 0.46, 0.014),
    (7.08, 0.44, 84, 0.46, 0.008), (7.52, 0.30, 81, 0.40, 0.0), (7.82, 0.26, 84, 0.46, 0.01),
]
for tt, dd, m, aa, bb in dizi3:
    add_sig(dizi(midi(m), dd, amp=aa, bend=bb, vib_depth=0.008, breath=0.38), tt, 1.0, -0.12, 0.46)
# gold scales shimmering as they appear along the body (6.1–7.7)
scale_shimmer(6.15, 1.6, density=22, amp=0.28, f_lo=2800, f_hi=8200, pan_width=0.65)
# rising tension swell toward cloud wipe
cymbal_swell(7.05, 0.95, amp=0.50, reverse=True, pan=0.15)
whoosh(7.45, 0.70, amp=0.50, f0=300, f1=3800, curve=0.7, pan_from=-0.3, pan_to=0.3, send=0.3)

# ----------------------------------------------------------------------------
# ACT IV — 8.0–12.0s : Cloud whiteout -> dragon charges camera -> ROAR (climax)
# ----------------------------------------------------------------------------
# cloud envelope at 8.0: muffled boom, airy wash
sub_boom(8.02, amp=0.55, f0=40, dur=2.2, send=0.2)
whoosh(7.95, 1.25, amp=0.50, f0=220, f1=1500, curve=0.7, pan_from=-0.4, pan_to=0.4, send=0.42)
# low heartbeat pulse inside cloud
for tt, aa in [(8.30, 0.42), (8.72, 0.48), (9.08, 0.58)]:
    add_dagu(tt, f0=46.0, amp=aa, pan=0.0, dur=1.5, hard=0.35, send=0.28)
# tension string tremolo-like riser (repeated short notes increasing density)
for i, tt in enumerate([8.2, 8.55, 8.82, 9.02, 9.18, 9.32, 9.44, 9.55, 9.64, 9.72, 9.79]):
    m = 50 if tt < 9.0 else (53 if tt < 9.4 else 57)
    add_sig(pluck(midi(m), dur=0.9, bright=0.55, body=0.6), tt, 0.22 + i * 0.025, -0.3 + 0.06 * i, 0.3)
string_pad([midi(38), midi(45), midi(50)], 8.15, 1.9, amp=0.55, cutoff=420, attack=0.8, release=0.4, vib=0.002)
# riser toward the reveal
whoosh(8.92, 1.50, amp=0.82, f0=160, f1=5200, curve=1.55, pan_from=0.35, pan_to=-0.2, send=0.34)
cymbal_swell(9.25, 1.18, amp=0.52, reverse=True, pan=-0.2)
for tt, aa, hh in [(9.10, 0.42, 0.4), (9.36, 0.5, 0.5), (9.56, 0.58, 0.6), (9.72, 0.62, 0.7), (9.84, 0.70, 0.8), (9.93, 0.76, 0.9), (9.99, 0.84, 0.95)]:
    add_dagu(tt, f0=52.0 + (tt - 9.0) * 4, amp=aa, pan=0.25 * math.sin(tt * 7), dur=1.1, hard=hh, send=0.22)
# music hits the climax at ~10.05–10.6
add_dagu(10.03, f0=50.0, amp=1.0, pan=0.0, dur=2.2, hard=1.0, send=0.3)
sub_boom(10.03, amp=0.95, f0=40, dur=2.8, send=0.22)
add_gong(10.06, f0=82.0, dur=4.2, amp=0.58, pan=0.1, send=0.5, bright=0.7)
# giant chord progression bed: Dm -> Bb -> C -> Dm
string_pad([midi(38), midi(50), midi(57), midi(62), midi(65)], 10.0, 1.0, amp=0.85, cutoff=1900, attack=0.22, release=0.4, vib=0.004)
string_pad([midi(34), midi(46), midi(53), midi(58), midi(62), midi(65)], 10.85, 0.55, amp=0.82, cutoff=2100, attack=0.18, release=0.35, vib=0.004)
string_pad([midi(36), midi(48), midi(55), midi(60), midi(64), midi(67)], 11.30, 0.50, amp=0.84, cutoff=2300, attack=0.15, release=0.35, vib=0.004)
choir([midi(50), midi(57), midi(62), midi(65), midi(69)], 10.02, 1.75, amp=0.72, attack=0.28, release=0.55, vowel=0.0)
choir([midi(38), midi(50), midi(57), midi(62)], 11.10, 0.8, amp=0.55, attack=0.26, release=0.45, vowel=1.0)
# melodic brass-like string lead during the charge
for tt, dd, m, aa in [(10.12, 0.46, 62, 0.58), (10.55, 0.34, 65, 0.60), (10.88, 0.34, 69, 0.64), (11.22, 0.42, 72, 0.68), (11.62, 0.45, 74, 0.72)]:
    string_pad([midi(m), midi(m + 12) * 0.5], tt, dd, amp=aa * 0.58, cutoff=2400, attack=0.05, release=0.2, vib=0.004)
# approaching wind + dragon inhale
whoosh(10.20, 1.35, amp=0.66, f0=190, f1=1900, curve=0.75, pan_from=-0.4, pan_to=0.4, send=0.3)
# THE ROAR (10.58–12.1)
dragon_roar(10.56, dur=1.52, amp=1.0)
# shockwave low pulse at 10.62
sub_boom(10.62, amp=1.0, f0=34, dur=2.6, send=0.28)
add_gong(10.64, f0=64.0, dur=3.2, amp=0.38, pan=-0.15, send=0.5, bright=0.85)
# aftershock booms rolling through 11.4–12.0
for tt, aa in [(11.05, 0.58), (11.36, 0.50), (11.64, 0.56), (11.86, 0.62)]:
    add_dagu(tt, f0=48.0, amp=aa, pan=-0.3 + 0.2 * math.sin(tt * 9), dur=1.4, hard=0.85, send=0.26)
# particles: gold sparkles & ink splatter
scale_shimmer(10.60, 1.30, density=40, amp=0.38, f_lo=3000, f_hi=9000, pan_width=0.85)
for _ in range(14):
    tt = 10.6 + rng.uniform(0, 1.1)
    n = int(0.09 * SR); t = sec(n)
    s = bandpass(rng.standard_normal(n), 350, 2400) * np.exp(-t * 48)
    add(s * rng.uniform(0.08, 0.20), tt, 1.0, rng.uniform(-0.7, 0.7), 0.3)
# lead-in to the body run (11.8–12.1)
whoosh(11.72, 0.55, amp=0.78, f0=2600, f1=180, curve=0.7, pan_from=0.5, pan_to=-0.5, sharp=True, send=0.28)
for tt, aa in [(11.96, 0.80), (12.02, 0.66)]:
    add_dagu(tt, f0=54.0, amp=aa, pan=0.1, dur=1.0, hard=0.9, send=0.2)

# ----------------------------------------------------------------------------
# ACT V — 12.0–14.0s : Riding the body — driving percussion, wind, scale rustle
# ----------------------------------------------------------------------------
# stereo wind rush sweeping side to side
for i, (tt, dd, f0, f1, pf, pt, aa) in enumerate([
    (12.00, 0.95, 260, 2300, -0.6, 0.6, 0.66), (12.75, 0.85, 1800, 420, 0.5, -0.5, 0.60),
    (13.35, 0.80, 300, 2800, -0.4, 0.5, 0.64)]):
    whoosh(tt, dd, amp=aa, f0=f0, f1=f1, curve=1.0, pan_from=pf, pan_to=pt, sharp=True, send=0.25)
# driving drum pattern
t5 = 12.0
for i in range(16):
    tt = 12.0 + i * 0.125
    if tt > 13.95:
        break
    accent = 1.0 if i % 4 == 0 else (0.72 if i % 2 == 0 else 0.48)
    add_dagu(tt, f0=58.0 if i % 4 else 50.0, amp=0.62 * accent, pan=0.28 * (-1) ** i, dur=0.6, hard=0.75, send=0.18)
# bass ostinato 8th notes
for i in range(16):
    tt = 12.0 + i * 0.125
    if tt > 13.95:
        break
    m = [38, 38, 38, 38, 38, 38, 41, 43, 38, 38, 38, 38, 45, 45, 48, 50][i]
    add_sig(pluck(midi(m), dur=0.5, bright=0.5, body=1.0), tt, 0.34, -0.15, 0.28)
# high strings stabs / suspense line
string_pad([midi(50), midi(57), midi(62), midi(65)], 12.0, 1.9, amp=0.72, cutoff=2100, attack=0.12, release=0.4, vib=0.004)
string_pad([midi(62), midi(65), midi(69), midi(74)], 12.30, 1.55, amp=0.52, cutoff=2600, attack=0.2, release=0.35, vib=0.004)
choir([midi(50), midi(62), midi(69)], 12.05, 1.7, amp=0.55, attack=0.25, release=0.5, vowel=0.0)
# scale rustle: dense tiny metallic ticks panned across
scale_shimmer(12.0, 2.0, density=95, amp=0.42, f_lo=2600, f_hi=8800, pan_width=0.9)
# a dragon growl muted under the rush
dragon_roar(12.25, dur=0.85, amp=0.34)
# final pull-away hit around 14
cymbal_swell(13.55, 0.48, amp=0.48, reverse=True, pan=0.0)
add_dagu(14.02, f0=48.0, amp=0.92, pan=0.0, dur=2.0, hard=0.9, send=0.28)
sub_boom(14.02, amp=0.82, f0=38, dur=2.4, send=0.22)
whoosh(13.86, 1.05, amp=0.68, f0=3200, f1=140, curve=0.75, pan_from=0.4, pan_to=-0.3, sharp=True, send=0.3)

# ----------------------------------------------------------------------------
# ACT VI — 14.0–17.0s : Dragon dissolves into ink; music folds back; enso brush
# ----------------------------------------------------------------------------
add_gong(14.06, f0=90.0, dur=3.4, amp=0.42, pan=0.1, send=0.5, bright=0.35)
# sustained resolving Bb -> C -> Dm (soft)
string_pad([midi(34), midi(46), midi(53), midi(58), midi(62)], 14.15, 0.9, amp=0.66, cutoff=1350, attack=0.4, release=0.6, vib=0.003)
string_pad([midi(36), midi(48), midi(55), midi(60), midi(64)], 14.95, 0.7, amp=0.58, cutoff=1200, attack=0.45, release=0.6, vib=0.003)
string_pad([midi(38), midi(50), midi(57), midi(62), midi(65)], 15.6, 1.2, amp=0.55, cutoff=1000, attack=0.5, release=0.8, vib=0.003)
choir([midi(50), midi(57), midi(62)], 14.45, 1.7, amp=0.40, attack=0.7, release=0.9, vowel=1.0)
# descending guzheng gliss (dissolving gold)
desc = [86, 84, 81, 79, 77, 74, 72, 69, 67, 65, 62, 60]
for i, m in enumerate(desc):
    tt = 14.45 + i * 0.105
    add_sig(pluck(midi(m), dur=2.0, bright=0.72, body=0.5), tt, 0.27 - 0.010 * i, 0.55 - 0.075 * i, 0.5)
# gold scales turning to dust
scale_shimmer(14.25, 1.9, density=36, amp=0.34, f_lo=2600, f_hi=8200, pan_width=0.85)
# soft low drum pulse on descent
for tt, aa in [(14.55, 0.42), (15.30, 0.32), (16.05, 0.26)]:
    add_dagu(tt, f0=44.0, amp=aa, pan=0.0, dur=1.8, hard=0.3, send=0.32)
# brush drawing the enso circle (15.55–16.98)
brush_stroke(15.50, 0.70, amp=0.72, weight=0.75, pan=-0.12)
brush_stroke(16.15, 0.85, amp=0.62, weight=0.55, pan=0.12)
# soft breathy flute reprise, distant
add_sig(dizi(midi(69), 1.1, amp=0.26, bend=-0.006, vib_depth=0.008, breath=0.5), 15.82, 1.0, -0.22, 0.55)
add_sig(dizi(midi(74), 0.85, amp=0.24, bend=0.006, vib_depth=0.008, breath=0.5), 16.80, 1.0, 0.12, 0.55)

# ----------------------------------------------------------------------------
# ACT VII — 17.0–20.0s : Calligraphy 墨龙, seal, final guqin harmonics
# ----------------------------------------------------------------------------
# low pad support (very soft D minor open fifth)
string_pad([midi(38), midi(50), midi(57)], 17.0, 2.0, amp=0.36, cutoff=700, attack=0.7, release=1.2, vib=0.002)
choir([midi(50), midi(57)], 17.15, 1.5, amp=0.22, attack=0.8, release=1.2, vowel=1.0)
# brush strokes for 墨 and 龙 (each character written in several gestures)
brush_events = [
    # 墨 (17.08–17.95)
    (17.05, 0.16, 0.71, 0.62, -0.08), (17.20, 0.13, 0.62, 0.55, -0.02), (17.32, 0.16, 0.68, 0.60, 0.04),
    (17.47, 0.13, 0.60, 0.52, 0.06), (17.59, 0.14, 0.63, 0.56, 0.02), (17.72, 0.14, 0.68, 0.60, 0.02),
    (17.85, 0.14, 0.70, 0.64, 0.05),
    # 龙 (18.02–18.95)
    (18.02, 0.17, 0.72, 0.64, -0.05), (18.18, 0.20, 0.74, 0.66, -0.02), (18.38, 0.17, 0.66, 0.58, 0.06),
    (18.55, 0.15, 0.68, 0.60, 0.02), (18.69, 0.13, 0.74, 0.66, 0.0), (18.82, 0.12, 0.62, 0.55, 0.04),
]
for (tt, dd, aa, ww, pp) in brush_events:
    brush_stroke(tt, dd, amp=aa, weight=ww, pan=pp + 0.03)
# seal stamp at 19.03
seal_stamp(19.03, amp=0.92, pan=0.12)
# final guqin harmonics: D5, A5, D6, A6 fading
add_sig(guqin_harmonic(midi(74), 3.4, 0.55, -0.15), 18.96, 1.0, -0.15, 0.58)
add_sig(guqin_harmonic(midi(81), 3.2, 0.38, 0.18), 19.26, 1.0, 0.18, 0.6)
add_sig(guqin_harmonic(midi(86), 2.8, 0.28, -0.08), 19.52, 1.0, -0.08, 0.62)
add_sig(guqin_harmonic(midi(93), 1.8, 0.14, 0.2), 19.76, 1.0, 0.2, 0.6)
add_sig(pluck(midi(38), dur=2.6, bright=0.22, body=1.2, slide=0.0, vib=0.4), 19.10, 0.34, 0.0, 0.5)
# floating gold dust chimes
for _ in range(18):
    tt = rng.uniform(17.3, 19.85)
    add_sig(chime(rng.choice([midi(86), midi(93), midi(98), midi(100), midi(105)]), dur=1.4, amp=0.06, pan=rng.uniform(-0.7, 0.7), inharm=rng.uniform(-0.004, 0.004)), tt, 1.0, rng.uniform(-0.7, 0.7), 0.65)

# ----------------------------------------------------------------------------
# reverb (convolution with synthetic decaying stereo IR), master
# ----------------------------------------------------------------------------
def make_ir(dur=3.4, decay=2.6, predelay=0.018, seed=1):
    r = np.random.default_rng(seed)
    n = int(dur * SR)
    t = sec(n)
    nz = r.standard_normal(n)
    ir = nz * np.exp(-t * decay * 3.2 / dur)
    ir = lowpass(ir, 5200, 2)
    ir = highpass(ir, 140, 2)
    # early reflections
    for d, a in [(0.021, 0.45), (0.037, 0.32), (0.055, 0.26), (0.083, 0.20), (0.119, 0.15)]:
        idx = int((d + predelay) * SR)
        if idx < n:
            ir[idx] += a
    pre = int(predelay * SR)
    ir = np.concatenate([np.zeros(pre), ir])[:n]
    ir /= np.sqrt(np.sum(ir ** 2) + 1e-9)
    return ir

irL = make_ir(dur=3.6, decay=2.4, seed=11)
irR = make_ir(dur=3.6, decay=2.4, seed=29)
revL = signal.fftconvolve(sendL, irL, mode='full')[:N]
revR = signal.fftconvolve(sendR, irR, mode='full')[:N]

# duck the reverb a touch in the densest moment to keep clarity
tfull = sec(N)
duck = 1.0 - 0.20 * smooth_curve(tfull, [(0, 0), (10.0, 0), (10.6, 1.0), (11.9, 1.0), (12.4, 0.4), (14.0, 0.3), (14.4, 0.0), (20, 0)])
outL = mixL + revL * 0.52 * duck
outR = mixR + revR * 0.52 * duck

# tiny stereo glue / width
mid = (outL + outR) * 0.5
side = (outL - outR) * 0.5
side = highpass(side, 180, 2) * 1.05
outL = mid + side
outR = mid - side

# global fade in/out
fade = np.clip(tfull / 0.06, 0, 1) * np.clip((DUR - tfull) / 0.55, 0, 1) ** 1.2
outL *= fade
outR *= fade

# gentle bus saturation then peak normalize
outL = np.tanh(outL * 1.18) / 1.18
outR = np.tanh(outR * 1.18) / 1.18
peak = max(np.max(np.abs(outL)), np.max(np.abs(outR)), 1e-9)
gain = 0.955 / peak
outL *= gain
outR *= gain
print("peak before norm %.3f, gain %.3f, rms L/R %.4f/%.4f" % (peak, gain, np.sqrt(np.mean(outL ** 2)), np.sqrt(np.mean(outR ** 2))))

out_path = sys.argv[1] if len(sys.argv) > 1 else 'audio.wav'
inter = np.empty(N * 2, dtype=np.int16)
inter[0::2] = np.clip(outL * 32767.0, -32768, 32767).astype(np.int16)
inter[1::2] = np.clip(outR * 32767.0, -32768, 32767).astype(np.int16)
with wave.open(out_path, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(inter.tobytes())
print("wrote", out_path, "duration", N / SR)
