"""The network: what happens within half a minute is boiled down to a few numbers, and those are read through the night in both directions."""
import torch
import torch.nn.functional as F
from torch import nn

from sources import DATA


class Block(nn.Module):
    def __init__(self, a, b, width, pool):
        super().__init__()
        self.one, self.norm1 = nn.Conv1d(a, b, width, padding=width // 2, bias=False), nn.BatchNorm1d(b)
        self.two, self.norm2 = nn.Conv1d(b, b, width, padding=width // 2, bias=False), nn.BatchNorm1d(b)
        self.past = nn.Conv1d(a, b, 1) if a != b else nn.Identity()
        self.pool = pool

    def forward(self, x):
        y = self.norm2(self.two(F.relu(self.norm1(self.one(x)))))
        return F.max_pool1d(F.relu(y + self.past(x)), self.pool)


class Stager(nn.Module):
    """Five stages come out: wake, N1, N2, N3 and REM. `sets` is how many laboratories it learns from: each draws the
    lines between stages in its own way, and that is learnt apart, as one number for each stage."""

    def __init__(self, channels=7, sizes=(24, 32, 48, 64), widths=(7, 5, 5, 3), pools=(2, 3, 5, 2), memory=96, layers=2, drop=0.25, sets=0):
        super().__init__()
        blocks, before = [], channels
        for size, width, pool in zip(sizes, widths, pools):
            blocks.append(Block(before, size, width, pool))
            before = size
        self.blocks = nn.Sequential(*blocks)
        self.drop = nn.Dropout(drop)
        self.memory = nn.GRU(before, memory, layers, batch_first=True, bidirectional=True, dropout=drop if layers > 1 else 0)
        self.out = nn.Linear(2 * memory, 5)
        self.habits = nn.Parameter(torch.zeros(sets, 5)) if sets else None

    def forward(self, x, lengths=None, which=None):
        y = self.drop(self.blocks(x).transpose(1, 2))
        if lengths is not None:
            packed = nn.utils.rnn.pack_padded_sequence(y, lengths.cpu(), batch_first=True, enforce_sorted=False)
            y, _ = nn.utils.rnn.pad_packed_sequence(self.memory(packed)[0], batch_first=True, total_length=y.shape[1])
        else:
            y, _ = self.memory(y)
        y = self.out(self.drop(y))
        if which is not None and self.habits is not None:
            y = y + (self.habits - self.habits.mean(0))[which][:, None]
        return y

    def settle(self, ways):
        """From now on the stages are drawn the way these laboratories do on average, without being asked to."""
        with torch.no_grad():
            self.out.bias += (self.habits - self.habits.mean(0))[ways].mean(0)
            self.habits.zero_()


def four(shares):
    """Wake, light, deep, REM out of the five."""
    return torch.stack([shares[..., 0], shares[..., 1] + shares[..., 2], shares[..., 3], shares[..., 4]], -1)


def network(run, where='cuda'):
    """A trained one, ready to be asked."""
    kept = torch.load(f'{DATA}/runs/{run}.pt', map_location=where, weights_only=True)
    net = Stager(**kept['shape']).to(where)
    net.load_state_dict(kept['net'])
    return net.eval()
