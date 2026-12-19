"""Getting recordings from where they are published, and reading the forms they come in.

Everything here only reads bytes: nothing that was downloaded is run or unpickled."""
import datetime
import hashlib
import os
import re
import struct
import time
import urllib.error
import urllib.request
import zipfile
import zlib
from io import BytesIO
from xml.etree import ElementTree

import numpy as np

DATA = os.environ.get('STAGES_DATA', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data'))
W, N1, N2, N3, REM, UNKNOWN = 0, 1, 2, 3, 4, -1
EPOCH = 30

# How many bytes a second one connection may take. fetch.py shares what it was allowed among its workers.
pace = {'rate': None}


def stream(url, start=None, end=None, tries=12):
    """The bytes of a file, or of a part of it, piece by piece. A broken connection goes on from where it stopped,
    when the server can do that; `start` has to be given then."""
    got, broken, began = 0, 0, time.monotonic()
    while True:
        headers = {'User-Agent': 'python-urllib'}
        if start is not None:
            headers['Range'] = f'bytes={start + got}-{end - 1}'
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=90) as answer:
                if start is not None and answer.status != 206:
                    raise OSError(f'the server does not give parts of files (status {answer.status})')
                expected = answer.headers.get('Content-Length')
                before = got
                while piece := answer.read(1 << 20):
                    got += len(piece)
                    yield piece
                    if pace['rate']:
                        time.sleep(max(0, got / pace['rate'] - (time.monotonic() - began)))
            if expected is None or got - before == int(expected):
                return
            raise OSError(f'{got - before} bytes of {expected}')
        except OSError as problem:
            broken += 1
            refused = isinstance(problem, urllib.error.HTTPError) and problem.code in (403, 404)
            if refused or broken > tries or (start is None and got):
                raise
            time.sleep(min(60, 2 ** broken))


def fetch(url, sha256=None, start=None, end=None):
    for attempt in range(4):
        try:
            body = b''.join(stream(url, start, end))
        except OSError:
            if start is not None or attempt == 3:
                raise
            continue
        if sha256 is None or hashlib.sha256(body).hexdigest() == sha256:
            return body
    raise OSError(f'the checksum of {url} does not agree')


class FarZip:
    """An archive on a server, of which only the files that are asked for are fetched."""

    def __init__(self, url):
        self.url = url
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Range': 'bytes=0-0', 'User-Agent': 'python-urllib'}), timeout=60) as answer:
            size = int(answer.headers['Content-Range'].split('/')[1])
        tail = fetch(url, start=max(0, size - 65557), end=size)
        end = tail.rfind(b'PK\x05\x06')
        count, length, begin = struct.unpack('<HII', tail[end + 10:end + 20])
        wide = tail.rfind(b'PK\x06\x06')
        if wide >= 0 and (begin == 0xFFFFFFFF or count == 0xFFFF or length == 0xFFFFFFFF):
            count, length, begin = struct.unpack('<QQQ', tail[wide + 32:wide + 56])
        body, at = fetch(url, start=begin, end=begin + length), 0
        self.files = {}
        while body[at:at + 4] == b'PK\x01\x02':
            f = struct.unpack('<4sHHHHHHIIIHHHHHII', body[at:at + 46])
            method, packed, whole, name, extra, comment, offset = f[4], f[8], f[9], f[10], f[11], f[12], f[16]
            more, place = body[at + 46 + name:at + 46 + name + extra], 0
            while place + 4 <= len(more):
                kind, width = struct.unpack('<HH', more[place:place + 4])
                if kind == 1:
                    # Sizes over 4 GB are written here, only those that need it and in this order.
                    values = iter(struct.unpack(f'<{width // 8}Q', more[place + 4:place + 4 + width // 8 * 8]))
                    whole = next(values) if whole == 0xFFFFFFFF else whole
                    packed = next(values) if packed == 0xFFFFFFFF else packed
                    offset = next(values) if offset == 0xFFFFFFFF else offset
                place += 4 + width
            self.files[body[at + 46:at + 46 + name].decode('utf-8', 'replace')] = (offset, packed, whole, method)
            at += 46 + name + extra + comment

    def pieces(self, name):
        offset, packed, whole, method = self.files[name]
        if not packed:
            return
        head = fetch(self.url, start=offset, end=offset + 30)
        begins = offset + 30 + sum(struct.unpack('<HH', head[26:30]))
        unpack, length = zlib.decompressobj(-15), 0
        for piece in stream(self.url, begins, begins + packed):
            piece = unpack.decompress(piece) if method == 8 else piece
            length += len(piece)
            yield piece
        rest = unpack.flush() if method == 8 else b''
        if length + len(rest) != whole:
            raise OSError(f'{length + len(rest)} bytes of {whole} in {name}')
        yield rest

    def read(self, name):
        return b''.join(self.pieces(name))


class Edf:
    """A recording in EDF or EDF+, from its bytes. Signals stay in the whole numbers they were written in."""

    def __init__(self, body):
        head = int(body[184:192])
        self.start = body[168:176].decode('ascii', 'replace') + ' ' + body[176:184].decode('ascii', 'replace')
        self.records = int(body[236:244])
        self.record_seconds = float(body[244:252])
        count, at = int(body[252:256]), 256

        def fields(width):
            nonlocal at
            values = [body[at + i * width:at + (i + 1) * width].decode('latin-1').strip() for i in range(count)]
            at += count * width
            return values

        self.labels = fields(16)
        fields(80 + 8)
        low, high, dlow, dhigh = ([float(v) for v in fields(8)] for _ in range(4))
        fields(80)
        self.samples = [int(v) for v in fields(8)]
        self.gain = [(h - l) / (dh - dl) if dh != dl else 1.0 for l, h, dl, dh in zip(low, high, dlow, dhigh)]
        self.offset = [l - dl * g for l, dl, g in zip(low, dlow, self.gain)]
        width = sum(self.samples)
        there = (len(body) - head) // (2 * width)
        self.records = there if self.records < 0 else min(self.records, there)
        self.seconds = self.records * self.record_seconds
        self.grid = np.frombuffer(body, '<i2', self.records * width, head).reshape(self.records, width)
        self.begins = np.concatenate([[0], np.cumsum(self.samples)])

    def rate(self, index):
        return self.samples[index] / self.record_seconds

    def raw(self, index):
        return self.grid[:, self.begins[index]:self.begins[index + 1]].reshape(-1)

    def physical(self, index):
        return self.raw(index).astype(np.float32) * np.float32(self.gain[index]) + np.float32(self.offset[index])


def xlsx_rows(body):
    """The rows of the first sheet of an .xlsx file, as {column: text}."""
    ns = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
    book = zipfile.ZipFile(BytesIO(body))
    words = []
    if 'xl/sharedStrings.xml' in book.namelist():
        for item in ElementTree.fromstring(book.read('xl/sharedStrings.xml')).iter(f'{ns}si'):
            words.append(''.join(text.text or '' for text in item.iter(f'{ns}t')))
    for row in ElementTree.fromstring(book.read('xl/worksheets/sheet1.xml')).iter(f'{ns}row'):
        cells = {}
        for cell in row.iter(f'{ns}c'):
            column, value, inline = re.match('[A-Z]+', cell.get('r'))[0], cell.find(f'{ns}v'), cell.find(f'{ns}is')
            if inline is not None:
                cells[column] = ''.join(text.text or '' for text in inline.iter(f'{ns}t'))
            elif value is not None:
                cells[column] = words[int(value.text)] if cell.get('t') == 's' else value.text
        yield cells


def by_second(when, values):
    """Of readings at any moments: each second there was one in, the first reading of it and the mean of all."""
    order = np.argsort(when, kind='stable')
    when, values = when[order], values[order]
    second = np.floor(when).astype(np.int64)
    first = np.flatnonzero(np.diff(second, prepend=second[0] - 1))
    count = np.diff(np.append(first, len(second)))
    return second[first], values[first].astype(np.float32), (np.add.reduceat(values, first) / count[:, None]).astype(np.float32)


def geneactiv(body, zone):
    """The file of a GENEActiv, a movement sensor: text in which every page holds 300 readings as one long
    hexadecimal number. Seconds of the Unix clock, the first reading in each and the mean of all, in g."""
    lines = body.split(b'\n')
    head = {}
    for line in lines[:70]:
        if b':' in line:
            key, value = line.split(b':', 1)
            head.setdefault(key.strip().decode('latin-1').lower(), value.strip().decode('latin-1'))
    gain, offset = (np.array([float(head[f'{axis} {what}']) for axis in 'xyz']) for what in ('gain', 'offset'))
    moments, readings, at, rate = [], [], None, None
    for line in lines:
        if line.startswith(b'Page Time:'):
            text = line[10:].strip().decode()
            at = datetime.datetime.strptime(text[:19], '%Y-%m-%d %H:%M:%S').replace(tzinfo=zone).timestamp() + float('0.' + text[20:23])
        elif line.startswith(b'Measurement Frequency:'):
            rate = float(line[22:].split()[0])
        elif at is not None and rate and len(line.strip()) >= 3600:
            raw = np.frombuffer(bytes.fromhex(line.strip()[:3600].decode()), np.uint8).reshape(300, 6).astype(np.int32)
            axes = np.stack([raw[:, 0] << 4 | raw[:, 1] >> 4, (raw[:, 1] & 15) << 8 | raw[:, 2], raw[:, 3] << 4 | raw[:, 4] >> 4], 1)
            readings.append(np.where(axes > 2047, axes - 4096, axes))
            moments.append(at + np.arange(300) / rate)
            at = None
    return by_second(np.concatenate(moments), (np.concatenate(readings) * 100.0 - offset) / gain)
