"""Fetches one of the published sets, night by night: of every recording only the heart, the movement and the stages stay.

    python fetch.py <set> [--workers 4] [--rate 15] [--only <pattern>]

`rate` is how many megabytes a second all workers together may take. What is already there is not fetched again,
so a broken run can simply be started anew. Licences and sources of the sets are in README.md."""
import argparse
import json
import os
import re
import tempfile
import urllib.parse
import zipfile
import zoneinfo
from concurrent.futures import ProcessPoolExecutor, as_completed

import numpy as np

import sources
from sources import DATA, EPOCH, N1, N2, N3, REM, UNKNOWN, W, Edf, FarZip, fetch, geneactiv

PHYSIONET = 'https://physionet-open.s3.amazonaws.com'
FILES = {}


def keep(which, name, **found):
    path = f'{DATA}/{which}/{name}.npz'
    np.savez(path + '.part.npz', **found)
    os.replace(path + '.part.npz', path)


def listed(prefix):
    """The files PhysioNet has under a name."""
    keys, more = [], ''
    while True:
        page = fetch(f'{PHYSIONET}/?list-type=2&prefix={prefix}{more}').decode()
        keys += re.findall('<Key>([^<]*)</Key>', page)
        following = re.search('<NextContinuationToken>([^<]*)<', page)
        if not following:
            return keys
        more = '&continuation-token=' + urllib.parse.quote(following[1])


def checksums(base, name):
    return {path: digest for digest, path in (line.split(None, 1) for line in fetch(f'{base}/{name}').decode().splitlines() if line.strip())}


def archive(url):
    """An archive far away; what is in it is read once in each worker."""
    if url not in FILES:
        FILES[url] = FarZip(url)
    return FILES[url]


def thirds(fine):
    """Scored every twenty seconds: three parts make a minute, and each half of it takes the part it holds whole."""
    return fine[:len(fine) // 3 * 3].reshape(-1, 3)[:, [0, 2]].reshape(-1)


# ---- the PhysioNet challenge of 2018 ----

CINC = f'{PHYSIONET}/challenge-2018/1.0.0/training'


def cinc_names():
    return fetch(f'{CINC}/RECORDS').decode().replace('/', '').split()


def cinc(name):
    import wfdb
    if 'cinc' not in FILES:
        FILES['cinc'] = checksums(CINC, 'SHA256SUMS')
    with tempfile.TemporaryDirectory() as place:
        with open(f'{place}/{name}.arousal', 'wb') as file:
            file.write(fetch(f'{CINC}/{name}/{name}.arousal', FILES['cinc'].get(f'{name}/{name}.arousal')))
        note = wfdb.read_annotations(f'{place}/{name}.arousal')
    signal = np.frombuffer(fetch(f'{CINC}/{name}/{name}.mat', FILES['cinc'].get(f'{name}/{name}.mat')), '<i2', offset=24).reshape(-1, 13)
    stages = np.full(len(signal) // (200 * EPOCH), UNKNOWN, np.int8)
    for sample, what in zip(note.sample, note.aux_note):
        if what in (codes := {'W': W, 'N1': N1, 'N2': N2, 'N3': N3, 'R': REM}):
            stages[int(round(sample / (200 * EPOCH))):] = codes[what]
    keep('cinc', name, ecg=signal[:, 12].copy(), rate=200, stages=stages)


# ---- BOAS ----

BOAS = 'https://s3.amazonaws.com/openneuro.org/ds005555'


def boas_names():
    with open(f'{DATA}/boas/participants.tsv', 'wb') as file:
        file.write(fetch(f'{BOAS}/participants.tsv'))
    return [str(number) for number in range(1, 129)]


def boas(name):
    stem = f'{BOAS}/sub-{name}/eeg/sub-{name}_task-Sleep_acq-'
    head, *rows = [line.split('\t') for line in fetch(f'{stem}psg_events.tsv').decode().splitlines()]
    onsets = np.array([float(row[head.index('onset')]) for row in rows])
    assert onsets[0] == 0 and np.allclose(np.diff(onsets), EPOCH)
    found = {'onset': 0.0, 'human': np.array([int(float(row[head.index('stage_hum')])) for row in rows], np.int8)}
    for which in ('psg', 'headband'):
        edf = Edf(fetch(f'{stem}{which}_eeg.edf'))
        for index, label in enumerate(edf.labels):
            rate = edf.rate(index)
            if label in ('PSG_PULSE', 'HB_PULSE'):
                found[label], found[label + '_rate'] = edf.raw(index).copy(), rate
            elif label == 'PSG_BEAT':
                found[label] = edf.physical(index)[int(rate) // 2::int(rate)]
            elif label in ('HB_IMU_1', 'HB_IMU_2', 'HB_IMU_3'):
                values, step = edf.physical(index), int(round(rate / 32))
                found[label] = values[:len(values) // step * step].reshape(-1, step).mean(axis=1).astype(np.float32)
    keep('boas', name, **found)


# ---- HMC, CAP and UCDDB ----

def hmc_names():
    return [key for key in listed('hmc-sleep-staging/1.1/recordings/') if re.search(r'SN\d+\.edf$', key)]


def cap_names():
    # Only the sixteen healthy people; the rest are patients.
    return [key for key in listed('capslpdb/1.0.0/n') if re.search(r'/n\d+\.edf$', key)]


def ucddb_names():
    return [key for key in listed('ucddb/1.0.0/') if key.endswith('.rec')]


def hmc_stages(text, seconds, _):
    codes = {'W': W, 'N1': N1, 'N2': N2, 'N3': N3, 'R': REM}
    rows = [line.split(',') for line in text.splitlines()[1:] if line.strip()]
    scored = [(float(row[2]), float(row[3]), row[4].strip()[12:]) for row in rows if row[4].strip().startswith('Sleep stage ')]
    first = scored[0][0] % EPOCH
    stages = np.full(int((seconds - first) // EPOCH), UNKNOWN, np.int8)
    for at, length, stage in scored:
        begin = int(round((at - first) / EPOCH))
        stages[begin:begin + max(1, int(round(length / EPOCH)))] = codes.get(stage, UNKNOWN)
    return stages, first


def cap_stages(text, seconds, start):
    codes = {'S0': W, 'S1': N1, 'S2': N2, 'S3': N3, 'S4': N3, 'REM': REM}
    began = int(start[9:11]) * 3600 + int(start[12:14]) * 60 + int(start[15:17])
    scored = []
    for line in text.splitlines():
        event, at = re.search(r'\tSLEEP-([A-Z0-9]+)\t', line), re.search(r'\t(\d\d?)[:.](\d\d)[:.](\d\d)\t', line)
        if event and at:
            moment = (int(at[1]) * 3600 + int(at[2]) * 60 + int(at[3]) - began) % 86400
            # A scoring that begins before the recording would wrap around to the end of the day.
            scored.append((moment - 86400 if moment > 80000 else moment, event[1]))
    length = int(np.median(np.diff([at for at, _ in scored])))
    assert length in (20, 30), f'scored every {length} s'
    first = scored[0][0] % length
    fine = np.full(int((seconds - first) // length), UNKNOWN, np.int8)
    for at, event in scored:
        place = (at - first) / length
        if 0 <= place < len(fine) and abs(place - round(place)) < 0.04:
            fine[int(round(place))] = codes.get(event, UNKNOWN)
    return thirds(fine) if length == 20 else fine, first


def ucddb_stages(text, seconds, _):
    codes = {0: W, 1: REM, 2: N1, 3: N2, 4: N3, 5: N3}
    return np.array([codes.get(int(value), UNKNOWN) for value in text.split()], np.int8)[:int(seconds // EPOCH)], 0


def with_ecg(which, key, ending, stages_of):
    text = fetch(f'{PHYSIONET}/{key[:-4]}{ending}').decode('latin-1')
    edf = Edf(fetch(f'{PHYSIONET}/{key}'))
    heart = [index for index, label in enumerate(edf.labels) if re.search('ecg|ekg', label, re.I)]
    if not heart:
        return f'no ECG among {edf.labels}'
    pick = max(heart, key=edf.rate)
    stages, first = stages_of(text, edf.seconds, edf.start)
    keep(which, os.path.basename(key)[:-4], ecg=edf.raw(pick).copy(), rate=edf.rate(pick), stages=stages, first=first)


def hmc(key): return with_ecg('hmc', key, '_sleepscoring.txt', hmc_stages)
def cap(key): return with_ecg('cap', key, '.txt', cap_stages)
def ucddb(key): return with_ecg('ucddb', key, '_stage.txt', ucddb_stages)


# ---- the healthy half of the Dreem Open Datasets ----

DREEM = 'https://zenodo.org/api/records/15900394/files/dodh.zip/content'
SCORERS = 'https://api.github.com/repos/Dreem-Organization/dreem-learning-evaluation/contents/scorers/dodh'


def dodh_names():
    # The archive has what the five who scored a night agreed on. What each of them said lies next to the code of the paper.
    os.makedirs(f'{DATA}/dodh/scorers', exist_ok=True)
    for person in range(1, 6):
        for file in json.loads(fetch(f'{SCORERS}/scorer_{person}')):
            path = f"{DATA}/dodh/scorers/{person}_{os.path.basename(file['name'])}"
            if not os.path.exists(path):
                body = fetch(file['download_url'])
                with open(path, 'wb') as out:
                    out.write(body)
    return [name for name in archive(DREEM).files if name.endswith('.h5') and '__MACOSX' not in name]


def dodh(name):
    import h5py
    with tempfile.NamedTemporaryFile(dir=f'{DATA}/dodh', suffix='.part') as whole:
        for piece in archive(DREEM).pieces(name):
            whole.write(piece)
        whole.flush()
        with h5py.File(whole.name) as h5:
            keep('dodh', os.path.basename(name)[:-3], ecg=h5['signals/emg/ECG'][()], rate=250, stages=h5['hypnogram'][()].astype(np.int8))


# ---- two sets worn by people at home or asleep in a laboratory with an Apple Watch ----

BIDS = 'https://physionet.org/content/bidsleep-dataset/get-zip/1.0.1/'


def bids_names():
    nights = [name for name in archive(BIDS).files if name.endswith('labels.mat')]
    # One night of everybody first, then the second, and so on.
    return sorted(nights, key=lambda name: (int(name.split('/')[-2]), name))


def bids(name):
    folder = name.rsplit('/', 1)[0]
    stem = '_'.join(folder.split('/')[-2:])
    for small in ('labels.mat', 'hr.csv'):
        with open(f'{DATA}/bids/{stem}_{small}', 'wb') as file:
            file.write(archive(BIDS).read(f'{folder}/{small}'))
    lines = archive(BIDS).read(f'{folder}/motion.csv').split(b'\n')
    rows = np.array([line.split(b',') for line in lines[1:] if line.count(b',') == 3], dtype=np.float64)
    at, first, mean = sources.by_second(rows[:, 0], rows[:, 1:])
    keep('bids', f'{stem}_motion.csv', at=at, first=first, mean=mean)


ACCEL = f'{PHYSIONET}/sleep-accel/1.0.0'


def accel_names():
    return [re.search(r'(\d+)_', key)[1] for key in listed('sleep-accel/1.0.0/labels/') if key.endswith('.txt')]


def accel(name):
    table = lambda kind, what, comma: np.array([line.split(comma) for line in fetch(f'{ACCEL}/{kind}/{name}_{what}.txt').decode().splitlines()], np.float64)
    labels, heart, moves = table('labels', 'labeled_sleep', None), table('heart_rate', 'heartrate', ','), table('motion', 'acceleration', None)
    codes = {0: W, 1: N1, 2: N2, 3: N3, 4: N3, 5: REM}
    stages = np.full(int(labels[-1, 0] // EPOCH) + 1, UNKNOWN, np.int8)
    stages[(labels[:, 0] // EPOCH).astype(int)] = [codes.get(int(value), UNKNOWN) for value in labels[:, 1]]
    seconds = len(stages) * EPOCH
    found = {'stages': stages, 'slow_at': heart[:, 0], 'slow': heart[:, 1]}
    at, first, mean = sources.by_second(moves[:, 0], moves[:, 1:])
    here = (at >= 0) & (at < seconds)
    for key, values in (('down', first), ('down_mean', mean)):
        found[key] = np.full((seconds, 3), np.nan, np.float32)
        found[key][at[here]] = values[here]
    keep('accel', name, **found)


# ---- COVISLEEP and AAUWSS ----

ZENODO = 'https://zenodo.org/api/records'
COVI = f'{ZENODO}/10527276/files/raw_edfs.zip/content'
AAU = f'{ZENODO}/16919071/files/Aalborg%20University%20Wearable%20Sleep%20Study%20(AAUWSS).zip/content'
CHANNELS = {'ECG': 'ecg', 'Pulse Waveform': 'finger', 'X Axis': 'x', 'Y Axis': 'y', 'Z Axis': 'z'}


def of_laboratory(which, name, url):
    edf = Edf(archive(url).read(name))
    found = {'start': edf.start, 'seconds': edf.seconds}
    for index, label in enumerate(edf.labels):
        if label in CHANNELS:
            key = CHANNELS[label]
            found[key] = edf.raw(index).copy() if key in ('ecg', 'finger') else edf.physical(index)
            found[key + '_rate'] = edf.rate(index)
    keep(which, os.path.basename(name)[:-4], **found)


def covi_names():
    with open(f'{DATA}/covi/annotations.zip', 'wb') as file:
        file.write(fetch(f'{ZENODO}/10527276/files/annotations.zip/content'))
    return [name for name in archive(COVI).files if name.endswith('.edf')]


def covi(name): of_laboratory('covi', name, COVI)


def aau_names():
    # The .pkl files are left alone: reading one means running it.
    return [name for name in archive(AAU).files if re.match(r'(annotations/.*\.xlsx|edfs/.*\.edf|empatica/.*/(ACC|BVP|HR|IBI)\.csv)$', name)]


def aau(name):
    if name.endswith('.edf'):
        return of_laboratory('aau', name, AAU)
    with open(f"{DATA}/aau/{name.split('/', 1)[1].replace('/', '_')}", 'wb') as file:
        file.write(archive(AAU).read(name))


# ---- PSGWatch ----

WARSAW = 'https://danebadawcze.uw.edu.pl/api'


def psgw_names():
    about = json.loads(fetch(f'{WARSAW}/datasets/:persistentId/?persistentId=doi:10.58132/DCQYO1'))
    files = {file['dataFile']['filename']: file['dataFile']['id'] for file in about['data']['latestVersion']['files']}
    with open(f'{DATA}/psgw/files.json', 'w') as file:
        json.dump(files, file)
    if not os.path.exists(f'{DATA}/psgw/actigraphy.zip'):
        with open(f'{DATA}/psgw/actigraphy.zip', 'wb') as file:
            file.write(fetch(f"{WARSAW}/access/datafile/{files['actigraphy.zip']}"))
    return [name[:-len('.obci.tag')] for name in files if name.endswith('.obci.tag')]


def psgw(name):
    with open(f'{DATA}/psgw/files.json') as file:
        files = json.load(file)
    of = lambda ending: f'{WARSAW}/access/datafile/{files[name + ending]}'
    about, scoring = fetch(of('.obci.xml')).decode(), fetch(of('.obci.tag')).decode()
    channels = re.findall('<rs:label>([^<]*)</rs:label>', about)
    rate, frames, start = (float(re.search(f'{what}>([^<]*)<', about)[1]) for what in ('samplingFrequency', 'sampleCount', 'firstSampleTimestamp'))
    codes = {'wake': W, 's1': N1, 's2': N2, 's3': N3, 's4': N3, 'rem': REM}
    pages = [(float(at), float(length), stage.lower()) for stage, at, length in re.findall('<tag type="PAGE" name="([^"]*)"[^>]*position="([^"]*)" length="([^"]*)"', scoring)]
    length = pages[0][1]
    fine = np.full(int(frames / rate // length), UNKNOWN, np.int8)
    for at, _, stage in pages:
        if at / length < len(fine):
            fine[int(round(at / length))] = codes.get(stage, UNKNOWN)
    stages = thirds(fine) if length == 20 else fine
    found = {'stages': stages, 'rate': rate, 'start': start}
    with zipfile.ZipFile(f'{DATA}/psgw/actigraphy.zip') as wrists:
        for number, wrist in enumerate(sorted(n for n in wrists.namelist() if re.search(rf'{re.escape(name)}(?![0-9]).*\.bin$', n))):
            at, first, mean = geneactiv(wrists.read(wrist), zoneinfo.ZoneInfo('Europe/Warsaw'))
            place = np.round(at - start).astype(np.int64)
            here = (place >= 0) & (place < len(stages) * EPOCH)
            for key, values in ((f'down{number}', first), (f'down_mean{number}', mean)):
                found[key] = np.full((len(stages) * EPOCH, 3), np.nan, np.float32)
                found[key][place[here]] = values[here]
            found[f'wrist{number}'], found[f'seen{number}'] = os.path.basename(wrist), here.sum() / (len(stages) * EPOCH)
    # One channel of float32 frames, taken out as they come: whole, this file has over a gigabyte.
    heart, rest, width = next(i for i, c in enumerate(channels) if re.search('ekg|ecg', c, re.I)), b'', 4 * len(channels)
    kept = []
    for piece in sources.stream(of('.obci.raw')):
        body = rest + piece
        whole = len(body) // width * width
        kept.append(np.frombuffer(body[:whole], '<f4').reshape(-1, len(channels))[:, heart].copy())
        rest = body[whole:]
    ecg = np.concatenate(kept)
    assert len(ecg) == frames
    ecg -= np.median(ecg)
    found['ecg'] = np.clip(np.rint(ecg / max(1e-9, np.percentile(np.abs(ecg), 99.5)) * 6000), -32768, 32767).astype(np.int16)
    keep('psgw', name, **found)


SETS = {name: (globals()[name + '_names'], globals()[name]) for name in ('cinc', 'boas', 'hmc', 'cap', 'ucddb', 'dodh', 'bids', 'accel', 'covi', 'aau', 'psgw')}


def there(which, name):
    """Whether a night has already been fetched."""
    stem = re.sub(r'\.(edf|rec|h5)$', '', os.path.basename(name))
    if which == 'bids':
        stem = '_'.join(name.split('/')[-3:-1]) + '_motion.csv'
    if which == 'aau' and not name.endswith('.edf'):
        return os.path.exists(f"{DATA}/aau/{name.split('/', 1)[1].replace('/', '_')}")
    return os.path.exists(f'{DATA}/{which}/{stem}.npz')


def one(which, name, rate):
    sources.pace['rate'] = rate
    return SETS[which][1](name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('set', choices=SETS)
    parser.add_argument('--workers', type=int, default=4)
    parser.add_argument('--rate', type=float, default=15)
    parser.add_argument('--only', default='')
    a = parser.parse_args()
    os.makedirs(f'{DATA}/{a.set}', exist_ok=True)
    sources.pace['rate'] = a.rate * 1e6
    names = [name for name in SETS[a.set][0]() if re.search(a.only, name)]
    todo = [name for name in names if not there(a.set, name)]
    print(f'{len(names)} files, {len(names) - len(todo)} of them already here', flush=True)
    with ProcessPoolExecutor(a.workers) as pool:
        jobs = {pool.submit(one, a.set, name, a.rate * 1e6 / a.workers): name for name in todo}
        for done, job in enumerate(as_completed(jobs), 1):
            try:
                said = job.result()
                print(f'{done} of {len(todo)} {jobs[job]}' + (f': {said}' if said else ''), flush=True)
            except Exception as problem:
                print('FAILED', jobs[job], repr(problem)[:300], flush=True)
