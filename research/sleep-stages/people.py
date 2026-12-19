"""How well people agree on the same nights: each of the five who scored DOD-H against what most of the other four said.

    python people.py

It is the most that can be asked of a network that learnt from what one person had scored."""
import glob
import json
import os

import numpy as np

from nights import FOUR
from score import confusion, kappa
from sources import DATA


def most(others, trust):
    """What most of them said. Where as many said one thing as another, those who agree with the rest more often count."""
    votes = np.zeros((len(others[0]), 4))
    for said, weight in zip(others, trust):
        known = said >= 0
        votes[np.flatnonzero(known), said[known]] += 1 + weight / 100
    return np.where(votes.sum(1) > 0, votes.argmax(1), -1)


if __name__ == '__main__':
    nights = sorted({os.path.basename(path).split('_', 1)[1] for path in glob.glob(f'{DATA}/dodh/scorers/*.json')})
    tables, minutes = [np.zeros((4, 4), int) for _ in range(5)], []
    for name in nights:
        said = []
        for person in range(1, 6):
            with open(f'{DATA}/dodh/scorers/{person}_{name}') as file:
                said.append(FOUR[np.clip(np.array(json.load(file), int), -1, 4)])
        length = min(len(one) for one in said)
        said = [one[:length] for one in said]
        # How much each agrees with each of the others on this night.
        trust = [np.mean([kappa(confusion(np.where(b >= 0, a, -1), np.maximum(b, 0))) for k, b in enumerate(said) if k != i]) for i, a in enumerate(said)]
        for i in range(5):
            rest = most([one for k, one in enumerate(said) if k != i], [t for k, t in enumerate(trust) if k != i])
            both = (rest >= 0) & (said[i] >= 0)
            tables[i] += confusion(rest[both], said[i][both])
            minutes.append([abs(((said[i] == stage) & both).sum() - ((rest == stage) & both).sum()) / 2 for stage in range(4)])
    print(len(nights), 'nights')
    for i, table in enumerate(tables):
        print(f'person {i + 1}: {np.trace(table) / table.sum() * 100:.1f}% kappa {kappa(table):.3f}')
    whole = sum(tables)
    recall, precision = np.diag(whole) / whole.sum(1), np.diag(whole) / whole.sum(0)
    print(f'all: {np.trace(whole) / whole.sum() * 100:.1f}% kappa {kappa(whole):.3f}, F1 of wake, light, deep, REM', np.round(2 * recall * precision / (recall + precision), 2),
          '; minutes off', np.round(np.mean(minutes, axis=0), 0))
