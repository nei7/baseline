import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../../api/schema.g.dart';
import '../../app/alarms.dart';
import '../../app/personal_store.dart';
import '../../domain/dates.dart';
import '../../domain/ticks.dart';
import '../../domain/training.dart';
import '../../domain/words.dart';
import '../../domain/workout_notice.dart';
import '../../i18n/texts.dart';
import 'rest_timer.dart';
import 'set_timer.dart';
import 'training_store.dart';

/// Its number among the notifications of the phone.
const workoutNoticeId = 1;

const _key = 'workout:notice';

final workoutNoticeProvider = personalStore(WorkoutNotice.new);

/// The one notification of a workout in progress, while the app is off the screen: the rest that
/// counts, the next set with a button that ticks it off, the clock of a timed set. What it says and
/// when is worked out ahead (domain/workout_notice.dart) and handed to Android, so it goes on also
/// when the app is closed. On the screen the workout shows itself, and the notification is gone.
class WorkoutNotice extends PersonalStore {
  WorkoutNotice(super.ref)
    : _alarms = ref.read(alarmsProvider),
      _book = ref.read(timerBookProvider),
      _training = ref.read(trainingProvider),
      _rest = ref.read(restTimerProvider),
      _clock = ref.read(setTimerProvider) {
    _book.add(this, _turned);
    for (final store in _watched) {
      store.addListener(_followed);
    }
    // Opened again, the app takes the place of what an earlier one had left with Android.
    if (!_book.away) unawaited(plan());
  }

  final Alarms _alarms;
  final TimerBook _book;
  final TrainingStore _training;
  final RestTimer _rest;
  final SetTimer _clock;
  List<ChangeNotifier> get _watched => [_training, _rest, _clock];

  Future<void> _planning = Future.value();

  /// Whether Android was given a plan by this app and not an earlier one: from then on it is kept
  /// in step with every change.
  bool _planned = false;

  /// What the plan was worked out from. The clocks tell of every tick, and most of them change nothing.
  Object? _from;

  Object get _now => (_book.away, _training.active?.id, _training.active?.rev, _rest.endsAt, _clock.clock, _training.exercises.length);

  void _followed() {
    if (!isGone && _planned && _book.away && _now != _from) unawaited(plan());
  }

  Future<void> _turned() => plan(anew: true);

  /// Tells Android what to show from now on. [anew]: what is on the screen of the phone is drawn
  /// again, without a sound: a button of it was touched, or the app has just left the screen.
  Future<void> plan({bool anew = false}) => _planning = _planning.then((_) async {
    try {
      await _plan(anew: anew);
    } on Exception catch (error) {
      // One plan that failed must not stand in the way of the next.
      debugPrint('The workout could not be shown: $error');
    }
  });

  Future<void> _plan({required bool anew}) async {
    if (isGone) return;
    await (_training.restore(), _rest.settled, _clock.settled).wait;
    if (isGone) return;
    _planned = true;
    _from = _now;
    final notices = _notices();
    if (notices.isEmpty) {
      await db.forget(_key).onError((_, _) {});
      await _alarms.keep(workoutGroup, const []);
      return _alarms.wakeAt(setGroup, const []);
    }
    // What Android was already told, and what it says now, it goes on saying: drawn again it would
    // cut off its own sound. Only what is new comes now, quietly.
    final known = anew ? null : await kept(_key, (json) => json);
    final first = notices.first;
    if ((known?['said'] as Json?)?[_said(first)] case final int at when at <= first.at.millisecondsSinceEpoch) {
      notices[0] = _at(first, DateTime.fromMillisecondsSinceEpoch(at), quiet: known!['quiet'] == at);
    }
    await keep(_key, {
      'of': _of(_training.active),
      'quiet': notices.first.quiet ? notices.first.at.millisecondsSinceEpoch : null,
      'said': {for (final notice in notices) _said(notice): notice.at.millisecondsSinceEpoch},
    });
    if (isGone) return;
    await _alarms.keep(workoutGroup, notices);
    // Android rings at the end of a timed set by itself. The app is woken to write the set down.
    final ends = switch (_clock.clock) {
      (setId: _, :final startsAt, targetSec: final target?) => [startsAt.add(Duration(seconds: target))],
      _ => const <DateTime>[],
    };
    await _alarms.wakeAt(setGroup, ends, exact: true);
  }

  static String _of(Workout? workout) => '${workout?.id}:${workout?.rev}';

  /// What a notice says, whenever it comes.
  static String _said(PhoneNotice notice) => jsonEncode(notice.toJson()..removeWhere((key, _) => const {'at', 'quiet', 'exact', 'until'}.contains(key)));

  static PhoneNotice _at(PhoneNotice notice, DateTime at, {required bool quiet}) => PhoneNotice(
    id: notice.id,
    at: at,
    channel: notice.channel,
    title: notice.title,
    body: notice.body,
    path: notice.path,
    buttons: notice.buttons,
    locked: notice.locked,
    until: notice.until,
    exact: true,
    quiet: quiet,
    ongoing: notice.ongoing,
    countsTo: notice.countsTo,
    countsFrom: notice.countsFrom,
  );

  List<PhoneNotice> _notices() {
    final workout = _training.active;
    if (!_book.away || workout == null) return [];
    final now = DateTime.now();
    final frames = workoutFrames(
      workout,
      now: now,
      restEndsAt: _rest.endsAt,
      clock: _clock.clock,
      exercises: _training.exerciseById,
      historyOf: _training.historyOf,
    );
    final touched = DateTime.tryParse(workout.updatedAt)?.toLocal() ?? now;
    final last = [touched, for (final frame in frames.where((frame) => frame.loud)) frame.at].reduce((a, b) => a.isAfter(b) ? a : b);
    final forgotten = last.add(workoutForgottenAfter);
    if (!forgotten.isAfter(now)) return [];
    return [for (final frame in frames) _notice(frame, workout.id, workout.date, forgotten)];
  }

  PhoneNotice _notice(WorkoutFrame frame, String workoutId, LocalDate date, DateTime forgotten) {
    final set = frame.set;
    final name = exerciseName(set?.exercise);
    final exercise = name.isEmpty ? t('training.workout.unknownExercise') : name;
    NoticeButton button(String label, SetWay way) => (label: label, tick: SetTick(set!.set.id, date, way).text);
    final (String title, String body, List<NoticeButton> buttons) = switch (frame.moment) {
      WorkoutMoment.rest => (
        t('training.rest.label'),
        '${t('training.notice.next', {'name': exercise})}\n${_goal(set!)}',
        [
          (label: t('training.rest.longer'), tick: RestTick(frame.countsTo!, date, TimerWay.more).text),
          (label: t('training.rest.skip'), tick: RestTick(frame.countsTo!, date, TimerWay.over).text),
        ],
      ),
      WorkoutMoment.next => (
        exercise,
        _goal(set!),
        [if (set.timed) button(t('training.setClock.start'), SetWay.start) else if (set.ready) button(t('training.notice.done'), SetWay.done)],
      ),
      WorkoutMoment.prepare => (t('training.setClock.prepare'), '$exercise\n${_goal(set!)}', [button(t('common.cancel'), SetWay.stop)]),
      WorkoutMoment.hold => (exercise, _goal(set!), [button(t('training.setClock.stop'), SetWay.stop)]),
      WorkoutMoment.done => (t('training.notice.allDone'), t('training.notice.allDoneBody'), const []),
    };
    return PhoneNotice(
      id: workoutNoticeId,
      at: frame.at,
      channel: NoticeChannel.workout,
      title: title,
      body: body,
      path: '/training/workout/$workoutId',
      buttons: buttons,
      // Which exercise and with what is nobody else's business.
      locked: (title: t('alarms.workout'), body: null),
      until: forgotten,
      exact: true,
      quiet: !frame.loud,
      ongoing: true,
      countsTo: frame.countsTo,
      countsFrom: frame.countsFrom,
    );
  }

  /// "Seria 3 z 4 · 60 kg × 10".
  String _goal(SetAhead set) {
    final place = {'n': set.number, 'of': set.of};
    final kind = set.set.type == SetType.working
        ? t('training.notice.set', place)
        : t('training.notice.kindOfSet', {...place, 'kind': t('training.setType.${set.set.type.wire}')});
    final plan = set.entry.prescription;
    final bodyweight = set.exercise?.tracking == Tracking.bodyweightReps;
    final load = (set.weightKg ?? 0) > 0 ? '${bodyweight ? '+' : ''}${formatDecimal(set.weightKg)} kg' : null;
    final goal = set.timed
        ? (set.targetSec == null ? null : formatClock(set.targetSec!))
        : load != null && set.reps != null
        ? '$load × ${set.reps}'
        : set.reps != null
        ? t('training.notice.reps', {'n': set.reps})
        : plan != null
        ? t('training.notice.reps', {'n': '${plan.repMin}–${plan.repMax}'})
        : null;
    return [kind, ?goal].join(' · ');
  }

  /// A tap on one of its buttons. What it changes is kept and shown before anything is sent. One
  /// that was taken in before, or names a set that waits no more, changes nothing.
  Future<void> answer(Tick tick) async {
    await (_training.restore(), _rest.settled, _clock.settled).wait;
    Future<void>? sent;
    switch (tick) {
      case RestTick():
        await _rest.answer(tick);
      case SetTick(:final setId, way: SetWay.done):
        // By hand, while its clock was running or not: the set is done either way.
        if (_training.tickSet(setId) case final done?) {
          sent = done.sent;
          if (_clock.clock?.setId == setId) _clock.drop();
          _rest.start(restAfter(done.entry));
        }
      case SetTick(:final setId, way: SetWay.start):
        startClock(setId);
      case SetTick(:final setId, way: SetWay.stop):
        if (_clock.clock?.setId == setId) _clock.stop();
      default:
        return;
    }
    // Drawn again also when nothing changed: Android took the buttons away under the finger.
    await plan(anew: true);
    await sent;
  }

  /// Starts the clock of a set of the workout in progress, unless it is done or its clock runs.
  void startClock(String setId) {
    final workout = _training.active;
    final place = workout == null ? null : placeOf(workout, setId);
    if (workout == null || place == null || place.entry.sets[place.index].completedAt != null || _clock.clock?.setId == setId) return;
    final set = aheadAt(workout, place, _training.exerciseById, _training.historyOf);
    if (set.timed) _clock.start(setId, set.targetSec, workoutId: workout.id, name: exerciseName(set.exercise));
  }

  /// For an app that Android woke, on the screen or without one: a timed set that has ended is
  /// written down, and what Android shows of a workout that has changed meanwhile is told anew.
  Future<void> catchUp() async {
    await (_training.restore(), _rest.settled, _clock.settled).wait;
    if (isGone) return;
    _clock.check();
    final told = await kept(_key, (json) => json['of']);
    if (_training.active == null || (told != null && told != _of(_training.active))) await plan();
    await _planning;
  }

  @override
  void dispose() {
    _book.remove(this);
    for (final store in _watched) {
      store.removeListener(_followed);
    }
    super.dispose();
  }
}
