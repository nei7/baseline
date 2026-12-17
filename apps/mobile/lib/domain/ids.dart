/// Ids of rows are chosen on the device, so that a request sent twice writes one row: UUIDv7,
/// which sorts by the time it was made. The same as packages/shared/src/ids.ts.
library;

import 'dart:math';
import 'dart:typed_data';

final _random = Random.secure();

void _fillRandom(Uint8List bytes) {
  for (var index = 0; index < bytes.length; index++) {
    bytes[index] = _random.nextInt(256);
  }
}

String newId([int? now, void Function(Uint8List bytes) fill = _fillRandom]) {
  final bytes = Uint8List(16);
  fill(bytes);
  final time = now ?? DateTime.now().millisecondsSinceEpoch;
  for (var index = 0; index < 6; index++) {
    bytes[index] = (time >> (40 - 8 * index)) & 0xff;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = bytes.map((byte) => byte.toRadixString(16).padLeft(2, '0')).join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}
