"""Trains the network.

    python train.py <name> [--sets cinc,boas,...] [--fold 0] [--leave-out boas] [--turns 40] [--seed 0] [--settle boas,bids]

With --fold n, people of that fifth are kept apart, so that the result can be tried on them; without it the network
learns from everybody. --settle says whose way of drawing lines between stages the finished network takes over."""
import argparse
import os
import time

import torch
import torch.nn.functional as F

from model import Stager
from nights import Nights, Order, fold_of, load, together
from sources import DATA

LEARNT_FROM = 'bids,boas,cap,cinc,covi,hmc,psgw,ucddb'


def loss_of(said, y):
    """What counts is telling four stages, and on top of that telling N1 from N2."""
    known = y >= 0
    far, y = F.log_softmax(said[known].float(), -1), y[known]
    joined = torch.stack([far[:, 0], torch.logsumexp(far[:, 1:3], 1), far[:, 3], far[:, 4]], 1)
    goal = torch.tensor([0, 1, 1, 2, 3], device=y.device)[y]
    light = goal == 1
    return F.nll_loss(joined, goal) + F.nll_loss(far[light][:, 1:3] - joined[light][:, 1:2], y[light] - 1) * light.float().mean()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('name')
    parser.add_argument('--sets', default=LEARNT_FROM)
    parser.add_argument('--leave-out', default='')
    parser.add_argument('--fold', type=int)
    parser.add_argument('--turns', type=int, default=40)
    parser.add_argument('--size', type=int, default=16)
    parser.add_argument('--rate', type=float, default=2e-3)
    parser.add_argument('--seed', type=int, default=0)
    parser.add_argument('--workers', type=int, default=6)
    parser.add_argument('--settle', default='')
    a = parser.parse_args()
    torch.manual_seed(a.seed)
    sets = sorted(set(a.sets.split(',')) - set(a.leave_out.split(',')))
    nights = [night for night in load(sets) if fold_of(night['person']) != a.fold]
    print(a.name, 'learns from', {name: sum(night['set'] == name for night in nights) for name in sets}, flush=True)
    order = Order(nights, a.size, a.seed)
    data = torch.utils.data.DataLoader(Nights(nights, True, a.seed), batch_sampler=order, num_workers=a.workers, collate_fn=together, pin_memory=True, persistent_workers=a.workers > 0)
    which = torch.tensor([sets.index(night['set']) for night in nights]).cuda()
    shape = {'sets': len(sets)}
    net = Stager(**shape).cuda()
    steps = torch.optim.AdamW(net.parameters(), lr=a.rate, weight_decay=0.02)
    pace = torch.optim.lr_scheduler.OneCycleLR(steps, a.rate, total_steps=a.turns * len(order), pct_start=0.15)
    # What is kept is the average of the weights on the way. It forgets the first steps quickly.
    mean = torch.optim.swa_utils.AveragedModel(net, use_buffers=True, avg_fn=lambda kept, new, count: kept + (new - kept) * max(0.004, 10 / (count + 10)) if new.is_floating_point() else new)
    began = time.time()
    for turn in range(a.turns):
        net.train()
        total = 0.0
        for x, y, index, lengths in data:
            with torch.autocast('cuda', torch.bfloat16):
                said = net(x.cuda(non_blocking=True), lengths, which[index.cuda()])
            loss = loss_of(said.flatten(0, 1), y.cuda(non_blocking=True).flatten())
            steps.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            steps.step()
            pace.step()
            mean.update_parameters(net)
            total += loss.item()
        if (turn + 1) % 10 == 0 or turn + 1 == a.turns:
            print(f'turn {turn + 1}, loss {total / len(order):.3f}, {time.time() - began:.0f} s', flush=True)
    net = mean.module
    if a.settle:
        net.settle([sets.index(name) for name in a.settle.split(',')])
    os.makedirs(f'{DATA}/runs', exist_ok=True)
    torch.save({'net': net.state_dict(), 'shape': shape, 'sets': sets, 'fold': a.fold}, f'{DATA}/runs/{a.name}.pt')
