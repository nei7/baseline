"""Trained networks as a file for the phone, and a made-up record with what they make of it together, to check that the phone gets the same.

    python export.py <run,run,...> ../../apps/mobile/assets/sleep/stages.bin ../../apps/mobile/test/fixtures/stages.json"""
import json
import struct
import sys

import numpy as np
import torch

from model import four, network
from strapform import GRAVITY, inputs


def folded(conv, norm):
    """A convolution and the batch norm after it as one convolution."""
    scale = norm.weight / torch.sqrt(norm.running_var + norm.eps)
    return conv.weight * scale[:, None, None], norm.bias - norm.running_mean * scale


def lined(weights, channels):
    """outputs x inputs x width -> a row for each output: one point of time after another, the inputs filled up to whole fours."""
    weights = weights.detach().numpy().transpose(0, 2, 1)
    out, width, inside = weights.shape
    room = -(-channels // 4) * 4
    rows = np.zeros((out, width, room), np.float32)
    rows[:, :, :inside] = weights
    return rows.reshape(out, width * room)


def tables(net):
    found, blocks, before = [], [], net.blocks[0].one.in_channels
    for index, block in enumerate(net.blocks):
        size = block.one.out_channels
        for name, (weights, added), inside in (('one', folded(block.one, block.norm1), before), ('two', folded(block.two, block.norm2), size)):
            found += [(f'{index}.{name}', lined(weights, inside)), (f'{index}.{name}.added', added.detach().numpy()[None])]
        if isinstance(block.past, torch.nn.Conv1d):
            found += [(f'{index}.past', lined(block.past.weight, before)), (f'{index}.past.added', block.past.bias.detach().numpy()[None])]
        blocks.append({'pool': block.pool})
        before = size
    kept, size = dict(net.memory.named_parameters()), net.memory.hidden_size
    for layer in range(net.memory.num_layers):
        for way, suffix in (('forwards', ''), ('backwards', '_reverse')):
            seen, known = kept[f'weight_ih_l{layer}{suffix}'], kept[f'weight_hh_l{layer}{suffix}']
            a, b = kept[f'bias_ih_l{layer}{suffix}'].detach().numpy().copy(), kept[f'bias_hh_l{layer}{suffix}'].detach().numpy()
            # In the third part what is known is let through a gate together with its own number, so that one stays apart.
            a[:2 * size] += b[:2 * size]
            found += [(f'{layer}.{way}.seen', seen.detach().numpy()), (f'{layer}.{way}.known', known.detach().numpy()), (f'{layer}.{way}.added', a[None]), (f'{layer}.{way}.addedLast', b[None, 2 * size:])]
    return found + [('out', net.out.weight.detach().numpy()), ('out.added', net.out.bias.detach().numpy()[None])], blocks


def write(nets, path):
    networks, numbers = [], []
    for net in nets:
        found, blocks = tables(net)
        about = []
        for name, table in found:
            scale = max(1e-12, float(np.abs(table).max())) / 32767
            about.append({'name': name, 'rows': table.shape[0], 'width': table.shape[1], 'scale': scale})
            numbers.append(np.rint(table / scale).astype('<i2').tobytes())
        networks.append({'blocks': blocks, 'layers': net.memory.num_layers, 'tables': about})
    head = json.dumps({'networks': networks}, separators=(',', ':')).encode()
    with open(path, 'wb') as file:
        file.write(struct.pack('<I', len(head)) + head + b''.join(numbers))


def made_up(hours=1.5, seed=5):
    """Seconds of nobody: a pulse that wanders, lost beats, a pulse without beats, turns of the arm and a hole."""
    rng = np.random.default_rng(seed)
    seconds = int(hours * 3600)
    times, at = [], 0.4
    while at < seconds:
        at += 60 / (56 + 7 * np.sin(at / 700) + 3 * np.sin(at / 41) + 2.5 * np.sin(at * 1.5) + rng.normal(0, 0.7))
        times.append(at)
    times = np.array(times)
    times = times[rng.random(len(times)) > 0.02]
    beats = [[] for _ in range(seconds)]
    for end, ms in zip(times[1:], np.rint(np.diff(times) * 1000).astype(int)):
        if end < seconds and len(beats[int(end)]) < 4:
            beats[int(end)].append(int(ms))
    heart = np.rint(56 + 7 * np.sin(np.arange(seconds) / 700)).astype(int)
    down = np.cumsum(np.where(rng.random(seconds) < 0.01, rng.normal(0, 0.3, seconds), 0))
    down = np.rint(np.stack([np.cos(down), np.sin(down), 0.1 * np.sin(down * 3)], 1) * GRAVITY).astype(int)
    down = np.clip(down + rng.integers(-60, 61, down.shape), -32768, 32767)
    written = np.ones(seconds, bool)
    written[2000:2130] = False
    for second in range(2000, 2130):
        beats[second], heart[second] = [], 0
    for second in range(3000, 3400):
        beats[second] = []
    heart[3350:3380] = 0
    return beats, heart, down, written


if __name__ == '__main__':
    nets = [network(run, 'cpu') for run in sys.argv[1].split(',')]
    write(nets, sys.argv[2])
    beats, heart, down, written = made_up()
    second = np.array([at for at, row in enumerate(beats) for _ in row])
    ms = np.array([length for row in beats for length in row])
    x = inputs(second, ms, np.where(written[:, None], down / GRAVITY, np.nan), len(beats), heart)
    with torch.no_grad():
        shares = sum(four(torch.softmax(net(torch.from_numpy(x)[None]), -1))[0] for net in nets).numpy() / len(nets)
    points = list(range(0, x.shape[1], 37))
    with open(sys.argv[3], 'w') as file:
        json.dump({
            'gravity': GRAVITY,
            'written': [int(value) for value in written], 'heart': heart.tolist(), 'beats': beats, 'down': down.tolist(),
            'points': points, 'inputs': [[round(float(value), 5) for value in x[:, point]] for point in points],
            'shares': [[round(float(value), 5) for value in row] for row in shares],
        }, file, separators=(',', ':'))
    print(len(nets), 'networks of', sum(table.size for _, table in tables(nets[0])[0]), 'numbers')
