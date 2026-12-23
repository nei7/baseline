import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/dates.dart';
import '../../domain/scores.dart';
import '../../i18n/texts.dart';
import '../../widgets/overlays.dart';
import '../today/today_store.dart';

final scoresProvider = personalStore(ScoresStore.new);

/// The scores of days (sleep, recovery, the load on its scale, the stress of the body) and the aims a
/// person set for themselves, as the server says them. The phone works none of it out: not a score,
/// not its band, not whether an aim is met and not its points. Like the nights, all of it is only in
/// memory. An aim is set rarely and needs a connection, so it goes straight to the server, the way
/// the targets of the food diary do, and not through the outbox.
class ScoresStore extends PersonalStore {
  ScoresStore(super.ref) : _ref = ref;

  final Ref _ref;

  /// The days that have a score, by day.
  final Map<LocalDate, ScoreDay> _days = {};

  /// The days the server has answered about. One of them that is not in [_days] has no score.
  final Set<LocalDate> _answered = {};

  /// Whether the server has scores, and whether it has aims. An older one knows neither address:
  /// then nothing is said of them and it is not asked again while this store lives. null until it
  /// has answered once.
  bool? knowsScores;
  bool? knowsAims;

  /// What the server said of the aims, and of which day.
  Aims? _aims;

  /// What the person set here and the server has not confirmed yet, by kind. The last one counts.
  final Map<AimKind, AimInput> _set = {};
  Future<void>? _sending;
  Future<void>? _loadingToday;

  /// How often the aims were set here, so that an answer asked for before is known to be out of date.
  int _sets = 0;

  /// The scores of a day. null also when the day has none: [answered] tells the two apart.
  ScoreDay? dayOf(LocalDate date) => _days[date];
  bool answered(LocalDate date) => _answered.contains(date);

  /// The days with a score among the [scoreDays] that end on one, oldest first.
  List<ScoreDay> daysTo(LocalDate to) {
    final from = scoresFrom(to);
    return [
      for (final date in _days.keys.toList()..sort())
        if (date >= from && date <= to) _days[date]!,
    ];
  }

  /// Every kind of aim as the form and the first screen show it: what the server said, with what was
  /// set here since. null until the server has answered.
  List<Aim>? get aims => _aims == null
      ? null
      : [
          for (final aim in _aims!.items)
            switch (_set[aim.kind]) {
              null => aim,
              final set => aim.copyWith(active: set.active, amount: set.amount),
            },
        ];

  /// The scores of the days between two. False when they are not there: the server could not be
  /// reached, or it is one from before there were scores.
  Future<bool> load(LocalDate from, LocalDate to) async {
    if (knowsScores == false) return false;
    try {
      final report = await api.listScores(from: from, to: to);
      if (isGone) return false;
      for (var date = from; date <= to; date = addDays(date, 1)) {
        _days.remove(date);
        _answered.add(date);
      }
      for (final day in report.items) {
        _days[day.date] = day;
      }
      knowsScores = true;
      changed();
      return true;
    } on Object catch (error) {
      if (isGone) return false;
      if (error case ApiProblem(status: 404)) {
        knowsScores = false;
        changed();
      } else {
        debugPrint('The scores of $from to $to could not be read: $error');
      }
      return false;
    }
  }

  /// The aims as they stand today. Reading them is also when the server settles their points.
  Future<bool> loadAims() async {
    if (knowsAims == false) return false;
    final asked = _sets;
    try {
      final answer = await api.listAims(date: currentDate);
      if (isGone) return false;
      knowsAims = true;
      // Something was set while the answer was on its way: what the server says to that is newer.
      if (asked == _sets && _sending == null) {
        final before = _aims;
        _aims = answer;
        // An aim that is met only now has just earned its points, and the first screen shows the level.
        if (_newlyMet(before, answer) && _ref.exists(todayProvider)) unawaited(_ref.read(todayProvider).load());
      }
      changed();
      return true;
    } on Object catch (error) {
      if (isGone) return false;
      if (error case ApiProblem(status: 404)) {
        knowsAims = false;
        changed();
      } else {
        debugPrint('The aims could not be read: $error');
      }
      return false;
    }
  }

  /// Whether the server says of an aim that it is met, and did not say so the last time it was asked
  /// about the same day. The first answer after the app is opened counts as news too: nothing here
  /// knows what was said before.
  static bool _newlyMet(Aims? before, Aims now) {
    final known = before?.date == now.date
        ? {
            for (final aim in before!.items)
              if (aim.met) aim.kind,
          }
        : const <AimKind>{};
    return now.items.any((aim) => aim.met && !known.contains(aim.kind));
  }

  /// What the first screen shows: the scores of today and the aims. Two askers wait for the same answer.
  Future<void> loadToday() => _loadingToday ??= () async {
    final today = currentDate;
    await (load(today, today), loadAims()).wait;
  }().whenComplete(() => _loadingToday = null);

  /// Switches an aim on or off, or changes its number, from today on. It is shown at once and sent
  /// straight away; taps that come while one is on its way are sent as one, the last of them.
  Future<void> setAim(AimKind kind, {required bool active, required double? amount}) {
    _sets++;
    _set[kind] = AimInput(date: currentDate, active: active, amount: amount);
    changed();
    return _sending ??= _send().whenComplete(() => _sending = null);
  }

  Future<void> _send() async {
    var saved = false;
    while (_set.isNotEmpty && !isGone) {
      final MapEntry(key: kind, value: input) = _set.entries.first;
      try {
        final answer = await api.putAim(kind: kind, body: input);
        if (isGone) return;
        _aims = answer;
        saved = true;
        // Set again meanwhile: that one is sent next.
        if (identical(_set[kind], input)) _set.remove(kind);
      } on Object catch (error) {
        if (isGone) return;
        debugPrint('The aim ${kind.wire} could not be set: $error');
        // What the server has is shown again, and the person is told.
        _set.remove(kind);
        toast(t('aims.form.failed'), body: t(problemMessageKey(error), {'min': 10}), icon: LucideIcons.triangleAlert);
      }
      changed();
    }
    // An aim that is met already has earned its points by now, and the first screen shows the level.
    if (saved && !isGone && _ref.exists(todayProvider)) unawaited(_ref.read(todayProvider).load());
  }
}
