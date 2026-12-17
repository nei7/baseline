import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/alarms.dart';
import '../../app/providers.dart';
import '../../app/store.dart';
import '../../app/theme.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

/// Its number among the notifications of the phone.
const _restRingId = 1;

final restTimerProvider = ChangeNotifierProvider<RestTimer>((ref) {
  ref.watch(userIdProvider);
  return RestTimer(ref.read(timerBookProvider));
});

/// The rest between sets. One for the whole app, so it keeps counting while the person looks at
/// another screen. It counts towards a moment in time, not ticks: a phone that put the app to
/// sleep shows the right time when it wakes up, and rings while it sleeps.
class RestTimer extends Store {
  RestTimer(this._book) {
    _book.add(this, () {
      final ends = _endsAt;
      return [if (ends != null) (id: _restRingId, at: ends, title: t('training.rest.over'), body: null, path: _path)];
    });
  }

  final TimerBook _book;
  DateTime? _endsAt;

  /// The workout it rests in: where a tapped notification leads.
  String _path = '/training';
  Duration _total = Duration.zero;
  Timer? _tick;
  Timer? _ended;

  /// Set for a moment after the rest ran out, so the screen can say so.
  bool justEnded = false;

  bool get running => _endsAt != null;
  Duration get _left => _endsAt?.difference(DateTime.now()) ?? Duration.zero;
  int get remainingSec => (_left.inMilliseconds / 1000).ceil().clamp(0, 1 << 30);

  /// 1 at the start of the rest, 0 at its end.
  double get fraction => _total.inMilliseconds == 0 ? 0 : (_left.inMilliseconds / _total.inMilliseconds).clamp(0, 1);

  void start(int seconds, {required String workoutId}) {
    if (seconds <= 0) return stop();
    _path = '/training/workout/$workoutId';
    unawaited(_book.askOnce());
    _total = Duration(seconds: seconds);
    _endsAt = DateTime.now().add(_total);
    justEnded = false;
    _tick ??= Timer.periodic(const Duration(milliseconds: 250), (_) => _check());
    changed();
  }

  void _check() {
    if (_left > Duration.zero) return changed();
    // Found out late, the phone was asleep: Android has rung already.
    final late = _left < const Duration(seconds: -3);
    stop();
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
  }

  void stop() {
    _endsAt = null;
    _tick?.cancel();
    _tick = null;
    changed();
  }

  @override
  void dispose() {
    _book.remove(this);
    _tick?.cancel();
    _ended?.cancel();
    super.dispose();
  }
}

/// The rest at the bottom of the workout, where the thumb reaches it between sets.
class RestTimerBar extends ConsumerWidget {
  const RestTimerBar({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final timer = ref.watch(restTimerProvider);
    if (!timer.running && !timer.justEnded) return const SizedBox.shrink();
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
      label: t('training.rest.label'),
      child: Container(
        decoration: BoxDecoration(
          color: context.colors.background,
          border: Border(top: BorderSide(color: context.colors.border)),
        ),
        padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
        child: timer.running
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
