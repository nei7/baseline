import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/alarms.dart';
import '../../app/personal_store.dart';
import '../../domain/training.dart';
import '../../domain/workout_notice.dart';
import 'rest_timer.dart';
import 'training_store.dart';

const _key = 'set:timer';

final setTimerProvider = personalStore(SetTimer.new);

/// The clock of one set that is counted by time: a few seconds to get into position, then down to
/// its goal, or up from zero when it has none. One for the whole app, like the rest, and like the
/// rest it counts towards a moment in time.
///
/// It ends by itself at the goal, or when it is stopped, and then with the time that really passed.
/// Either way the set is written down and the rest after it begins. It is kept on the phone: a set
/// that ended while the app was asleep or closed is written down when the app is next awake, with
/// the moment it really ended at.
class SetTimer extends PersonalStore {
  SetTimer(super.ref) : _ref = ref, _book = ref.read(timerBookProvider) {
    settled = _restore();
  }

  final Ref _ref;
  final TimerBook _book;
  SetClock? _clock;
  String _workoutId = '';

  /// What it is a set of, for the bar at the bottom.
  String name = '';

  /// What was last asked for is kept on the phone.
  late Future<void> settled;
  Timer? _tick;

  /// The last whole second that was heard, so that none sounds twice.
  int _heard = 0;

  SetClock? get clock => _clock;
  bool get running => _clock != null;

  Duration get _passed => switch (_clock) {
    final clock? => DateTime.now().difference(clock.startsAt),
    null => Duration.zero,
  };
  bool get preparing => running && _passed.isNegative;

  /// Seconds to the beginning, seconds left, or seconds so far.
  int get shown {
    final (target, passed) = (_clock?.targetSec, _passed.inMilliseconds / 1000);
    if (passed < 0) return (-passed).ceil();
    return target == null ? passed.floor() : (target - passed).ceil().clamp(0, 1 << 30);
  }

  /// 1 at the start of the set, 0 at its goal.
  double get fraction => switch (_clock?.targetSec) {
    final target? => (1 - _passed.inMilliseconds / (target * 1000)).clamp(0, 1).toDouble(),
    null => 1,
  };

  Future<void> _restore() async {
    final known = await kept(
      _key,
      (json) => (
        clock: (setId: json['set'] as String, startsAt: DateTime.fromMillisecondsSinceEpoch(json['startsAt'] as int), targetSec: json['target'] as int?),
        workoutId: json['workout'] as String,
        name: json['name'] as String,
      ),
    );
    // Started meanwhile, a clock is newer than the one kept.
    if (known == null || _clock != null) return;
    // The workout is needed to write the set down in.
    await _ref.read(trainingProvider).restore();
    if (isGone || _clock != null) return;
    _clock = known.clock;
    _workoutId = known.workoutId;
    name = known.name;
    _count();
    check();
  }

  void _count() {
    _tick ??= Timer.periodic(const Duration(milliseconds: 100), (_) => check());
    changed();
  }

  Future<void> _keep() async {
    final clock = _clock;
    if (isGone) return;
    try {
      await (clock == null
          ? db.forget(_key)
          : db.write(_key, {
              'set': clock.setId,
              'startsAt': clock.startsAt.millisecondsSinceEpoch,
              'target': clock.targetSec,
              'workout': _workoutId,
              'name': name,
            }));
    } on Exception catch (error) {
      debugPrint('The clock of the set could not be kept: $error');
    }
  }

  void _settle() => settled = settled.then((_) => _keep());

  /// The clock of a set, after the time to get ready. A rest that still counts is over with it.
  void start(String setId, int? targetSec, {required String workoutId, required String name}) {
    _ref.read(restTimerProvider).stop();
    unawaited(_book.askOnce());
    _clock = (setId: setId, startsAt: DateTime.now().add(const Duration(seconds: setPrepareSec)), targetSec: targetSec);
    _workoutId = workoutId;
    this.name = name;
    _heard = 0;
    _count();
    _settle();
  }

  /// Stopped while getting ready it was no set at all; later it lasted as long as it did.
  void stop() {
    final clock = _clock;
    if (clock == null) return;
    final seconds = _passed.inSeconds;
    seconds < 1 ? drop() : _end(clock, seconds, DateTime.now());
  }

  /// Nothing is written down: the set was ticked off by hand, or is gone together with its workout.
  void drop() {
    if (_clock == null) return;
    _clock = null;
    _tick?.cancel();
    _tick = null;
    changed();
    _settle();
  }

  void _end(SetClock clock, int seconds, DateTime endedAt) {
    // Written down first: closed between the two, the app would find the set done and let the clock go.
    final entry = _ref.read(trainingProvider).finishTimedSet(_workoutId, clock.setId, seconds, endedAt);
    if (entry != null) _ref.read(restTimerProvider).start(restAfter(entry), from: endedAt);
    drop();
  }

  /// Where the clock stands now. Also called when Android wakes the app for the end of the set.
  void check() {
    final clock = _clock;
    if (clock == null) return;
    final (target, passed) = (clock.targetSec, _passed);
    if (target != null && passed >= Duration(seconds: target)) {
      // On the screen the app says it is over; off the screen Android has.
      if (!_book.away && passed < Duration(seconds: target + 3)) {
        unawaited(beep(long: true));
        unawaited(shake());
      }
      return _end(clock, target, clock.startsAt.add(Duration(seconds: target)));
    }
    // The last seconds before it begins, and the last before it ends.
    final left = passed.isNegative || target != null ? shown : setLastSec + 1;
    final mark = passed.isNegative ? -left : left;
    if (left <= setLastSec && mark != _heard) {
      _heard = mark;
      if (!_book.away) unawaited(beep());
    }
    changed();
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }
}
