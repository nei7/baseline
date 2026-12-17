/// The texts of the app. They are those of the web app (assets/i18n/pl.json, copied by
/// `pnpm mobile:sync`), plus the few that only make sense on a phone (pl.mobile.json).
library;

import 'dart:convert';

import 'package:flutter/services.dart';

import '../domain/words.dart';

class Texts {
  Texts(Iterable<Map<String, dynamic>> files) {
    for (final file in files) {
      _add(file, '');
    }
  }

  static Future<Texts> load([AssetBundle? bundle]) async {
    final from = bundle ?? rootBundle;
    return Texts([
      for (final name in ['pl.json', 'pl.mobile.json']) jsonDecode(await from.loadString('assets/i18n/$name')) as Map<String, dynamic>,
    ]);
  }

  final Map<String, String> _texts = {};
  Iterable<String> get keys => _texts.keys;

  void _add(Map<String, dynamic> level, String prefix) {
    for (final MapEntry(:key, :value) in level.entries) {
      value is Map<String, dynamic> ? _add(value, '$prefix$key.') : _texts['$prefix$key'] = value as String;
    }
  }

  bool has(String key) => _texts.containsKey(key);

  String text(String key, Map<String, Object?> named, num? count) {
    final message = _texts[key];
    assert(message != null, 'No text under $key');
    if (message == null) return key;
    final forms = message.split(' | ');
    final form = count == null || forms.length == 1 ? forms.first : forms[polishPlural(count, forms.length)];
    return form.replaceAllMapped(_placeholder, (match) {
      final name = match[1]!;
      final value = named.containsKey(name) ? named[name] : count;
      return value is double ? formatDecimal(value) : '${value ?? ''}';
    });
  }

  static final _placeholder = RegExp(r'\{(\w+)\}');
}

/// Set once, before the first screen.
late Texts texts;

/// The text under [key], with the values it names. [count] chooses between "1 trening",
/// "2 treningi" and "5 treningów", and fills in `{n}`.
String t(String key, [Map<String, Object?> named = const {}, num? count]) => texts.text(key, named, count);
