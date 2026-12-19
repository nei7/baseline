/// Steps and the pulse on their way to the server, from the strap this phone reads and from what
/// other apps and the phone itself left in Health Connect. Like nights they never wait in the outbox.
/// The days of the strap are sent until the server has them, because the strap gives them only once;
/// those of Health Connect are read anew each time.
library;

import 'package:flutter/foundation.dart';

import '../../api/api_client.dart';
import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/health.dart';
import '../../app/providers.dart';
import '../../app/session.dart';
import '../../domain/dates.dart';
import '../../domain/signals.dart';
import '../../i18n/texts.dart';
import 'strap_diary.dart';

/// How many days back steps are read. Android shows nothing older than 30 days from when it was
/// first allowed, and the first of them has to be whole.
const _stepDays = 29;

/// The pulse is much more to read, so after the first time only the last days are: a watch may hand
/// over what it has with some delay.
const _heartDays = 3;

/// Those that are over.
Future<List<WorkoutSummary>> _workouts(Api api, LocalDate from, LocalDate to) async => [
  for (final workout in (await api.listWorkouts(from: from, to: to)).items)
    if (workout.finishedAt != null) workout,
];

/// One kind of refusal is about what was sent, and then the rest may still go through.
bool _onlyThis(Object error) => error is ApiProblem && (error.status == 422 || error.status == 404);

/// Sends what the server does not have yet of the days of [strap]. The problem, when there was one.
Future<Object?> sendStrapSignals(Api api, StrapDiary diary, PairedStrap strap) async {
  final days = await diary.days();
  if (days.isEmpty) return null;
  final tracker = TrackerInput(id: strap.tracker, name: strap.name);
  final fresh = [
    for (final (:day, :sent) in days)
      if (!sent) day,
  ];
  Object? problem;
  try {
    final steps = [for (final day in fresh) ?day.steps];
    final hearts = [for (final day in fresh) ?day.heart];
    if (steps.isNotEmpty) {
      await api.syncSteps(
        body: StepsInput(tracker: tracker, days: steps),
      );
    }
    if (hearts.isNotEmpty) {
      await api.syncHeart(
        body: HeartInput(tracker: tracker, days: hearts),
      );
    }
    for (final day in fresh) {
      await diary.daySent(day);
    }
  } on Object catch (error) {
    debugPrint('The days of the strap did not reach the server: $error');
    if (!_onlyThis(error)) return error;
    problem = error;
  }

  // A workout the server has not heard of yet is not in its answer, and is found the next time.
  int? pulseAt(int second) {
    for (final (:day, sent: _) in days.reversed) {
      if (second >= day.from) return day.pulseAt(second);
    }
    return null;
  }

  try {
    final before = await diary.workoutsSent();
    final sent = <String, String>{};
    for (final WorkoutSummary(:id, :startedAt, :finishedAt) in await _workouts(api, days.first.day.date, days.last.day.date)) {
      final beats = workoutBeats(DateTime.parse(startedAt), DateTime.parse(finishedAt!), pulseAt);
      if (beats == null) continue;
      // More of it may come out of the strap later, and the times of a workout may be changed.
      final what = '$startedAt $finishedAt ${beats.nonNulls.length}';
      if (before[id] != what) {
        try {
          await api.putWorkoutHeart(
            id: id,
            body: WorkoutHeartInput(tracker: tracker, startedAt: startedAt, beats: beats),
          );
        } on Object catch (error) {
          if (!_onlyThis(error)) rethrow;
          problem ??= error;
          continue;
        }
      }
      sent[id] = what;
    }
    await diary.setWorkoutsSent(sent);
  } on Object catch (error) {
    debugPrint('The pulse of workouts did not reach the server: $error');
    problem ??= error;
  }
  return problem;
}

/// Which of the two the person wants read here, and Android lets the app read.
Future<({bool steps, bool heart})> signalsRead(HealthStore health, DeviceSettings device) async =>
    (steps: device.healthSteps && await health.allowed(HealthKind.steps), heart: device.healthHeart && await health.allowed(HealthKind.heart));

/// Reads steps and the pulse other apps left on this phone, and sends them. The problem, when there
/// was one. Throws when Android fails to hand them over.
Future<Object?> sendAppSignals(Api api, HealthStore health, Session session, DeviceSettings device) async {
  final reads = await signalsRead(health, device);
  if (!reads.steps && !reads.heart) return null;
  final zone = zoneNamed(session.timeZone);
  final now = DateTime.now();
  final today = session.today();
  final first = addDays(today, -_stepDays);
  final readTo = device.heartReadTo;
  final firstHeart = readTo == null || addDays(readTo, -_heartDays) < first ? first : addDays(readTo, -_heartDays);
  final records = await health.signals(
    to: now,
    stepsFrom: reads.steps ? momentOf(first, '00:00', zone) : null,
    heartFrom: reads.heart ? momentOf(firstHeart, '00:00', zone) : null,
  );
  final phone = TrackerInput(id: await device.phoneTracker(), name: t('signals.phone'));
  final steps = stepsToSend(records, first: first, zone: zone, phone: phone, leftOut: device.signalsLeftOut);
  final hearts = heartToSend(records, first: firstHeart, zone: zone, leftOut: device.signalsLeftOut);
  await device.setReadHere({for (final input in steps) input.tracker.id, for (final input in hearts) input.tracker.id});

  Object? problem;
  Future<bool> sent(Future<void> Function() what) async {
    try {
      await what();
      return true;
    } on Object catch (error) {
      debugPrint('Steps or the pulse did not reach the server: $error');
      problem ??= error;
      return _onlyThis(error);
    }
  }

  for (final input in steps) {
    if (!await sent(() => api.syncSteps(body: input))) return problem;
  }
  for (final input in hearts) {
    if (!await sent(() => api.syncHeart(body: input))) return problem;
  }
  if (hearts.isNotEmpty) {
    final arrived = await sent(() async {
      for (final WorkoutSummary(:id, :startedAt, :finishedAt) in await _workouts(api, firstHeart, today)) {
        for (final HeartInput(:tracker) in hearts) {
          final beats = workoutBeats(DateTime.parse(startedAt), DateTime.parse(finishedAt!), pulseOf(records.heart[tracker.id]!));
          if (beats == null) continue;
          await api.putWorkoutHeart(
            id: id,
            body: WorkoutHeartInput(tracker: tracker, startedAt: startedAt, beats: beats),
          );
        }
      }
    });
    if (!arrived) return problem;
  }
  if (reads.heart && problem == null) await device.setHeartReadTo(today);
  return problem;
}
