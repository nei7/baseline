import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/ids.dart';
import '../../domain/pictures.dart';

final picturesProvider = personalStore(PicturesStore.new);

/// One photograph, for as long as something shows it.
final pictureProvider = FutureProvider.autoDispose.family<Uint8List, String>((ref, id) => ref.watch(picturesProvider).open(id));

/// The person's own photographs: of exercises, dishes and steps of recipes. One is sent by itself,
/// and what it belongs to then names it by its id. Under its id it never changes, so one that was
/// seen stays on the phone and shows in a gym or a kitchen without a connection.
class PicturesStore extends PersonalStore {
  PicturesStore(super.ref);

  /// Throws when neither the phone nor the server has it.
  Future<Uint8List> open(String id) async {
    final copy = await fromPhone(() => db.picture(id));
    if (copy != null) return copy;
    final webp = Uint8List.fromList(await api.download(ApiPath.getPicture(id: id)));
    // The page of a network that wants a login first is an answer too, and must not stay as the photograph.
    if (!_isWebp(webp)) throw const FormatException('Not a photograph');
    await fromPhone(() => db.keepPicture(id, webp));
    return webp;
  }

  /// Sends a picture made by [readyToSend] and gives the id it got.
  Future<String> send(Uint8List picture) async {
    final id = newId();
    await api.upload('PUT', ApiPath.putPicture(id: id), PictureInput(image: base64Encode(picture)).toJson());
    // As the server drew it, for the next time there is no connection. Seen later, it is kept then.
    unawaited(open(id).then<void>((_) {}, onError: (_) {}));
    return id;
  }
}

bool _begins(Uint8List bytes, List<int> with_, [int at = 0]) {
  if (bytes.length < at + with_.length) return false;
  for (var index = 0; index < with_.length; index++) {
    if (bytes[at + index] != with_[index]) return false;
  }
  return true;
}

bool _isWebp(Uint8List bytes) => _begins(bytes, const [0x52, 0x49, 0x46, 0x46]) && _begins(bytes, const [0x57, 0x45, 0x42, 0x50], 8);
bool _isJpeg(Uint8List bytes) => _begins(bytes, const [0xff, 0xd8, 0xff]);
bool _isPng(Uint8List bytes) => _begins(bytes, const [0x89, 0x50, 0x4e, 0x47]);

/// Whether it fits into a request, written in base64.
bool _fits(int length) => (length + 2) ~/ 3 * 4 <= maxPictureLength;

/// What of a file goes to the server: the file itself, when the server can read it and it is not too
/// large, and otherwise the picture drawn anew. Android opens more kinds than the server does, such
/// as the HEIC of many cameras. Throws when the file is no picture at all.
Future<Uint8List> readyToSend(Uint8List file) async {
  final known = await ui.ImageDescriptor.encoded(await ui.ImmutableBuffer.fromUint8List(file));
  known.dispose();
  if (_fits(file.length) && (_isJpeg(file) || _isPng(file) || _isWebp(file))) return file;
  // Flutter writes PNG only, which is large for a photograph. The largest one that fits goes.
  for (final edge in const [pictureEdge, 1024, 800, 640]) {
    final drawn = await _drawn(file, edge);
    if (_fits(drawn.length)) return drawn;
  }
  throw const FormatException('Too large however small it is drawn');
}

Future<Uint8List> _drawn(Uint8List file, int edge) async {
  final codec = await ui.instantiateImageCodecWithSize(
    await ui.ImmutableBuffer.fromUint8List(file),
    getTargetSize: (width, height) => max(width, height) <= edge
        ? const ui.TargetImageSize()
        : width >= height
        ? ui.TargetImageSize(width: edge)
        : ui.TargetImageSize(height: edge),
  );
  final image = (await codec.getNextFrame()).image;
  try {
    return (await image.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
  } finally {
    image.dispose();
    codec.dispose();
  }
}
