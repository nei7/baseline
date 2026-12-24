import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/dates.dart';
import '../../domain/time_view.dart';
import '../screen/screen_store.dart';
import '../settings/coding_store.dart';

final timeProvider = personalStore(TimeStore.new);

/// Where the days went: the time on the phone, which this app sends, and the time coding, which the
/// server reads from WakaTime, on one clock with sleep, workouts and the plan. The server puts them
/// together when it is asked, so the phone only shows them. Like nights and steps, it keeps no copy:
/// all of this lives in memory, and without a connection there is nothing to show.
class TimeStore extends PersonalStore {
  TimeStore(super.ref) : _ref = ref {
    // The card in the settings took a token, had the days read anew or removed them: what was read
    // here of those days is out of date.
    _ref.listen(codingProvider.select((store) => store.daysTurn), (_, _) => _codingChanged());
  }

  final Ref _ref;

  /// By day. A day that is not here was not asked about yet.
  final Map<LocalDate, TimeDay> _days = {};

  /// What is usual for the person on the days before one, by that day.
  final Map<LocalDate, TimeUsual> _usuals = {};

  /// Many days that end today, by how far back they go.
  final Map<TimePeriod, TimeReport> _reports = {};

  /// The link with WakaTime. null: not asked about yet.
  CodingLink? link;

  /// Whether the server has any of this. An older one knows none of the addresses: then nothing is
  /// said of the time and it is not asked again while this store lives. null until it has answered once.
  bool? knows;

  /// Goes up when what is known stops being true: an answer asked for before that is not kept.
  int _turn = 0;

  Future<void>? _loadingToday;

  TimeDay? dayOf(LocalDate date) => _days[date];
  TimeUsual? usualOf(LocalDate date) => _usuals[date];
  TimeReport? reportOf(TimePeriod period) => _reports[period];

  /// What this phone knows of its own use goes to the server first, so that the answer about today
  /// has it. It is sent whenever the app is opened too, so a failure here is not worth a word.
  Future<void> sendOwn() async {
    if (knows == false) return;
    try {
      await _ref.read(screenProvider).load();
    } on Object catch (error) {
      debugPrint('The use of this phone could not be sent before asking: $error');
    }
  }

  /// What the first screen shows: today, as new as this phone can make it. Two askers wait for the same answer.
  Future<void> loadToday() => _loadingToday ??= () async {
    await sendOwn();
    if (!isGone) await loadDay(currentDate);
  }().whenComplete(() => _loadingToday = null);

  /// Whether the server has any of this, for a screen that only leads to the page. Asked once.
  Future<void> find() async {
    if (knows == null) await loadDay(currentDate);
  }

  /// What is there already stays on the screen while it is asked for anew. Resolves to whether it is there.
  Future<bool> loadDay(LocalDate date) =>
      _ask('The time of $date', () => api.getTimeDay(date: date), (day) => _days[date] = day, () => _days.containsKey(date));

  /// What is usual on the four weeks before a day: the server says it of the last day of those asked
  /// for, so that day is asked for alone.
  Future<bool> loadUsual(LocalDate date) =>
      _ask('What is usual before $date', () => api.listTime(from: date, to: date), (report) => _usuals[date] = report.usual, () => _usuals.containsKey(date));

  /// The days of a look back that ends today, and what they add up to.
  Future<bool> loadReport(TimePeriod period) {
    final to = currentDate;
    return _ask(
      'The time of the last ${period.days} days',
      () => api.listTime(from: periodFrom(to, period), to: to),
      (report) => _reports[period] = report,
      () => _reports.containsKey(period),
    );
  }

  /// Whether WakaTime is linked. Forgetting the days does not make the link out of date, so it is kept whenever it comes.
  Future<bool> loadLink() => _ask('The link with WakaTime', api.getCodingLink, (answer) => link = answer, () => link != null, whenever: true);

  Future<bool> _ask<T>(String what, Future<T> Function() ask, void Function(T answer) take, bool Function() there, {bool whenever = false}) async {
    if (knows == false) return false;
    final asked = _turn;
    try {
      final answer = await ask();
      if (isGone) return false;
      knows = true;
      if (whenever || asked == _turn) take(answer);
      changed();
      return true;
    } on Object catch (error) {
      if (isGone) return false;
      if (error case ApiProblem(status: 404)) {
        knows = false;
        changed();
        return false;
      }
      debugPrint('$what could not be read: $error');
      return there();
    }
  }

  /// The days read from WakaTime are others than before. Today is asked about again at once when it
  /// was known, because the first screen may be showing it and nothing there would ask.
  void _codingChanged() {
    final today = currentDate;
    final shown = _days.containsKey(today);
    link = _ref.read(codingProvider).link ?? link;
    forget();
    if (shown) unawaited(loadDay(today));
  }

  /// Days that were read may be gone or new ones there: everything is asked for again when it is
  /// next looked at. That is so after the link with WakaTime changed and after the phones' days were removed.
  void forget() {
    _turn++;
    _days.clear();
    _usuals.clear();
    _reports.clear();
    changed();
  }

  /// Has everything the phones sent of their use removed. Resolves to how many days that was.
  Future<int> forgetScreen() async {
    final answer = await api.forgetScreen();
    if (!isGone) forget();
    return answer.days;
  }
}
