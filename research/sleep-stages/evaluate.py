"""Trained networks on nights they have not seen.

    python evaluate.py <run,run,...> <set> [<set> ...] [--how full,nomove,onlypulse,lost30] [--as none|<set>,...] [--wrist]

Runs trained with --fold are each asked only about the people kept apart from them. --as draws the lines between
stages as some laboratories do. --wrist goes the whole way of the phone: from the seconds of the wrist, by finding the
night in them, to the minutes of it."""
import argparse

import numpy as np
import torch

import nights as N
from model import four, network
from score import line, report
from sources import DATA, EPOCH
from stillness import STEP, night_in
from strapform import beat_records, inputs


def lossy(night, share, seed=1):
    """The same night with some of its beats lost in stretches of up to a few minutes, and the rest a little off."""
    rng = np.random.default_rng(seed)
    seconds, beats = len(night['stages']) * EPOCH, []
    for times in night['beats']:
        lost = np.zeros(seconds + 10, bool)
        while lost.mean() < share:
            at = rng.integers(0, seconds)
            lost[at:at + int(np.exp(rng.uniform(np.log(5), np.log(300))))] = True
        kept = times[~lost[np.clip(times.astype(int), 0, len(lost) - 1)]]
        beats.append(np.sort(kept + rng.normal(0, 0.008, len(kept))))
    return {**night, 'beats': beats}


def shown(night, how, crop):
    if how.startswith('lost'):
        night = lossy(night, int(how[4:]) / 100)
    return N.shown(night, crop=crop, moves=how != 'nomove', only_pulse=how == 'onlypulse', heart=1 if how == 'finger' else 0)


def told(nets, some, how='full', crop=20, way=None):
    """(stages as scored, how likely each was) of every night, from `crop` half minutes before its first sleep on."""
    truth, out = [], []
    with torch.no_grad(), torch.autocast('cuda', torch.bfloat16):
        for begin in range(0, len(some), 12):
            batch = [(torch.from_numpy(x), torch.from_numpy(y.copy()), 0) for x, y in (shown(night, how, crop) for night in some[begin:begin + 12])]
            x, _, _, lengths = N.together(batch)
            shares = sum(four(torch.softmax(net(x.cuda(), lengths).float() + (0 if way is None else way), -1)) for net in nets) / len(nets)
            for row, (_, y, _) in zip(shares.cpu().numpy(), batch):
                out.append(row[:len(y)])
                truth.append(N.FOUR[y.numpy()])
    return truth, out


def whole_way(nets, night, down):
    """A night as the phone would tell it, next to what was scored, in minutes: asleep, deep, REM; and asleep by lying still alone.
    None where more than a quarter of an hour was not scored, or the movement is missing for more than a twentieth of the
    night: the phone does without such nights too."""
    truth = night['stages']
    asleep = np.flatnonzero(truth > 0)
    written = np.isfinite(down[asleep[0] * EPOCH:(asleep[-1] + 1) * EPOCH, 0]).sum()
    if (truth < 0).sum() > 30 or written < 0.95 * (asleep[-1] + 1 - asleep[0]) * EPOCH:
        return None
    heart = N.told(*night['slow'], len(truth) * EPOCH) if 'slow' in night else N.told_by_beats(night['beats'][0], len(truth) * EPOCH, 8)
    # Whether something was worn is told by its own pulse. Where the heart was measured on the chest, it was worn.
    found = night_in(down, heart if 'slow' in night else None)
    if found is None:
        return None
    start, end, asleep = found
    first, last = start * STEP, end * STEP
    last -= (last - first) % EPOCH
    second = ms = None
    if night['beats']:
        times = night['beats'][0]
        second, ms = beat_records(times[(times >= first - 5) & (times < last)] - first)
        second, ms = second[second < last - first], ms[second < last - first]
    x = inputs(second, ms, down[first:last], last - first, np.round(heart[first:last]))
    with torch.no_grad():
        shares = sum(four(torch.softmax(net(torch.from_numpy(x)[None].cuda()).float(), -1))[0] for net in nets).cpu().numpy() / len(nets)
    minutes = shares.sum(0) / 2
    return {'person': night['person'], 'real': [(truth > 0).sum() / 2, (truth == 2).sum() / 2, (truth == 3).sum() / 2],
            'said': [minutes[1:].sum(), minutes[2], minutes[3]], 'still': asleep.sum() * STEP / 60}


def asked(runs, sets, **how):
    """Nights of each set with the networks that may be asked about them: those that have not learnt from them."""
    kept = {run: torch.load(f'{DATA}/runs/{run}.pt', map_location='cpu', weights_only=True) for run in runs}
    nets = {run: network(run) for run in runs}
    for which in sets:
        groups = {}
        for night in N.load([which], **how):
            fitting = tuple(run for run in runs if which not in kept[run]['sets'] or kept[run]['fold'] == N.fold_of(night['person']))
            if fitting:
                groups.setdefault(fitting, []).append(night)
        yield which, [([nets[run] for run in fitting], [kept[run]['sets'] for run in fitting], some) for fitting, some in groups.items()]


def way_of(net, sets, named):
    """The habits of some laboratories, to be added to what a network says."""
    habits = net.habits - net.habits.mean(0)
    return habits[[sets.index(name) for name in named if name in sets]].mean(0)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('runs')
    parser.add_argument('sets', nargs='+')
    parser.add_argument('--how', default='full,nomove,onlypulse,lost30')
    parser.add_argument('--as', dest='named', default='none')
    parser.add_argument('--wrist', action='store_true')
    a = parser.parse_args()
    for which, groups in asked(a.runs.split(','), a.sets):
        if a.wrist:
            rows = [whole_way(nets, night, down) for nets, _, some in groups for night in some for down in night['down'][:1]]
            rows = [row for row in rows if row]
            real, said = (np.array([row[key] for row in rows]) for key in ('real', 'said'))
            still = np.array([row['still'] for row in rows])
            print(f'{which}: {len(rows)} nights from the wrist. Asleep by lying still off {np.abs(still - real[:, 0]).mean():.0f} ({(still - real[:, 0]).mean():+.0f}) minutes;',
                  '; '.join(f'{stage} off {np.abs(said[:, k] - real[:, k]).mean():.0f} ({(said[:, k] - real[:, k]).mean():+.0f}), the mean {np.abs(real[:, k] - real[:, k].mean()).mean():.0f}, r {np.corrcoef(real[:, k], said[:, k])[0, 1]:.2f}' for k, stage in enumerate(('asleep', 'deep', 'REM'))), flush=True)
            continue
        for how in a.how.split(','):
            for named in a.named.split(','):
                nights, truth, shares = [], [], []
                for nets, sets, some in groups:
                    some = [n for n in some if (how != 'nomove' or n['down']) and (not how.startswith('lost') or n['beats']) and (how != 'finger' or len(n['beats']) > 1)]
                    if some:
                        way = None if named == 'none' else way_of(nets[0], sets[0], named.split('+'))
                        t, s = told(nets, some, how, way=way)
                        nights, truth, shares = nights + some, truth + t, shares + s
                if nights:
                    print(line(f'{which} {how}' + ('' if named == 'none' else f' as {named}'), report(nights, truth, shares)), flush=True)
