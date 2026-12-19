"""Every recording as one small file: when the heart beat, which way was down each second, and the stages.

    python build.py [<set> ...] [--workers 4]

Of the raw recordings nothing more is used after this."""
import argparse
import csv
import datetime
import glob
import io
import os
import re
import zipfile
import zoneinfo
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.io import loadmat
from scipy.signal import resample_poly

from beats import caught, from_ecg, from_pulse
from sources import DATA, EPOCH, N1, N2, N3, REM, UNKNOWN, W, xlsx_rows


def night(stages, person, healthy, beats=None, finger=None, **more):
    """`beats` are those of the main sensor, `finger` those of a second one. Moments are in seconds from the first half minute scored."""
    found = {'stages': np.asarray(stages, np.int8), 'person': person, 'healthy': healthy, **{key: value for key, value in more.items() if value is not None}}
    for key, values in (('beats', beats), ('finger', finger)):
        if values is not None:
            found[key], found[key + '_caught'] = values, caught(values, len(stages) * EPOCH)
    return found


def clock(text, zone):
    """'24.03.23 22.48.39' of an EDF as a moment of the Unix clock."""
    return datetime.datetime.strptime(text, '%d.%m.%y %H.%M.%S').replace(tzinfo=zoneinfo.ZoneInfo(zone)).timestamp()


def placed(at, values, seconds):
    """Readings of whole seconds put where they belong; not a number where there was none."""
    out = np.full((seconds, 3), np.nan, np.float32)
    here = (at >= 0) & (at < seconds)
    out[at[here]] = values[here]
    return out


def seconds_of(axes, rate, shift, seconds):
    """Of a movement sensor: the first reading in each second and the mean of all. It began `shift` seconds before the scoring."""
    whole = np.stack(axes, axis=1).astype(np.float32)
    rate = int(round(rate))
    whole = whole[:len(whole) // rate * rate].reshape(-1, rate, 3)
    at = np.round(np.arange(len(whole)) - shift).astype(np.int64)
    return placed(at, whole[:, 0], seconds), placed(at, whole.mean(axis=1), seconds)


# ---- an ECG and nothing more ----

def ecg(which, path, healthy):
    kept = np.load(path)
    rate = float(kept['rate'])
    first = float(kept['first']) if 'first' in kept.files else 0.0
    beats = from_ecg(kept['ecg'], int(round(rate))) * (round(rate) / rate) - first
    return night(kept['stages'], stem(path), healthy, beats[beats > -5])


def cinc(path): return ecg('cinc', path, False)
def hmc(path): return ecg('hmc', path, False)
def ucddb(path): return ecg('ucddb', path, False)
def cap(path): return ecg('cap', path, True)
def dodh(path): return ecg('dodh', path, True)


# ---- the forehead and the finger ----

def boas(path):
    kept = np.load(path)
    with open(f'{DATA}/boas/participants.tsv') as file:
        person = next(row for row in csv.DictReader(file, delimiter='\t') if row['participant_id'] == f'sub-{stem(path)}')
    stages = np.where((kept['human'] < 0) | (kept['human'] > 4), UNKNOWN, kept['human'])
    seconds = len(stages) * EPOCH
    beats, finger = (from_pulse(kept[name], float(kept[name + '_rate'])) if name in kept.files else None for name in ('HB_PULSE', 'PSG_PULSE'))
    if beats is None and finger is None:
        return None
    more = {}
    if 'HB_IMU_1' in kept.files:
        more['down'], more['down_mean'] = seconds_of([kept[f'HB_IMU_{axis}'] for axis in (1, 2, 3)], 32, 0, seconds)
    found = night(stages, 'p' + person['pid'], True, beats, finger, **more)
    if beats is not None and finger is not None and not 0.85 < len(beats) / max(1, len(finger)) < 1.18:
        # One of them counts waves that are no beats, or misses every other. The recorder wrote a pulse down too.
        told = kept['PSG_BEAT'] if 'PSG_BEAT' in kept.files else np.zeros(0)
        told = told[(told > 30) & (told < 180)]
        if len(told) > 3600:
            wrong = [key for key in ('beats', 'finger') if not 0.85 < len(found[key]) / seconds * 60 / np.median(told) < 1.18]
        else:
            wrong = ['finger' if found['beats_caught'] > found['finger_caught'] else 'beats']
        for key in wrong:
            found[key + '_caught'] = 0.0
    return found


# ---- the wrist, with an Apple Watch ----

# In BIDSleep the watch is about 50 seconds ahead of the scoring: its pulse and its movement say so alike, each on its
# own, and those of sleep-accel, the same kind of watch, are not (align.py).
AHEAD = 50


def bids(path):
    start = path[:-len('_labels.mat')]
    labels = loadmat(path)
    began = datetime.datetime.strptime(str(np.asarray(labels['recStart']).ravel()[0]), '%Y-%m-%d %H:%M:%S')
    began = began.replace(tzinfo=zoneinfo.ZoneInfo('America/New_York')).timestamp() - AHEAD
    stages = np.asarray(labels['expert_label']).ravel().astype(np.int8)
    stages[stages > 4] = UNKNOWN
    seconds = len(stages) * EPOCH
    rows = []
    with open(start + '_hr.csv') as file:
        for line in file:
            try:
                rows.append([float(value) for value in line.split(',')])
            except ValueError:
                pass
    rows = np.array([row for row in rows if len(row) == 2 and row[1] > 0])
    at, order = np.unique(rows[:, 0] - began, return_index=True)
    here = (at > -60) & (at < seconds + 60)
    more = {}
    if os.path.exists(start + '_motion.csv.npz'):
        kept = np.load(start + '_motion.csv.npz')
        place = np.round(kept['at'] - began).astype(np.int64)
        more = {'down': placed(place, kept['first'], seconds), 'down_mean': placed(place, kept['mean'], seconds)}
    return night(stages, os.path.basename(start).split('_')[0], True, slow_at=at[here], slow=rows[order, 1][here], **more)


def accel(path):
    kept = np.load(path)
    return night(kept['stages'], stem(path), True, **{key: kept[key] for key in ('slow_at', 'slow', 'down', 'down_mean')})


# ---- the finger and the chest ----

def covi(path):
    """The scoring is in a table of its own, by the clock."""
    kept = np.load(path)
    name = stem(path).replace('_PSG', '')
    with zipfile.ZipFile(f'{DATA}/covi/annotations.zip') as tables:
        text = tables.read(f'cleaned_csv/{name}_Hypnogramme.csv').decode('utf-8', 'replace')
    hour, minute, second = (int(part) for part in str(kept['start'])[9:].split('.'))
    began = hour * 3600 + minute * 60 + second
    codes = {'Wake': W, 'N1': N1, 'N2': N2, 'N3': N3, 'REM': REM}
    scored = []
    for row in csv.DictReader(io.StringIO(text)):
        found = re.search(r'(\d\d?):(\d\d):(\d\d)', row['Time'])
        at = (int(found[1]) * 3600 + int(found[2]) * 60 + int(found[3]) - began + 43200) % 86400 - 43200
        if scored and at < scored[-1][0] - 43200:
            at += 86400
        # In French wake is "Eveil", with a letter that got lost.
        scored.append((at, W if row['Sleep Stage'].endswith('veil') else codes.get(row['Sleep Stage'], UNKNOWN)))
    first = scored[0][0]
    length = min(int((float(kept['seconds']) - first) // EPOCH), int(round((scored[-1][0] - first) / EPOCH)) + 1)
    stages = np.full(max(0, length), UNKNOWN, np.int8)
    for at, stage in scored:
        place = int(round((at - first) / EPOCH))
        if 0 <= place < length:
            stages[place] = stage
    beats = from_ecg(kept['ecg'], int(round(float(kept['ecg_rate'])))) - first if 'ecg' in kept.files else None
    finger = from_pulse(kept['finger'], int(round(float(kept['finger_rate'])))) - first if 'finger' in kept.files else None
    down = seconds_of([kept[axis] for axis in 'xyz'], float(kept['x_rate']), first, len(stages) * EPOCH) if 'x' in kept.files else (None, None)
    return night(stages, name, False, beats, finger, down=down[0], down_mean=down[1])


# ---- an ECG and both wrists ----

def psgw(path):
    kept = np.load(path)
    signal, rate = (resample_poly(kept['ecg'].astype(np.float64), 1, 2), kept['rate'] / 2) if kept['rate'] >= 500 else (kept['ecg'], kept['rate'])
    # Two sensors lay next to each other on each wrist: one of each is taken.
    more = {}
    worn = sorted((str(kept[f'wrist{number}']), number) for number in range(4) if f'down{number}' in kept.files and kept[f'seen{number}'] > 0.5)
    for side, name in (('left', 'down'), ('right', 'down_other')):
        for number in [number for wrist, number in worn if side in wrist][:1]:
            more[name], more[name + '_mean'] = kept[f'down{number}'], kept[f'down_mean{number}']
    return night(kept['stages'], stem(path).replace('-2-2', '-2'), True, from_ecg(signal, int(round(float(rate)))), **more)


# ---- an Empatica E4 on the wrist ----

def aau(path):
    """The wrist goes by its own clock, and the scoring by that of the laboratory; both are right to a few seconds."""
    start = path[:-len('_manual_annotation.xlsx')]
    codes = {'Wake': W, 'N1': N1, 'N2': N2, 'N3': N3, 'REM': REM}
    with open(path, 'rb') as file:
        rows = list(xlsx_rows(file.read()))[1:]
    moments = [datetime.datetime(1899, 12, 30) + datetime.timedelta(seconds=round(float(row['B']) * 86400)) for row in rows]
    at = np.array([moment.replace(tzinfo=zoneinfo.ZoneInfo('Europe/Copenhagen')).timestamp() for moment in moments])
    first, place = at[0], np.round((at - at[0]) / EPOCH).astype(int)
    stages = np.full(place[-1] + 1, UNKNOWN, np.int8)
    stages[place] = [codes.get(row['C'].strip(), UNKNOWN) for row in rows]

    def series(name):
        with open(f'{start}_{name}.csv') as file:
            begins, rate = (float(file.readline().split(',')[0]) for _ in range(2))
            return begins - first, rate, np.loadtxt(file, delimiter=',')

    begins, rate, wave = series('BVP')
    beats = from_pulse(wave, rate) + begins
    began, _, heart = series('HR')
    shift, rate, moves = series('ACC')
    down, mean = seconds_of(list(moves.T / 64), rate, -shift, len(stages) * EPOCH)
    parts = [np.load(part) for part in sorted(glob.glob(start + '*.npz'))]
    ecg = np.concatenate([from_ecg(part['ecg'], int(round(float(part['ecg_rate'])))) + clock(str(part['start']), 'Europe/Copenhagen') - first for part in parts]) if parts else None
    return night(stages, os.path.basename(start), True, beats, slow_at=np.arange(len(heart)) + began, slow=heart, down=down, down_mean=mean, ecg=ecg)


def stem(path):
    return os.path.basename(path)[:-4]


ALL = {'cinc': cinc, 'boas': boas, 'hmc': hmc, 'cap': cap, 'ucddb': ucddb, 'dodh': dodh, 'bids': bids, 'accel': accel, 'covi': covi, 'psgw': psgw, 'aau': aau}
WHERE = {'bids': '*_labels.mat', 'aau': '*_annotation.xlsx'}


def one(which, path):
    name = re.sub(r'(_labels|_manual_annotation)?\.(npz|xlsx|mat)$', '', os.path.basename(path))
    out = f'{DATA}/nights/{which}-{name}.npz'
    if os.path.exists(out):
        return None
    try:
        found = ALL[which](path)
    except Exception as problem:
        return f'FAILED {which}-{name} {problem!r}'
    if found is None:
        return f'{which}-{name}: no heart in it'
    np.savez(out + '.part.npz', **found)
    os.replace(out + '.part.npz', out)
    return None


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('sets', nargs='*', default=list(ALL))
    parser.add_argument('--workers', type=int, default=4)
    a = parser.parse_args()
    os.makedirs(f'{DATA}/nights', exist_ok=True)
    jobs = [(which, path) for which in a.sets for path in sorted(glob.glob(f"{DATA}/{which}/{WHERE.get(which, '*.npz')}")) if '.part' not in path]
    with ProcessPoolExecutor(a.workers) as pool:
        for said in pool.map(one, *zip(*jobs)):
            if said:
                print(said, flush=True)
    print(', '.join(f"{which} {len(glob.glob(f'{DATA}/nights/{which}-*.npz'))}" for which in a.sets), 'nights')
