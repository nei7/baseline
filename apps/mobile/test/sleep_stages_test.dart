import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:baseline/domain/sleep_stages.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final fixture = jsonDecode(File('test/fixtures/stages.json').readAsStringSync()) as Map<String, dynamic>;
  List<List<num>> rows(String key) => [for (final row in fixture[key] as List) (row as List).cast<num>()];
  final (beats, down) = (rows('beats'), rows('down'));
  final (heart, written) = ((fixture['heart'] as List).cast<int>(), (fixture['written'] as List).cast<int>());
  final Seconds night = (
    length: heart.length,
    written: (second) => written[second] == 1,
    heart: (second) => heart[second],
    beats: (second) => beats[second].cast<int>(),
    down: (second, axis) => down[second][axis].toInt(),
    gravity: fixture['gravity'] as int,
  );

  test('the network is given what it was trained on', () {
    final inputs = stageInputs(night);
    for (final (index, point) in (fixture['points'] as List).cast<int>().indexed) {
      final expected = rows('inputs')[index];
      for (final (channel, value) in expected.indexed) {
        expect(inputs[point * 8 + channel], closeTo(value, 2e-4), reason: 'channel $channel at point $point');
      }
    }
  });

  test('and says what it said there', () {
    final model = StageModel.read(ByteData.sublistView(File('assets/sleep/stages.bin').readAsBytesSync()));
    final shares = model.tell(stageInputs(night));
    final expected = rows('shares');
    expect(shares, hasLength(expected.length));
    for (final (index, (:awake, :light, :deep, :rem)) in shares.indexed) {
      for (final (stage, value) in [awake, light, deep, rem].indexed) {
        expect(value, closeTo(expected[index][stage], 2e-3), reason: 'stage $stage in half a minute $index');
      }
    }
  });
}
