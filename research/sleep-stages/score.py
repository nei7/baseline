"""How well stages were told: half minute by half minute, and in minutes of a night."""
import numpy as np


def confusion(truth, said):
    known = truth >= 0
    return np.bincount(truth[known] * 4 + said[known], minlength=16).reshape(4, 4)


def kappa(table):
    """Cohen's: 0 is guessing, 1 is full agreement."""
    total = table.sum()
    agreed, chance = np.trace(table) / total, (table.sum(0) * table.sum(1)).sum() / total ** 2
    return (agreed - chance) / (1 - chance) if chance < 1 else 0.0


def minutes(truths, shares):
    """Of each night: the minutes of wake, light, deep and REM as scored, and as the network expects them."""
    real = np.array([[(t == stage).sum() / 2 for stage in range(4)] for t in truths])
    return real, np.array([p[t >= 0].sum(0) / 2 for t, p in zip(truths, shares)])


def within(real, said, people):
    """How well the nights of one person are told apart: the correlation of what is left without each person's mean."""
    real, said, people = np.asarray(real, float).copy(), np.asarray(said, float).copy(), np.asarray(people)
    for person in set(people):
        own = people == person
        real[own] -= real[own].mean()
        said[own] -= said[own].mean()
    return np.corrcoef(real, said)[0, 1] if real.std() and said.std() else np.nan


def report(nights, truths, shares):
    """Everything that is worth knowing of a set, as numbers."""
    tables = [confusion(t, p.argmax(1)) for t, p in zip(truths, shares)]
    whole = sum(tables)
    recall, precision = np.diag(whole) / np.maximum(1, whole.sum(1)), np.diag(whole) / np.maximum(1, whole.sum(0))
    real, said = minutes(truths, shares)
    real, said = (np.column_stack([m[:, 1:].sum(1), m[:, 2], m[:, 3]]) for m in (real, said))
    people = [night['person'] for night in nights]
    found = {
        'nights': len(nights),
        'people': len(set(people)),
        'accuracy': np.trace(whole) / whole.sum(),
        'kappa': kappa(whole),
        'kappa of a night': np.median([kappa(table) for table in tables]),
        'f1': dict(zip(('wake', 'light', 'deep', 'rem'), 2 * recall * precision / np.maximum(1e-9, recall + precision))),
        'confusion': whole.tolist(),
    }
    for column, name in enumerate(('asleep', 'deep', 'rem')):
        r, s = real[:, column], said[:, column]
        found[name] = {
            'minutes': r.mean(),
            'off by': np.abs(s - r).mean(),
            'too many': (s - r).mean(),
            'the mean is off by': np.abs(r - r.mean()).mean(),
            'correlation': np.corrcoef(r, s)[0, 1] if len(r) > 2 else np.nan,
        }
        if len(nights) - len(set(people)) >= 10:
            found[name]['within a person'] = within(r, s, people)
    return found


def line(name, found):
    f1 = ' '.join(f'{key[0].upper()} {value:.2f}' for key, value in found['f1'].items())
    parts = [f"{name:26s} {found['nights']:4d} nights {found['accuracy'] * 100:5.1f}% kappa {found['kappa']:.3f} (a night {found['kappa of a night']:.2f}) F1 {f1}"]
    for stage in ('asleep', 'deep', 'rem'):
        m = found[stage]
        own = f", own {m['within a person']:.2f}" if 'within a person' in m else ''
        parts.append(f"{stage} off {m['off by']:.0f} ({m['too many']:+.0f}), the mean {m['the mean is off by']:.0f}, r {m['correlation']:.2f}{own}")
    return ' | '.join(parts)
