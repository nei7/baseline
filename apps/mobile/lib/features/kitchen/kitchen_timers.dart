import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/schema.g.dart';
import '../../app/alarms.dart';
import '../../app/personal_store.dart';
import '../../app/router.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../domain/ticks.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

/// [path] is the step it belongs to, [ringId] its number among the notifications of the phone.
typedef KitchenTimer = ({String id, String label, String path, DateTime endsAt, int ringId});

final kitchenTimersProvider = personalStore(KitchenTimers.new);

const _key = 'kitchen:timers';
const _firstRingId = 100;

/// How long a timer that ran out is still worth ringing for, and showing.
const _ringsFor = Duration(hours: 1);

/// Timers of a kitchen: several at once, because the pasta and the sauce do not wait for each other.
/// They belong to the whole app, count towards a moment in time and are kept on the phone.
///
/// Each is given to Android as soon as it starts, so it rings on time whatever happens to the app:
/// on the screen, in the back, or closed. The app itself only shows how much is left. While it is
/// off the screen Android shows that too, a quiet countdown, and the buttons under it and under
/// the ring do what the ones in the app do.
class KitchenTimers extends PersonalStore {
  KitchenTimers(super.ref) : _alarms = ref.read(alarmsProvider), _book = ref.read(timerBookProvider) {
    _book.add(this, _plan);
    restored = _restore();
  }

  final Alarms _alarms;
  final TimerBook _book;
  List<KitchenTimer> timers = const [];
  Timer? _tick;
  Future<void> _planning = Future.value();

  /// Done when the timers kept on the phone are here, and Android was told about them again.
  late final Future<void> restored;

  Future<void> _restore() async {
    final stored = await kept(_key, (json) => [for (final item in json['items'] as List) _timerOf(item as Json)]);
    // A timer that ran out long ago is of no use to anybody.
    final recent = DateTime.now().subtract(_ringsFor);
    final alive = [...?stored?.where((timer) => timer.endsAt.isAfter(recent))];
    if (alive.isNotEmpty) {
      timers = [...alive, ...timers];
      _show();
    }
    // The version of the app before this one asked Android another way, which is gone.
    await _plan();
  }

  static KitchenTimer _timerOf(Json json) => (
    id: json['id'] as String,
    label: json['label'] as String,
    path: json['path'] as String,
    endsAt: DateTime.fromMillisecondsSinceEpoch(json['endsAt'] as int),
    ringId: json['ringId'] as int,
  );

  void _show() {
    _tick?.cancel();
    _tick = timers.isEmpty ? null : Timer.periodic(const Duration(milliseconds: 500), (_) => changed());
    changed();
  }

  Future<void> _set(List<KitchenTimer> next) async {
    timers = next;
    _show();
    await keep(_key, {
      'items': [
        for (final timer in next)
          {'id': timer.id, 'label': timer.label, 'path': timer.path, 'endsAt': timer.endsAt.millisecondsSinceEpoch, 'ringId': timer.ringId},
      ],
    });
  }

  /// All the timers, as Android shows them from now on.
  Future<void> _plan() => _planning = _planning.then((_) async {
    if (isGone) return;
    final (now, date) = (DateTime.now(), currentDate);
    await _alarms.keep(kitchenGroup, [for (final timer in timers) ..._notices(timer, now, date)]);
  });

  /// A timer rings at its end, until it is heard. Off the screen it counts down before that. What
  /// is cooking is nobody else's business: a locked screen says only that a timer is there.
  List<PhoneNotice> _notices(KitchenTimer timer, DateTime now, LocalDate date) {
    final buttons = [
      (label: t('recipes.timers.more'), tick: KitchenTick(timer.id, timer.endsAt, date, TimerWay.more).text),
      (label: t('recipes.timers.stop'), tick: KitchenTick(timer.id, timer.endsAt, date, TimerWay.over).text),
    ];
    return [
      if (_book.away && timer.endsAt.isAfter(now))
        PhoneNotice(
          id: timer.ringId,
          at: now,
          channel: NoticeChannel.timers,
          title: timer.label,
          path: timer.path,
          buttons: buttons,
          locked: (title: t('recipes.timers.label'), body: null),
          until: timer.endsAt,
          quiet: true,
          ongoing: true,
          countsTo: timer.endsAt,
        ),
      PhoneNotice(
        id: timer.ringId,
        at: timer.endsAt,
        channel: NoticeChannel.timers,
        title: t('recipes.timers.over'),
        body: timer.label,
        path: timer.path,
        buttons: buttons,
        locked: (title: t('recipes.timers.over'), body: null),
        until: timer.endsAt.add(_ringsFor),
        exact: true,
        untilHeard: true,
      ),
    ];
  }

  /// A tap on a button under a notification. One that names another end than the timer has now
  /// was taken in before, or is of a timer that is gone: nothing happens.
  Future<void> answer(KitchenTick tick) async {
    await restored;
    final timer = timers.where((timer) => timer.id == tick.timerId && timer.endsAt.millisecondsSinceEpoch == tick.endsAt.millisecondsSinceEpoch).firstOrNull;
    if (timer == null) return;
    await (tick.way == TimerWay.more ? addMinute(timer) : stop(timer));
  }

  Future<void> start({required String label, required String path, required double minutes}) async {
    final others = [...timers.where((timer) => timer.path != path)];
    final replaced = timers.where((timer) => timer.path == path).firstOrNull;
    var ringId = replaced?.ringId ?? _firstRingId;
    while (others.any((timer) => timer.ringId == ringId)) {
      ringId++;
    }
    final timer = (
      id: newId(),
      label: label,
      path: path,
      endsAt: DateTime.now().add(Duration(seconds: (minutes * 60).round().clamp(1, 1 << 30))),
      ringId: ringId,
    );
    await _set([...others, timer]);
    // Asked before the first one is planned: Android shows nothing of an app it does not let.
    await _book.askOnce();
    await _plan();
  }

  /// A minute longer: from now when the time is already up, from the planned end otherwise.
  Future<void> addMinute(KitchenTimer timer) async {
    final now = DateTime.now();
    final from = timer.endsAt.isAfter(now) ? timer.endsAt : now;
    final longer = (id: timer.id, label: timer.label, path: timer.path, endsAt: from.add(const Duration(minutes: 1)), ringId: timer.ringId);
    await _set([for (final other in timers) other.id == timer.id ? longer : other]);
    // What rings now stops; the same number is planned again.
    await _plan();
  }

  Future<void> stop(KitchenTimer timer) async {
    await _set([...timers.where((other) => other.id != timer.id)]);
    await _plan();
  }

  // What is planned with Android stays when this goes: the app may be closing with something on
  // the stove. When somebody logs out, all of it is taken off the phone (Alarms.forget).
  @override
  void dispose() {
    _book.remove(this);
    _tick?.cancel();
    super.dispose();
  }
}

/// The timers of the kitchen, above the tabs on every screen.
class KitchenTimersBar extends ConsumerWidget {
  const KitchenTimersBar({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final kitchen = ref.watch(kitchenTimersProvider);
    if (kitchen.timers.isEmpty) return const SizedBox.shrink();
    final now = DateTime.now();
    final rows = [...kitchen.timers]..sort((a, b) => a.endsAt.compareTo(b.endsAt));
    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: t('recipes.timers.label'),
      child: Container(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.35),
        decoration: BoxDecoration(
          color: context.colors.background,
          border: Border(top: BorderSide(color: context.colors.border)),
        ),
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 4, 12, 4),
          child: Rows([for (final timer in rows) _row(context, kitchen, timer, (timer.endsAt.difference(now).inMilliseconds / 1000).ceil())], gap: 0),
        ),
      ),
    );
  }

  Widget _row(BuildContext context, KitchenTimers kitchen, KitchenTimer timer, int left) {
    final over = left <= 0;
    return Row(
      key: ValueKey(timer.id),
      spacing: 8,
      children: [
        Expanded(
          child: InkWell(
            onTap: () => openPath(timer.path),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(timer.label, style: context.tiny, maxLines: 1, overflow: TextOverflow.ellipsis),
                  Semantics(
                    liveRegion: over,
                    child: Text(
                      over ? t('recipes.timers.over') : formatClock(left),
                      style: context.title.copyWith(fontSize: 20, height: 1.25, fontFeatures: tabular),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        Btn(
          t('recipes.timers.more'),
          semanticLabel: t('recipes.timers.moreLabel', {'name': timer.label}),
          look: Look.soft,
          tone: Tone.neutral,
          onPressed: () => kitchen.addMinute(timer),
        ),
        Btn(
          t('recipes.timers.stop'),
          semanticLabel: t('recipes.timers.stopLabel', {'name': timer.label}),
          look: over ? Look.solid : Look.ghost,
          tone: over ? Tone.primary : Tone.neutral,
          onPressed: () => kitchen.stop(timer),
        ),
      ],
    );
  }
}
