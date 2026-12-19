"""Nights for training: loaded once, and changed a little every time they are shown."""
import glob
import hashlib
import json
import os

import numpy as np
import torch

from sources import DATA, EPOCH
from strapform import CHANNELS, RATE, beat_records, inputs

# Wake, light, deep, REM, out of W, N1, N2, N3, REM.
FOUR = np.array([0, 1, 1, 2, 3, -1], np.int64)

# Nights nobody should learn from: S22 is S6 under another name, and the scoring of the other three seems to belong to another night.
LEFT_OUT = {'covi-S22_PSG', 'covi-T1_24_PSG', 'covi-T2_24_PSG', 'bids-Bidslab68_2'}


def fold_of(person, folds=5):
    """All nights of a person are in the same fold, and always in the same one."""
    return int(hashlib.sha256(person.encode()).hexdigest(), 16) % folds


def read_from(night, by):
    """The same night with its sensors read from `by` seconds on (before the first second when `by` is below zero): that
    is where its scoring begins. Where nothing was measured it is not known."""
    if not by:
        return night
    changed = {**night, 'beats': [beats - by for beats in night['beats']]}
    if 'slow' in night:
        changed['slow'] = (night['slow'][0] - by, night['slow'][1])
    changed['down'] = []
    for down in night['down']:
        slid = np.full_like(down, np.nan)
        slid[max(0, -by):len(down) - max(0, by)] = down[max(0, by):len(down) - max(0, -by)]
        changed['down'].append(slid)
    return changed


def load(sets, least=0.6, as_written=False):
    """Nights of these sets, when their pulse is known for `least` of the time. Where a clock was off it is put right (align.py)."""
    clocks = f'{DATA}/clocks.json'
    shifts = {}
    if not as_written and os.path.exists(clocks):
        with open(clocks) as file:
            shifts = json.load(file)
    found = []
    for path in sorted(glob.glob(f'{DATA}/nights/*.npz')):
        name = os.path.basename(path)[:-4]
        which = name.split('-')[0]
        if which not in sets or name.endswith('.part') or name in LEFT_OUT:
            continue
        kept = np.load(path)
        scored = kept['stages']
        night = {
            'name': name,
            'set': which,
            'person': f"{which}-{kept['person']}",
            'stages': FOUR[scored],
            'five': scored.astype(np.int64),
            'beats': [kept[key].astype(np.float64) for key in ('beats', 'finger') if key in kept.files and kept[key + '_caught'] >= least],
            'down': [kept[key].astype(np.float32) for key in ('down', 'down_mean', 'down_other', 'down_other_mean') if key in kept.files],
        }
        if 'slow_at' in kept.files:
            night['slow'] = (kept['slow_at'].astype(np.float64), kept['slow'].astype(np.float32))
        # Two hours of sleep at least, and more known than not.
        if (night['beats'] or 'slow' in night) and (night['stages'] > 0).sum() >= 240 and (night['stages'] >= 0).mean() >= 0.5:
            found.append(read_from(night, shifts.get(name, 0)))
    return found


def spoil(times, rng, seconds, moved=None):
    """What an optical sensor does to the beats of a heart: it places them a little off, misses some, and loses them
    for a while, above all when the arm moves. On some nights that is hardly anything, on others most of the night."""
    times = times + rng.random()
    if rng.random() < 0.75:
        times = times + rng.normal(0, np.exp(rng.uniform(np.log(1), np.log(22))) / 1000, len(times))
    keep = np.ones(len(times), bool)
    if rng.random() < 0.5:
        keep &= rng.random(len(times)) >= rng.uniform(0, 0.06)
    lost = np.zeros(seconds + 2, bool)
    if moved is not None and rng.random() < 0.4:
        # Around the moments the arm moved.
        for at in np.flatnonzero(moved > rng.uniform(0.02, 0.3)):
            lost[at:at + int(rng.integers(3, 45))] = True
    luck = rng.random()
    share = 0 if luck < 0.35 else rng.uniform(0, 0.1) if luck < 0.6 else rng.uniform(0.1, 0.7)
    longest = np.exp(rng.uniform(np.log(20), np.log(900)))
    for _ in range(4000):
        if lost.mean() >= share:
            break
        at = int(rng.integers(0, seconds))
        lost[at:at + int(np.exp(rng.uniform(np.log(3), np.log(longest))))] = True
    keep &= ~lost[np.clip(times.astype(np.int64), 0, seconds + 1)]
    for _ in range(rng.poisson(1.5)):
        # A stretch in which the beats are there, but guessed.
        begin = rng.uniform(0, seconds)
        inside = (times > begin) & (times < begin + np.exp(rng.uniform(np.log(5), np.log(240))))
        times = np.where(inside, times + rng.normal(0, 0.09, len(times)), times)
    times = np.sort(times[keep])
    return times[np.concatenate([[True], np.diff(times) > 0.2])] if len(times) else times


def told(at, values, seconds):
    """The pulse each second, as a sensor would tell it that knew it at these moments: 0 where it knew none for long."""
    if len(at) < 2:
        return np.zeros(seconds)
    points = np.arange(seconds) + 0.5
    after = np.searchsorted(at, points, side='right')
    before = np.clip(after - 1, 0, len(at) - 2)
    width = at[before + 1] - at[before]
    inside = (after > 0) & (after < len(at)) & (width <= 30)
    share = (points - at[before]) / np.maximum(width, 1e-6)
    return np.where(inside, values[before] + share * (values[before + 1] - values[before]), 0)


def told_by_beats(times, seconds, window):
    """The mean pulse of the last beats, in whole numbers: what a sensor goes on telling where it loses single beats."""
    gaps = np.diff(times)
    good = (gaps > 0.3) & (gaps < 2)
    if good.sum() <= 60:
        return None
    at, values = times[1:][good], 60 / gaps[good]
    sums = np.concatenate([[0], np.cumsum(values)])
    low = np.maximum(0, np.arange(len(values)) + 1 - window)
    return np.round(told(at, (sums[1:] - sums[low]) / (np.arange(len(values)) + 1 - low), seconds))


def shown(night, rng=None, heart=0, moves=True, crop=None, only_pulse=False):
    """(inputs, stages) of a night. With `rng` a changed one; without it as it was measured, from `crop` half minutes
    before the first sleep to as many after the last."""
    stages = night['stages']
    first, last = 0, len(stages)
    asleep = np.flatnonzero(stages > 0)
    if rng is not None:
        if rng.random() < 0.7:
            # The phone begins where the arm came to rest, and ends where it began to move about.
            first = max(0, asleep[0] - int(rng.integers(0, 61)))
            last = min(last, asleep[-1] + 1 + int(rng.integers(0, 41)))
        if rng.random() < 0.15:
            first = max(0, min(asleep[-1] - 120, first + int(rng.integers(0, 121))))
    elif crop is not None:
        first, last = max(0, asleep[0] - crop), min(last, asleep[-1] + 1 + crop)
    seconds, begin = (last - first) * EPOCH, first * EPOCH
    down = None
    if night['down'] and moves:
        down = night['down'][int(rng.integers(len(night['down']))) if rng is not None else 0][begin:begin + seconds]
        if len(down) < seconds:
            down = np.concatenate([down, np.full((seconds - len(down), 3), np.nan, np.float32)])
    second = ms = pulse = None
    if night['beats']:
        times = night['beats'][int(rng.integers(len(night['beats']))) if rng is not None else min(heart, len(night['beats']) - 1)]
        times = times[(times >= begin - 5) & (times < begin + seconds)] - begin
        if rng is None or rng.random() < 0.6 or only_pulse:
            pulse = told_by_beats(times, seconds, int(rng.integers(5, 16)) if rng is not None else 8)
        if not only_pulse and not (rng is not None and pulse is not None and rng.random() < 0.13):
            if rng is not None:
                # A head does not move like an arm, so there the two are not tied together.
                arm = down if night['set'] != 'boas' else None
                spoilt = spoil(times, rng, seconds, None if arm is None else np.nan_to_num(np.sqrt((np.diff(arm, axis=0) ** 2).sum(1))))
                times = spoilt if len(spoilt) >= 10 else times
            second, ms = beat_records(times)
            second, ms = second[second < seconds], ms[second < seconds]
    elif 'slow' in night:
        pulse = told(night['slow'][0] - begin, night['slow'][1], seconds)
    if rng is not None and down is not None:
        luck = rng.random()
        if luck < 0.13:
            down = None
        elif luck < 0.18:
            second = ms = pulse = None
    if rng is not None and down is not None:
        if rng.random() < 0.3:
            # A sensor that tells the mean of the last seconds, and not where it is right now.
            width = int(rng.integers(2, 6))
            sums = np.cumsum(np.concatenate([np.zeros((width, 3)), np.nan_to_num(down)]), axis=0)
            down = np.where(np.isfinite(down), (sums[width:] - sums[:-width]) / width, np.nan)
        down = down * np.exp(rng.normal(0, 0.35)) + rng.normal(0, rng.uniform(0, 0.006), down.shape)
    if rng is not None and rng.random() < 0.1:
        # Off the wrist for a while, or the strap was empty: nothing at all was written down.
        begin = int(rng.integers(0, seconds))
        end = begin + int(np.exp(rng.uniform(np.log(30), np.log(2400))))
        if second is not None:
            keep = (second < begin) | (second >= end)
            second, ms = second[keep], ms[keep]
        if pulse is not None:
            pulse[begin:end] = 0
        if down is not None:
            down = down.copy()
            down[begin:end] = np.nan
    return inputs(second, ms, down, seconds, pulse), night['five'][first:last]


class Nights(torch.utils.data.Dataset):
    def __init__(self, nights, train, seed=0, longest=1320, **how):
        self.nights, self.train, self.seed, self.longest, self.how = nights, train, seed, longest, how

    def __len__(self):
        return len(self.nights)

    def __getitem__(self, index):
        index, turn = index if isinstance(index, tuple) else (index, 0)
        rng = np.random.default_rng([self.seed, turn, index]) if self.train else None
        x, y = shown(self.nights[index], rng, **self.how)
        if self.train and len(y) > self.longest:
            cut = int(rng.integers(0, len(y) - self.longest + 1))
            x, y = x[:, cut * EPOCH * RATE:(cut + self.longest) * EPOCH * RATE], y[cut:cut + self.longest]
        return torch.from_numpy(x), torch.from_numpy(y.copy()), index


def together(batch):
    """Nights of different lengths side by side, filled up at the end."""
    longest = max(len(y) for _, y, _ in batch)
    x = torch.zeros(len(batch), len(CHANNELS), longest * EPOCH * RATE)
    y = torch.full((len(batch), longest), -1)
    for i, (a, b, _) in enumerate(batch):
        x[i, :, :a.shape[1]], y[i, :len(b)] = a, b
    return x, y, torch.tensor([i for _, _, i in batch]), torch.tensor([len(b) for _, b, _ in batch])


class Order(torch.utils.data.Sampler):
    """Every night once a turn, with those of similar length together, so that little is filled up."""

    def __init__(self, nights, size, seed):
        self.lengths, self.size, self.seed, self.turn = np.array([len(night['stages']) for night in nights]), size, seed, 0

    def __len__(self):
        return (len(self.lengths) + self.size - 1) // self.size

    def __iter__(self):
        rng = np.random.default_rng([self.seed, 7, self.turn])
        order = np.argsort(self.lengths * rng.uniform(0.9, 1.1, len(self.lengths)))
        batches = [order[i:i + self.size] for i in range(0, len(order), self.size)]
        rng.shuffle(batches)
        for batch in batches:
            yield [(int(i), self.turn * 100003 + k) for k, i in enumerate(batch)]
        self.turn += 1
