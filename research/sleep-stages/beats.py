"""Moments of heartbeats, in seconds, from an ECG or from an optical sensor."""
import numpy as np
from scipy.signal import butter, sosfiltfilt, resample_poly
from scipy.ndimage import maximum_filter1d, median_filter
from sleepecg import detect_heartbeats


def from_ecg(ecg, rate):
    """Moments of the R waves. Where many get lost the night is gone through once more, made equally high throughout, and the better one counts."""
    ecg = np.asarray(ecg, np.float64)
    if ecg.std() == 0:
        return np.zeros(0)
    clean = sosfiltfilt(butter(2, [5, min(40, rate * 0.45)], 'band', fs=rate, output='sos'), ecg)
    seconds = len(ecg) / rate
    first = sharpened(detect_heartbeats(ecg, rate), clean, rate)
    if caught(first, seconds) > 0.97:
        return first
    second = sharpened(detect_heartbeats(levelled(clean, rate), rate), clean, rate)
    return second if caught(second, seconds) > caught(first, seconds) else first


def levelled(clean, rate):
    """The signal with its beats about equally high all night, whatever the electrode did, and nothing much higher than a beat."""
    width = int(2 * rate)
    if len(clean) < 31 * width:
        return clean
    rows = np.abs(clean[:len(clean) // width * width]).reshape(-1, width)
    high = median_filter(np.percentile(rows, 98, axis=1), 31, mode='nearest')
    usual = np.interp(np.arange(len(clean)), (np.arange(len(high)) + 0.5) * width, high)
    return np.clip(clean / np.maximum(usual, 1e-9), -4, 4)


def sharpened(at, clean, rate):
    """Each beat moved onto the nearest extreme of the filtered signal, whichever way the R wave points in this recording,
    and placed between two samples by a parabola through three of them."""
    near = int(round(0.06 * rate))
    at = at[(at > near + 1) & (at < len(clean) - near - 2)].astype(np.int64)
    if len(at) < 10:
        return np.zeros(0)
    around = clean[at[:, None] + np.arange(-near, near + 1)]
    up = np.median(around.max(axis=1)) >= np.median(-around.min(axis=1))
    around = around if up else -around
    at = at + around.argmax(axis=1) - near
    peak = clean if up else -clean
    a, b, c = peak[at - 1], peak[at], peak[at + 1]
    bend = a - 2 * b + c
    shift = np.where(bend < 0, 0.5 * (a - c) / np.where(bend == 0, 1, bend), 0)
    return np.unique((at + np.clip(shift, -0.5, 0.5)) / rate)


def periods(slope, rate):
    """About how long a beat takes, every four seconds: after how long the wave looks like itself again."""
    width, step = int(10 * rate), int(4 * rate)
    low, high = int(0.36 * rate), int(1.7 * rate)
    starts = np.arange(0, max(1, len(slope) - width), step)
    found = np.full(len(starts), np.nan)
    for index, start in enumerate(starts):
        piece = slope[start:start + width]
        wide = np.fft.rfft(piece - piece.mean(), 2 * width)
        like = np.fft.irfft(np.abs(wide) ** 2)[:high + 2]
        if like[0] <= 0: continue
        like = like / like[0] / (1 - np.arange(high + 2) / width)
        peaks = np.flatnonzero((like[low:high] >= like[low - 1:high - 1]) & (like[low:high] > like[low + 1:high + 1])) + low
        if not len(peaks) or like[peaks].max() < 0.25: continue
        # Twice as long fits about as well; the shortest that does is the beat.
        found[index] = peaks[like[peaks] >= 0.93 * like[peaks].max()][0] / rate
    known = np.isfinite(found)
    if known.sum() < 3:
        return starts / rate + 5, np.full(len(starts), 0.9)
    filled = np.interp(np.arange(len(starts)), np.flatnonzero(known), found[known])
    padded = np.pad(filled, 4, mode='edge')
    return starts / rate + 5, np.median(np.lib.stride_tricks.sliding_window_view(padded, 9), axis=1)


def rises(slope, rate):
    """The steepest moment of each beat, when blood rushes in upwards."""
    peaks = np.flatnonzero((slope[1:-1] > 0) & (slope[1:-1] >= slope[:-2]) & (slope[1:-1] > slope[2:])) + 1
    if len(peaks) < 10:
        return peaks
    at, length = periods(slope, rate)
    apart = 0.62 * np.interp(peaks / rate, at, length) * rate
    usual = maximum_filter1d(slope, int(2.5 * rate))[peaks]
    peaks, apart = peaks[slope[peaks] > 0.22 * usual], apart[slope[peaks] > 0.22 * usual]
    # The steepest first; what comes closer to one that is taken than a beat may is a part of the same beat.
    taken = np.zeros(len(slope) + 1, bool)
    kept = []
    for index in np.argsort(-slope[peaks], kind='stable'):
        peak, near = peaks[index], int(apart[index])
        if not taken[max(0, peak - near):peak + near + 1].any():
            taken[peak] = True
            kept.append(peak)
    return np.sort(np.array(kept, np.int64))


def from_pulse(wave, rate):
    """The steepest rise of each pulse wave: the sharpest thing about it, and the least moved by noise."""
    wave = np.asarray(wave, np.float64)
    if wave.std() == 0:
        return np.zeros(0)
    if rate > 100:
        wave, rate = resample_poly(wave, 1, int(rate // 64)), rate / int(rate // 64)
    clean = sosfiltfilt(butter(3, [0.5, 8], 'band', fs=rate, output='sos'), wave)
    slope = np.gradient(clean) * rate
    best = (-1.0, np.zeros(0))
    # Some sensors write more blood as more light, others as less. The right way up the beats follow one another evenly.
    for way in (slope, -slope):
        at = rises(way, rate)
        at = at[(at > 0) & (at < len(way) - 1)]
        if len(at) < 10:
            continue
        a, b, c = way[at - 1], way[at], way[at + 1]
        bend = a - 2 * b + c
        times = (at + np.clip(np.where(bend < 0, 0.5 * (a - c) / np.where(bend == 0, 1, bend), 0), -0.5, 0.5)) / rate
        gaps = np.diff(times)
        # The evenness of the whole, and how little it wavers from beat to beat where it is even.
        good = sound(times)
        if good.sum() < 10:
            continue
        mark = gaps[good].sum() / times[-1] - np.median(np.abs(np.diff(gaps))) / 2
        if mark > best[0]:
            best = (mark, times)
    return best[1]


def sound(times):
    """Which of the times between beats follow from the ones around: the share of them says how good the record is."""
    gaps = np.diff(times)
    if len(gaps) < 7:
        return np.zeros(len(gaps), bool)
    padded = np.pad(gaps, 2, mode='edge')
    usual = np.median(np.lib.stride_tricks.sliding_window_view(padded, 5), axis=1)
    return (gaps >= 0.3) & (gaps <= 2.0) & (np.abs(gaps - usual) <= 0.2 * usual)


def caught(times, seconds):
    """The share of a recording in which the beats follow one another as those of a heart do."""
    times = times[(times > 0) & (times < seconds)]
    return float(np.diff(times)[sound(times)].sum() / seconds) if len(times) > 9 else 0.0
