import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/health.dart';
import '../../app/personal_store.dart';
import '../../app/providers.dart';
import '../../domain/dates.dart';
import '../../domain/load.dart';
import 'nights_store.dart';
import 'signal_sync.dart';
import 'strap_diary.dart';

final signalsProvider = personalStore(SignalsStore.new);

/// How many days of steps are on the screen: two months, like the nights.
const stepDaysShown = 60;

/// Steps and the pulse through the day. What this phone has of them, from its strap and from Health
/// Connect, is passed on to the server; what the server made of everything it got is shown, and so is
/// the load it worked out from the pulse. No copy of it is kept on the phone.
class SignalsStore extends PersonalStore {
  SignalsStore(super.ref) : _ref = ref, _health = ref.read(healthProvider), _device = ref.read(deviceProvider);

  final Ref _ref;
  final HealthStore _health;
  final DeviceSettings _device;

  /// The days that have any, oldest first.
  List<StepDay> steps = const [];

  /// What the person said of those days. Their stress stands next to what was measured.
  List<Checkin> checkins = const [];

  /// The days whose pulse was asked for, by day.
  final Map<LocalDate, HeartDay> hearts = {};

  /// The load of the days that end on one that was asked for, and what is usual on it, by that day.
  final Map<LocalDate, LoadReport> loads = {};

  /// Whether the server works out a load. An older one has no such route, and then nothing is said
  /// of it. null until it has answered once.
  bool? knowsLoad;
  bool loaded = false;
  String? errorKey;

  /// Whether this phone reads each of them from Health Connect: the person wants it, and Android lets the app.
  ({bool steps, bool heart}) here = (steps: false, heart: false);

  /// Whether Android failed to hand over what it has.
  bool unreadable = false;

  /// Why the server did not get what is on this phone, when it did not.
  String? unsentKey;

  Future<void>? _loading;

  StepDay? stepsOn(LocalDate date) => steps.where((day) => day.date == date).firstOrNull;
  int? stressOn(LocalDate date) => checkins.where((checkin) => checkin.date == date).firstOrNull?.stress;

  /// Two screens may ask at once; they wait for the same answer.
  Future<void> load() => _loading ??= _load().whenComplete(() => _loading = null);

  /// After something changed here: a load that began before may not have seen it.
  Future<void> loadAnew() async {
    await _loading;
    if (!isGone) await load();
  }

  Future<void> _load() async {
    errorKey = null;
    final problem = await _send();
    if (isGone) return;
    unsentKey = problem == null ? null : problemMessageKey(problem);
    try {
      if (problem case ApiProblem(isNetwork: true)) throw ApiProblem.network;
      final today = currentDate;
      // The day of the person may begin later than midnight, and steps go by the calendar.
      final (from, to) = (addDays(today, -stepDaysShown), addDays(today, 1));
      final all = (await api.listSteps(from: from, to: to)).items;
      final said = (await api.listCheckins(from: from, to: to)).items;
      final asked = [for (final date in hearts.keys) await _heartOf(date)];
      if (isGone) return;
      steps = all;
      checkins = said;
      for (final day in asked) {
        hearts[day.date] = day;
      }
      loaded = true;
    } on Object catch (error) {
      if (!loaded) errorKey = problemMessageKey(error);
    }
    changed();
  }

  Future<Object?> _send() async {
    final reads = await signalsRead(_health, _device);
    if (isGone) return null;
    here = reads;
    final diary = StrapDiary(db, zoneNamed(session.timeZone));
    final strap = await fromPhone(diary.strap);
    Object? problem;
    if (strap != null) problem = await fromPhone(() => sendStrapSignals(api, diary, strap));
    if (isGone) return null;
    try {
      problem = await sendAppSignals(api, _health, session, _device) ?? problem;
      unreadable = false;
    } on PlatformException catch (error) {
      debugPrint('Steps and the pulse could not be read: $error');
      unreadable = true;
    }
    return problem;
  }

  /// The pulse of a day as the server says it. One from before there were levels of stress leaves
  /// them out of its answer: then the day has none, and the screen says nothing of them.
  Future<HeartDay> _heartOf(LocalDate date) async {
    final answer = await api.send('GET', ApiPath.getHeart(date: date)) as Json;
    return HeartDay.fromJson({'levels': const <Object?>[], 'stress': null, ...answer});
  }

  /// The load of the days that end on one. A server from before the scale of the load has no place
  /// on it in its means, and no day with one: the screen then shows the sums as they are, and never
  /// the number put in here.
  Future<LoadReport> _loadTo(LocalDate date) async {
    final answer = await api.send('GET', ApiPath.listLoad(from: loadFrom(date), to: date)) as Json;
    Object? mean(Object? value) => value is Json ? {'strain': 0, ...value} : value;
    return LoadReport.fromJson({...answer, 'recent': mean(answer['recent']), 'before': mean(answer['before'])});
  }

  /// The pulse of a day, asked for anew each time it is looked at. False when it is not there.
  Future<bool> loadHeart(LocalDate date) async {
    try {
      final day = await _heartOf(date);
      if (isGone) return false;
      hearts[date] = day;
      changed();
    } on Object catch (error) {
      debugPrint('The pulse of $date could not be read: $error');
    }
    return hearts.containsKey(date);
  }

  /// The load of the [loadDays] days that end on one, asked for anew like the pulse: the server works it
  /// out when it is read. False when it is not there.
  Future<bool> loadLoad(LocalDate date) async {
    try {
      final report = await _loadTo(date);
      if (isGone) return false;
      loads[date] = report;
      knowsLoad = true;
      changed();
    } on Object catch (error) {
      if (isGone) return false;
      if (error case ApiProblem(status: 404)) {
        knowsLoad = false;
        changed();
      } else {
        debugPrint('The load of $date could not be read: $error');
      }
    }
    return loads.containsKey(date);
  }

  /// False when Android does not let the app read it, now or since before.
  Future<bool> switchOn(HealthKind kind) async {
    if (!await _health.ask(kind)) return false;
    await _set(kind, on: true);
    return true;
  }

  /// What the server has stays there.
  Future<void> switchOff(HealthKind kind) => _set(kind, on: false);

  Future<void> _set(HealthKind kind, {required bool on}) async {
    await (kind == HealthKind.steps ? _device.setHealthSteps(on: on) : _device.setHealthHeart(on: on));
    await loadAnew();
    // New trackers may have come, and whether the phone is read every hour depends on this too.
    if (!isGone) await _ref.read(nightsProvider).loadAnew();
  }
}
