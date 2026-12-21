"""How the phone finds a night: by lying still, after van Hees and others (doi:10.1038/s41598-018-31266-z and
doi:10.1371/journal.pone.0142533). The same steps and numbers as in apps/mobile/lib/domain/strap_sleep.dart."""
import numpy as np

STEP, PER_MINUTE = 5, 12


def runs(marks):
    edges = np.diff(np.concatenate([[0], np.asarray(marks, np.int8), [0]]))
    return list(zip(np.flatnonzero(edges == 1), np.flatnonzero(edges == -1)))


def turns_of(down):
    """By how many degrees the back of the sensor tilted from one five seconds to the next."""
    steps = len(down) // STEP
    piece = down[:steps * STEP].reshape(steps, STEP, 3)
    known = np.isfinite(piece[:, :, 0])
    middle = np.full((steps, 3), np.nan)
    enough = known.sum(1) * 2 > STEP
    # The upper of the two middle ones, as there.
    ordered = np.sort(np.where(known[:, :, None], piece, np.inf), axis=1)
    middle[enough] = ordered[np.flatnonzero(enough), (known.sum(1) // 2)[enough]]
    square = (middle ** 2).sum(1)
    tilt = np.where(square >= 0.25, np.degrees(np.arctan2(middle[:, 2], np.hypot(middle[:, 0], middle[:, 1]))), np.nan)
    turns, last, since = np.full(steps, np.nan), None, 0
    for step in range(steps):
        now = None if np.isnan(tilt[step]) else tilt[step]
        since = since + 1 if now is None else 0
        if since > PER_MINUTE: last = None
        if last is not None: turns[step] = 0 if now is None else abs(now - last)
        if now is not None: last = now
    return turns


def night_in(down, heart=None):
    """(start, end, asleep) in steps of five seconds; None when nobody lay still for long enough."""
    turns = turns_of(down)
    steps = len(turns)
    padded = np.pad(turns, 30, constant_values=np.nan)
    windows = np.lib.stride_tricks.sliding_window_view(padded, 61)
    count = np.isfinite(windows).sum(1)
    usual = np.full(steps, np.nan)
    some = count * 2 >= 60
    usual[some] = np.nanmedian(windows[some], axis=1)
    worn = np.ones(steps, bool)
    if heart is not None:
        beating = (heart[:steps * STEP].reshape(steps, STEP) > 0).sum(1)
        written = np.isfinite(down[:steps * STEP, 0]).reshape(steps, STEP).sum(1)
        a, b = np.concatenate([[0], np.cumsum(beating)]), np.concatenate([[0], np.cumsum(written)])
        low, high = np.maximum(0, np.arange(steps) - 60), np.minimum(steps, np.arange(steps) + 60)
        worn = a[high] - a[low] >= np.maximum(1, (b[high] - b[low]) * 0.25)
    known = usual[worn & np.isfinite(usual)]
    if not len(known): return None
    limit = np.clip(15 * np.percentile(known, 10), 0.13, 0.5)
    nights = []
    for start, end in runs(worn & (np.nan_to_num(usual, nan=9) < limit)):
        if end - start <= 30 * PER_MINUTE: continue
        if nights and start - nights[-1][1] < 60 * PER_MINUTE: nights[-1] = (nights[-1][0], end)
        else: nights.append((start, end))
    if not nights: return None
    start, end = max(nights, key=lambda n: n[1] - n[0])
    asleep = np.zeros(steps, bool)
    inside = np.zeros(steps, bool); inside[start:end] = True
    for a, b in runs(inside & worn & (np.nan_to_num(turns, nan=99) <= 5)):
        if b - a >= 5 * PER_MINUTE: asleep[a:b] = True
    return start, end, asleep
