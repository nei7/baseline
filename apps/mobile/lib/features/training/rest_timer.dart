import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/alarms.dart';
import '../../app/personal_store.dart';
import '../../app/theme.dart';
import '../../domain/ticks.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import 'set_timer.dart';

const _key = 'rest:timer';

/// How much longer the button under the notification makes the rest.
const _longerSec = 30;

final restTimerProvider = personalStore(RestTimer.new);

/// The rest between sets. One for the whole app, so it keeps counting while the person looks at
/// another screen. It counts towards a moment in time, not ticks: a phone that put the app to
/// sleep shows the right time when it wakes up, and rings while it sleeps.
///
/// While the app is off the screen Android shows the rest in the notification of the workout
/// (workout_notice.dart). The rest is kept on the phone, so a tap on a button there finds it also
/// when the app was closed meanwhile.
class RestTimer extends PersonalStore {
  RestTimer(super.ref) : _book = ref.read(timerBookProvider) {
    settled = _restore();
  }

  final TimerBook _book;
  DateTime? _endsAt;

  /// What was last asked for is kept on the phone.
  late Future<void> settled;

  Duration _total = Duration.zero;
  Timer? _tick;
  Timer? _ended;

  /// Set for a moment after the rest ran out, so the screen can say so.
  bool justEnded = false;

  bool get running => _endsAt != null;
  DateTime? get endsAt => _endsAt;
  Duration get _left => _endsAt?.difference(DateTime.now()) ?? Duration.zero;
  int get remainingSec => (_left.inMilliseconds / 1000).ceil().clamp(0, 1 << 30);

  /// 1 at the start of the rest, 0 at its end.
  double get fraction => _total.inMilliseconds == 0 ? 0 : (_left.inMilliseconds / _total.inMilliseconds).clamp(0, 1);

  Future<void> _restore() async {
    final known = await kept(_key, (json) => (ends: DateTime.fromMillisecondsSinceEpoch(json['endsAt'] as int), total: json['total'] as int));
    // Started meanwhile, a rest is newer than the one kept. One that is over is of no use.
    if (known == null || _endsAt != null || !known.ends.isAfter(DateTime.now())) return;
    _endsAt = known.ends;
    _total = Duration(milliseconds: known.total);
    _count();
  }

  void _count() {
    _tick ??= Timer.periodic(const Duration(milliseconds: 250), (_) => _check());
    changed();
  }

  /// Keeps the rest as it stands.
  void _settle() => settled = settled.then((_) => _keep());

  Future<void> _keep() async {
    final ends = _endsAt;
    if (isGone) return;
    try {
      await (ends == null ? db.forget(_key) : db.write(_key, {'endsAt': ends.millisecondsSinceEpoch, 'total': _total.inMilliseconds}));
    } on Exception catch (error) {
      debugPrint('The rest could not be kept: $error');
    }
  }

  /// A tap on a button under the countdown. One that names another end than the rest has now was
  /// taken in before, or is of a rest that is over: nothing happens.
  Future<void> answer(RestTick tick) async {
    await settled;
    if (_endsAt?.millisecondsSinceEpoch != tick.endsAt.millisecondsSinceEpoch) return;
    tick.way == TimerWay.more ? add(_longerSec) : stop();
    await settled;
  }

  /// [from]: when the set before it ended, if that was not just now.
  void start(int seconds, {DateTime? from}) {
    final ends = (from ?? DateTime.now()).add(Duration(seconds: seconds));
    if (!ends.isAfter(DateTime.now())) return stop();
    unawaited(_book.askOnce());
    _total = Duration(seconds: seconds);
    _endsAt = ends;
    justEnded = false;
    _count();
    _settle();
  }

  /// The rest ran out by itself. What Android shows of it stays: off the screen that is how the
  /// person learns of it, and it goes when the app comes back.
  void _over() {
    _endsAt = null;
    _tick?.cancel();
    _tick = null;
    changed();
    _settle();
  }

  void _check() {
    if (_left > Duration.zero) return changed();
    // Found out late, the phone was asleep: Android has rung already.
    final late = _left < const Duration(seconds: -3);
    _over();
    if (late) return;
    justEnded = true;
    unawaited(shake());
    _ended?.cancel();
    _ended = Timer(const Duration(seconds: 4), () {
      justEnded = false;
      changed();
    });
    changed();
  }

  /// Moves the end of the rest; a negative number shortens it.
  void add(int seconds) {
    final ends = _endsAt;
    if (ends == null) return;
    _endsAt = ends.add(Duration(seconds: seconds));
    _total = Duration(seconds: (_total.inSeconds + seconds).clamp(1, 1 << 30));
    _check();
    _settle();
  }

  void stop() {
    _endsAt = null;
    _tick?.cancel();
    _tick = null;
    changed();
    _settle();
  }

  @override
  void dispose() {
    _tick?.cancel();
    _ended?.cancel();
    super.dispose();
  }
}

/// The rest at the bottom of the workout, or the clock of a set that is timed, where the thumb
/// reaches it. Never both: whoever holds a plank does not rest.
class RestTimerBar extends ConsumerWidget {
  const RestTimerBar({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timer = ref.watch(restTimerProvider);
    final clock = ref.watch(setTimerProvider);
    if (!clock.running && !timer.running && !timer.justEnded) return const SizedBox.shrink();
    Widget step(String key, int seconds) => Btn(
      t('training.rest.$key'),
      semanticLabel: t('training.rest.${key}Label'),
      look: Look.soft,
      tone: Tone.neutral,
      small: true,
      onPressed: () => timer.add(seconds),
    );
    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: t(clock.running ? 'training.setClock.label' : 'training.rest.label'),
      child: Container(
        decoration: BoxDecoration(
          color: context.colors.background,
          border: Border(top: BorderSide(color: context.colors.border)),
        ),
        padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
        child: clock.running
            ? Row(
                spacing: 10,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(clock.preparing ? t('training.setClock.prepare') : clock.name, style: context.tiny, maxLines: 1, overflow: TextOverflow.ellipsis),
                        Text(formatClock(clock.shown), style: context.title.copyWith(height: 1.2, fontFeatures: tabular)),
                        const SizedBox(height: 4),
                        Bar(clock.fraction, height: 4),
                      ],
                    ),
                  ),
                  Btn(t(clock.preparing ? 'common.cancel' : 'training.setClock.stop'), icon: LucideIcons.square, onPressed: clock.stop),
                ],
              )
            : timer.running
            ? Row(
                spacing: 6,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(t('training.rest.label'), style: context.tiny),
                        Text(formatClock(timer.remainingSec), style: context.title.copyWith(height: 1.2, fontFeatures: tabular)),
                        const SizedBox(height: 4),
                        Bar(timer.fraction, height: 4),
                      ],
                    ),
                  ),
                  const SizedBox(width: 4),
                  step('less', -15),
                  step('more', 15),
                  Btn(t('training.rest.skip'), look: Look.ghost, tone: Tone.neutral, small: true, onPressed: timer.stop),
                ],
              )
            : Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Semantics(liveRegion: true, child: Text(t('training.rest.over'), style: context.strong)),
              ),
      ),
    );
  }
}
