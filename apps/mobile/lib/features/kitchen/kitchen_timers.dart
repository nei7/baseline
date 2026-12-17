import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/schema.g.dart';
import '../../app/alarms.dart';
import '../../app/personal_store.dart';
import '../../app/router.dart';
import '../../app/theme.dart';
import '../../domain/ids.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

/// [path] is the step it belongs to, [ringId] its number among the notifications of the phone.
typedef KitchenTimer = ({String id, String label, String path, DateTime endsAt, int ringId});

final kitchenTimersProvider = personalStore(KitchenTimers.new);

const _key = 'kitchen:timers';
const _firstRingId = 100;

/// Timers of a kitchen: several at once, because the pasta and the sauce do not wait for each other.
/// They belong to the whole app, count towards a moment in time and are kept on the phone.
///
/// Each is given to Android as soon as it starts, so it rings on time whatever happens to the app:
/// on the screen, in the back, or closed. The app itself only shows how much is left.
class KitchenTimers extends PersonalStore {
  KitchenTimers(super.ref) : _alarms = ref.read(alarmsProvider), _book = ref.read(timerBookProvider) {
    unawaited(_restore());
  }

  final Alarms _alarms;
  final TimerBook _book;
  List<KitchenTimer> timers = const [];
  Timer? _tick;

  Future<void> _restore() async {
    final stored = await kept(_key, (json) => [for (final item in json['items'] as List) _timerOf(item as Json)]);
    // A timer that ran out long ago is of no use to anybody.
    final recent = DateTime.now().subtract(const Duration(hours: 1));
    final alive = [...?stored?.where((timer) => timer.endsAt.isAfter(recent))];
    if (alive.isEmpty) return;
    timers = [...alive, ...timers];
    _show();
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

  Future<void> _plan(KitchenTimer timer) =>
      _alarms.ring((id: timer.ringId, at: timer.endsAt, title: t('recipes.timers.over'), body: timer.label, path: timer.path), untilHeard: true);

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
    await _book.askOnce();
    // The question may have taken a while, and the timer may be gone by now.
    if (timers.contains(timer)) await _plan(timer);
  }

  /// A minute longer: from now when the time is already up, from the planned end otherwise.
  Future<void> addMinute(KitchenTimer timer) async {
    final now = DateTime.now();
    final from = timer.endsAt.isAfter(now) ? timer.endsAt : now;
    final longer = (id: timer.id, label: timer.label, path: timer.path, endsAt: from.add(const Duration(minutes: 1)), ringId: timer.ringId);
    await _set([for (final other in timers) other.id == timer.id ? longer : other]);
    // What rings now stops; the same number is planned again.
    await _alarms.cancel(timer.ringId);
    await _plan(longer);
  }

  Future<void> stop(KitchenTimer timer) async {
    await _set([...timers.where((other) => other.id != timer.id)]);
    await _alarms.cancel(timer.ringId);
  }

  @override
  void dispose() {
    _tick?.cancel();
    // Somebody logged out: what they were cooking is not to ring for whoever comes next.
    for (final timer in timers) {
      unawaited(_alarms.cancel(timer.ringId));
    }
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
