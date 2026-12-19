"""A night the way the strap writes it down, and what the model is given of it.

The strap keeps one record a second: the lengths of the beats that ended in that second (at most four, in
whole milliseconds) and which way is down. Every recording is brought to this form first, so that the model
learns from what it will get on the phone. `inputs` is the part that exists twice: here and in Dart."""
import numpy as np

RATE = 2          # points a second on the grid the model sees
EPOCH = 30        # seconds
GRAVITY = 16384   # parts of g in the numbers of the strap


def beat_records(times):
    """Of the moments of beats: the second each ended in and its length. A second has room for four."""
    ms = np.rint(np.diff(times) * 1000).astype(np.int64)
    second = np.floor(times[1:]).astype(np.int64)
    place = np.arange(len(second)) - np.searchsorted(second, second)
    keep = (place < 4) & (ms > 0) & (ms < 65536) & (second >= 0)
    return second[keep], ms[keep]


def chain(second, ms):
    """The moment each beat ended. Only the second is written down, but the lengths add up, so within an unbroken run the moments are exact."""
    ends = np.empty(len(second))
    last = -1e9
    for i, (s, length) in enumerate(zip(second.tolist(), ms.tolist())):
        end = last + length / 1000
        if abs(end - (s + 0.5)) > 1:
            end = s + 0.5
        ends[i] = last = end
    return ends


def sound(ms):
    """Lengths a heart may have that are not far from the ones around them."""
    padded = np.pad(ms.astype(np.float64), 2, mode='edge')
    usual = np.median(np.lib.stride_tricks.sliding_window_view(padded, 5), axis=1)
    return (ms >= 300) & (ms <= 2000) & (np.abs(ms - usual) <= 0.25 * usual)


def pulse_grid(second, ms, seconds):
    """The pulse at each point of the grid, between the middles of neighbouring beats. Not a number where none was caught."""
    grid = np.full(seconds * RATE, np.nan)
    if len(ms) < 5:
        return grid
    ends = chain(second, ms)
    good = sound(ms)
    middle, pulse = (ends - ms / 2000)[good], 60000 / ms[good]
    order = np.argsort(middle, kind='stable')
    middle, pulse = middle[order], pulse[order]
    if len(middle) < 2:
        return grid
    at = np.arange(seconds * RATE) / RATE + 0.25
    after = np.searchsorted(middle, at, side='right')
    inside = (after > 0) & (after < len(middle))
    before = np.clip(after - 1, 0, len(middle) - 2)
    width = middle[before + 1] - middle[before]
    # Beyond this there was a beat that was not caught.
    inside &= width <= 2.5
    share = np.where(width > 0, (at - middle[before]) / np.where(width > 0, width, 1), 0)
    grid[inside] = (pulse[before] + share * (pulse[before + 1] - pulse[before]))[inside]
    return grid


def smooth(grid, points):
    """The mean of what is known within a window around each point."""
    known = np.isfinite(grid)
    sums = np.concatenate([[0], np.cumsum(np.where(known, grid, 0))])
    counts = np.concatenate([[0], np.cumsum(known)])
    at = np.arange(len(grid))
    low, high = np.maximum(0, at - points // 2), np.minimum(len(grid), at + points // 2 + 1)
    n = counts[high] - counts[low]
    return np.where(n * 3 >= high - low, (sums[high] - sums[low]) / np.maximum(1, n), np.nan)


def spread(values):
    """The middle of the values, and how far the middle half of them reaches."""
    low, middle, high = np.percentile(values, [25, 50, 75])
    return middle, max(1e-6, (high - low) / 1.349)


CHANNELS = ['pulse', 'fast', 'caught', 'slow', 'slow known', 'turned', 'turned known']


def inputs(second=None, ms=None, down=None, seconds=0, heart=None):
    """What the model is given: seven numbers for each half of a second.

    second, ms: the beats as the strap writes them. down: which way is down each second, in parts of g, not a
    number where nothing was written. heart: the pulse each second as the sensor itself tells it, 0 where it found
    none. It steps in where no single beats were caught."""
    out = np.zeros((len(CHANNELS), seconds * RATE), np.float32)
    grid = np.full(seconds * RATE, np.nan) if second is None else pulse_grid(second, ms, seconds)
    known = np.isfinite(grid)
    if known.sum() > 600 * RATE:
        middle, width = spread(grid[known])
        calm = smooth(grid, 20 * RATE)
        fast = np.where(np.isfinite(calm), grid - calm, 0)
        fast[~known] = 0
        _, quick = spread(fast[known])
        out[0] = np.where(known, np.clip((grid - middle) / width, -8, 8), 0)
        out[1] = np.clip(fast / quick, -8, 8)
        out[2] = known
    if heart is not None:
        told = np.repeat(np.where(heart > 0, heart, np.nan).astype(np.float64), RATE)
        grid = np.where(known, grid, told)
    slow = smooth(grid, 10 * RATE)
    known = np.isfinite(slow)
    if known.sum() > 600 * RATE:
        middle, width = spread(slow[known])
        out[3] = np.where(known, np.clip((slow - middle) / width, -8, 8), 0)
        out[4] = known
    if down is not None:
        moved = np.sqrt(((down[1:] - down[:-1]) ** 2).sum(axis=1))
        moved = np.concatenate([[np.nan], moved])
        known = np.isfinite(moved)
        turned = np.log1p(np.maximum(0, np.where(known, moved, 0) - 0.01) / 0.03)
        out[5] = np.repeat(np.where(known, turned, 0), RATE)[:seconds * RATE]
        out[6] = np.repeat(known, RATE)[:seconds * RATE]
    return out
