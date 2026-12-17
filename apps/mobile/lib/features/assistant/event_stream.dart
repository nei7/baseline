/// Server-sent events. The same as apps/web/app/utils/event-stream.ts.
library;

final _blankLine = RegExp(r'\r?\n\r?\n');
final _lineEnd = RegExp(r'\r?\n');

/// The `data` of each event in [chunks], in order, as soon as it is whole. Comments (the heartbeat
/// of the server) are skipped.
Stream<String> readEvents(Stream<String> chunks) async* {
  var waiting = '';
  Iterable<String> whole(String text) sync* {
    for (final part in text.split(_blankLine)) {
      final data = part
          .split(_lineEnd)
          .where((line) => line.startsWith('data:'))
          .map((line) {
            final rest = line.substring(5);
            return rest.startsWith(' ') ? rest.substring(1) : rest;
          })
          .join('\n');
      if (data.isNotEmpty) yield data;
    }
  }

  await for (final chunk in chunks) {
    waiting += chunk;
    // An event ends with an empty line; whatever follows the last one has not arrived in full.
    final match = _blankLine.allMatches(waiting).lastOrNull;
    if (match == null) continue;
    yield* Stream.fromIterable(whole(waiting.substring(0, match.start)));
    waiting = waiting.substring(match.end);
  }
  yield* Stream.fromIterable(whole(waiting));
}
