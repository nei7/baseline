import 'dart:typed_data';

import 'package:baseline/app/usage.dart';
import 'package:baseline/domain/screen.dart';
import 'package:flutter/services.dart';

/// Something that happened on a phone, as a test tells it: when, what, and to which screen.
typedef UsageEvent = (DateTime at, UsageKind kind, String screen);

/// Where Android says the events of the phone itself come from: its screen, its lock, its start.
const ofPhone = 'android/';

/// The events as UsageReader.kt hands them over.
UsageRecords usageRecords(Iterable<UsageEvent> events, {Map<String, String> names = const {}, Set<String> homes = const {}}) {
  final screenNames = {for (final (_, _, screen) in events) screen}.toList();
  return UsageRecords(
    at: Int64List.fromList([for (final (at, _, _) in events) at.millisecondsSinceEpoch]),
    kinds: Int32List.fromList([for (final (_, kind, _) in events) kind.number]),
    screens: Int32List.fromList([for (final (_, _, screen) in events) screenNames.indexOf(screen)]),
    screenNames: screenNames,
    names: names,
    homes: homes,
  );
}

/// What Android remembers of the use of a phone: the events the test puts in it.
class FakeUsage implements UsageStore {
  /// Whether this Android says when the phone was locked: from version 9 on.
  bool exists = true;

  /// Whether the person lets the app see it, and whether the phone has a page where they say so.
  bool allows = false;
  bool hasPage = true;

  /// How many times the app sent the person to that page.
  int opened = 0;

  bool fails = false;
  List<UsageEvent> events = const [];
  Map<String, String> names = const {};
  Set<String> homes = const {};

  /// Between which moments it was read, each time.
  final List<(DateTime, DateTime)> reads = [];

  @override
  Future<bool?> allowed() async => exists ? allows : null;

  @override
  Future<bool> openAccess() async {
    if (hasPage) opened++;
    return hasPage;
  }

  /// Like Android, it says nothing to an app that is not allowed, and it is no failure.
  @override
  Future<UsageRecords> read({required DateTime from, required DateTime to}) async {
    reads.add((from, to));
    if (fails) throw PlatformException(code: 'unreadable');
    return usageRecords(
      [
        for (final event in events)
          if (allows && !event.$1.isBefore(from) && event.$1.isBefore(to)) event,
      ],
      names: names,
      homes: homes,
    );
  }
}
