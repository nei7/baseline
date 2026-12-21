"""Whether the scoring of a night and its sensors go by the same clock. A network that has not seen the night tells its
stages from the heart and the arm; if they fit clearly better some time away, one of the clocks was off.

    python align.py <run,run,...> <set> [<set> ...]

Each night is shown only to the runs that did not learn from it. What is found is written to clocks.json, which
nights.py reads. Also printed for each set: where the pulse alone and the movement alone fit best, which is how the
clock of BIDSleep was found to be off as a whole."""
import json
import os
import sys

import numpy as np

import nights as N
from evaluate import asked, told
from score import confusion, kappa
from sources import DATA

STEP, NEAR, FAR = 10, 300, 7200
PLACES = np.arange(-FAR, FAR + 1, STEP)


def fits(truth, shares):
    """Mean log share given to what was scored, with the sensors read from each of PLACES on. `shares[d]` was read from second d * STEP on."""
    out, known = np.full(len(PLACES), -9.0), truth >= 0
    logs = [np.log(np.maximum(part, 1e-3)) for part in shares]
    for k, ahead in enumerate(PLACES):
        epochs, s = ahead // 30, logs[(ahead % 30) // STEP]
        i = np.arange(max(0, -epochs), min(len(truth), len(s) - epochs))
        i = i[known[i]]
        if len(i) > 200 and len(i) > 0.5 * known.sum():
            out[k] = s[i + epochs, truth[i]].mean()
    return out


def agreement(truth, shares, ahead):
    """Kappa with the sensors read from `ahead` on."""
    epochs, said = ahead // 30, shares[(ahead % 30) // STEP].argmax(1)
    i = np.arange(max(0, -epochs), min(len(truth), len(said) - epochs))
    return kappa(confusion(truth[i], said[i + epochs]))


def only(night, what):
    if what == 'movement':
        return {key: value for key, value in {**night, 'beats': []}.items() if key != 'slow'}
    return {**night, 'down': []} if what == 'pulse' else night


if __name__ == '__main__':
    found = {}
    for which, groups in asked(sys.argv[1].split(','), sys.argv[2:], as_written=True):
        whole, count = {}, 0
        for nets, _, some in groups:
            for what in ('both', 'pulse', 'movement'):
                part = [night for night in some if what == 'both' or night['down']]
                if not part:
                    continue
                read = [told(nets, [N.read_from(only(night, what), d * STEP) for night in part], crop=10 ** 6)[1] for d in range(30 // STEP)]
                for k, night in enumerate(part):
                    curve = fits(night['stages'], [r[k] for r in read])
                    whole.setdefault(what, []).append(curve)
                    if what != 'both':
                        continue
                    near = np.abs(PLACES) <= NEAR
                    best = int(PLACES[near][curve[near].argmax()])
                    if curve.max() - curve[near].max() > 0.3:
                        # Far away only when it fits much better there, and then well.
                        best = int(PLACES[curve.argmax()])
                        if agreement(night['stages'], [r[k] for r in read], best) < 0.4:
                            print(f"{night['name']} seems to have the scoring of another night")
                            continue
                    gain = curve[PLACES == best][0] - curve[PLACES == 0][0]
                    if abs(best) >= 60 and gain >= 0.05:
                        found[night['name']], count = best, count + 1
        print(f"{which}: {count} of {len(whole['both'])} clocks put right; best for all together:",
              ', '.join(f'{what} {PLACES[np.mean(curves, axis=0).argmax()]:+d} s' for what, curves in whole.items()), flush=True)
    path = f'{DATA}/clocks.json'
    kept = {}
    if os.path.exists(path):
        with open(path) as file:
            kept = {name: by for name, by in json.load(file).items() if name.split('-')[0] not in sys.argv[2:]}
    with open(path, 'w') as file:
        json.dump(dict(sorted({**kept, **found}.items())), file, indent=0)
