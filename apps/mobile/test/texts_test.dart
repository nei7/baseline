/// The texts must cover what the code can ask for, and the phone's own file only what it uses.
library;

import 'dart:convert';
import 'dart:io';

import 'package:baseline/domain/content.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter_test/flutter_test.dart';

Map<String, dynamic> _file(String name) => jsonDecode(File('assets/i18n/$name').readAsStringSync()) as Map<String, dynamic>;

/// The keys a file has more than once in one place. Read as JSON, the later one would silently win.
List<String> _twice(String json) {
  final found = <String>[];
  // The keys seen so far in each object that is open, and the way to it.
  final open = <Set<String>>[];
  final path = <String>[];
  String? last;
  for (var at = 0; at < json.length; at++) {
    switch (json[at]) {
      case '"':
        final from = at + 1;
        for (at++; json[at] != '"'; at++) {
          if (json[at] == r'\') at++;
        }
        last = json.substring(from, at);
      case ':':
        if (!open.last.add(last!)) found.add([...path, last].join('.'));
      case '{':
        if (open.isNotEmpty) path.add(last!);
        open.add({});
      case '}':
        open.removeLast();
        if (path.isNotEmpty) path.removeLast();
    }
  }
  return found;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  final web = Texts([_file('pl.json')]);
  final phone = Texts([_file('pl.mobile.json')]);
  final all = Texts([_file('pl.json'), _file('pl.mobile.json')]);
  final code = [
    for (final file in Directory('lib').listSync(recursive: true))
      if (file is File && file.path.endsWith('.dart') && !file.path.endsWith('schema.g.dart')) file.readAsStringSync(),
  ].join('\n');

  test('every key the code names literally has a text', () {
    final used = {
      for (final match in RegExp(r"\bt\(\s*'([a-zA-Z0-9_.]+)'").allMatches(code)) match[1]!,
      // Either side of a choice inside t(…), and keys kept in variables.
      for (final match in RegExp(r"[?:(,]\s*'([a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_]+)+)'").allMatches(code))
        if (web.keys.any((key) => key.startsWith('${match[1]!.split('.').first}.'))) match[1]!,
    };
    expect(used.where((key) => !all.has(key)).toList()..sort(), isEmpty);
  });

  test('every beginning of a key built at run time leads somewhere', () {
    final beginnings = {for (final match in RegExp(r"\bt\(\s*'([a-zA-Z0-9_.]+\.)\$").allMatches(code)) match[1]!};
    expect(beginnings.where((start) => !all.keys.any((key) => key.startsWith(start))), isEmpty);
  });

  test('the file of the phone has nothing that is not used', () {
    final beginnings = {for (final match in RegExp(r"'([a-zA-Z0-9_.]+\.)\$").allMatches(code)) match[1]!};
    // A text that replaces one of the web app is reached the way that one is.
    expect(phone.keys.where((key) => !web.has(key) && !code.contains("'$key'") && !beginnings.any(key.startsWith)), isEmpty);
  });

  test('no word is in the file of the phone twice: neither a key, nor what the web app already says under it', () {
    expect(_twice('{"a": {"b": "x: {y}", "c": {"b": ""}, "b": ""}, "d": "", "a": {}}'), ['a.b', 'a'], reason: 'the reader itself');
    expect(_twice(File('assets/i18n/pl.mobile.json').readAsStringSync()), isEmpty);
    expect(phone.keys.where((key) => web.has(key) && web.text(key, const {}, null) == phone.text(key, const {}, null)), isEmpty);
  });

  test('the window that tells Android why health data is read finds its texts', () {
    final kotlin = File('android/app/src/main/kotlin/io/github/nei7/baseline/WhyHealth.kt').readAsStringSync();
    final named = [for (final match in RegExp(r'health\.getString\("(\w+)"\)').allMatches(kotlin)) 'health.${match[1]}'];
    expect(named, isNotEmpty);
    expect(named.where((key) => !phone.has(key)), isEmpty);
  });

  test('every crisis line has a name and a description', () async {
    final content = await Content.load();
    for (final line in content.crisis.lines) {
      expect(all.has('help.lines.${line.key}.name'), isTrue, reason: line.key);
      expect(all.has('help.lines.${line.key}.description'), isTrue, reason: line.key);
    }
  });

  test('a count picks the Polish form and fills in the number', () {
    texts = Texts([
      {
        'a': {'one': '{n} trening | {n} treningi | {n} treningów', 'named': '{what}: {n}'},
      },
    ]);
    expect([1, 2, 5, 12, 22].map((n) => t('a.one', {}, n)), ['1 trening', '2 treningi', '5 treningów', '12 treningów', '22 treningi']);
    expect(t('a.named', {'what': 'Waga', 'n': 80.5}), 'Waga: 80,5');
  });
}
