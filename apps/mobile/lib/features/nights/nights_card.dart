import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/health.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/nights.dart';
import '../../domain/signals.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import '../screen/screen_store.dart';
import 'night_sync.dart';
import 'nights_store.dart';
import 'signals_store.dart';

/// The nights other apps left on this phone, and all that measures the nights of the person, wherever
/// it is. Reading them here is off until asked for: these are data about health, and they leave the
/// phone for the server of the person. So is reading how the phone itself was used, which is not in
/// Health Connect. The strap the phone reads itself has its own card (StrapCard).
class NightsCard extends ConsumerStatefulWidget {
  const NightsCard({super.key});

  @override
  ConsumerState<NightsCard> createState() => _NightsCardState();
}

class _NightsCardState extends ConsumerState<NightsCard> with Reloading {
  bool _busy = false;

  /// Also when the person comes back from the settings of Android, where the answer may have changed.
  @override
  Future<void> load() => (ref.read(nightsProvider).load(), ref.read(signalsProvider).load(), ref.read(screenProvider).load()).wait;

  Future<void> _do(Future<void> Function(NightsStore store) what) async {
    setState(() => _busy = true);
    try {
      await what(ref.read(nightsProvider));
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _denied(NightsStore store, String title) =>
      toast(title, body: t('health.deniedBody'), icon: LucideIcons.lock, actionLabel: t('health.settings'), onAction: () => unawaited(store.openSettings()));

  Future<void> _switch(NightsStore store, {required bool on}) async {
    if (!on) return store.switchOff();
    if (!await store.switchOn()) _denied(store, t('health.denied'));
  }

  Future<void> _switchSignal(NightsStore store, HealthKind kind, {required bool on}) async {
    final signals = ref.read(signalsProvider);
    if (!on) return signals.switchOff(kind);
    if (!await signals.switchOn(kind)) _denied(store, t('signals.denied.${kind.name}'));
  }

  /// Android has no question to ask about how the phone was used: the person allows it on a page of
  /// the settings of the system. What is read and where it goes is said before they are sent there.
  Future<void> _switchScreen({required bool on}) async {
    final screen = ref.read(screenProvider);
    if (!on) return screen.switchOff();
    if (!screen.allowed) {
      final meant = await confirm(context, title: t('screen.ask.title'), body: t('screen.ask.body'), yes: t('screen.settings'), tone: Tone.primary);
      if (!meant) return;
    }
    if (!await screen.switchOn()) _noPage();
  }

  Future<void> _openAccess() async {
    if (!await ref.read(screenProvider).openAccess()) _noPage();
  }

  void _noPage() => toast(t('screen.noPage'), body: t('screen.noPageBody'), icon: LucideIcons.lock);

  Future<void> _remove(Tracker tracker) async {
    final store = ref.read(nightsProvider);
    final meant = await confirm(
      context,
      title: t('trackers.remove.title', {'name': tracker.name}),
      body: t(
        tracker.hasKey
            ? 'trackers.remove.lead'
            : store.isOfStrap(tracker)
            ? 'strap.removeHere'
            : store.isOfApp(tracker)
            ? 'health.removeHere'
            : tracker.id == whoopExport
            ? 'trackers.remove.leadFile'
            : store.isThisPhone(tracker)
            ? 'screen.removeHere'
            : 'trackers.remove.leadPhone',
      ),
      yes: t('trackers.remove.submit'),
    );
    if (!meant || !mounted) return;
    await _do((store) async {
      await store.remove(tracker);
      toast(t('trackers.remove.done'), icon: LucideIcons.check);
    });
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(nightsProvider);
    final unsent = store.unsentKey ?? ref.watch(screenProvider).unsentKey;
    return Gaps(16, [_apps(store), if (store.trackers.isNotEmpty || unsent != null) _trackers(store)]);
  }

  Widget _apps(NightsStore store) {
    final signals = ref.watch(signalsProvider);
    final screen = ref.watch(screenProvider);
    final (:steps, :heart) = signals.here;
    final waits = _busy || store.available == null;
    return AppCard(
      child: Gaps(12, [
        Heading(t('health.card'), hint: t('health.lead')),
        if (store.available == false) ...[
          Text(t('health.unavailable'), style: context.smallMuted),
          ..._screen(screen),
          if (screen.unreadable) Unreadable(onRetry: load),
        ] else ...[
          SwitchRow(
            t('health.here'),
            value: store.here,
            onChanged: waits ? null : (on) => _do((store) => _switch(store, on: on)),
          ),
          SwitchRow(
            t('signals.readSteps'),
            value: steps,
            onChanged: waits ? null : (on) => _do((store) => _switchSignal(store, HealthKind.steps, on: on)),
          ),
          SwitchRow(
            t('signals.readHeart'),
            value: heart,
            onChanged: waits ? null : (on) => _do((store) => _switchSignal(store, HealthKind.heart, on: on)),
          ),
          ..._screen(screen),
          if (store.unreadable || signals.unreadable || screen.unreadable)
            Unreadable(onRetry: load)
          else if (store.here && store.ofApps.isEmpty)
            Text(t('health.none', {'n': daysRead}), style: context.small),
          if (store.here || steps || heart) _whileClosed(store),
          if (store.ofApps.isEmpty && !store.unreadable) Text(t('health.howTo'), style: context.smallMuted),
          Text(t('health.privacy'), style: context.smallMuted),
        ],
      ]),
    );
  }

  /// How the phone itself was used, on a phone that can tell. Android may stop letting the app see it
  /// at any time: then nothing is read, and the person is told.
  List<Widget> _screen(ScreenStore screen) => [
    if (screen.available ?? false) ...[
      SwitchRow(
        t('screen.read'),
        description: t('screen.what'),
        value: screen.here,
        onChanged: _busy ? null : (on) => _do((_) => _switchScreen(on: on)),
      ),
      if (screen.waits)
        Notice(
          t('screen.waits'),
          body: t('screen.waitsBody'),
          icon: LucideIcons.lock,
          actions: [
            Btn(t('screen.settings'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: _busy ? null : () => _do((_) => _openAccess())),
            Btn(t('common.cancel'), look: Look.ghost, tone: Tone.neutral, small: true, onPressed: _busy ? null : () => _do((_) => screen.switchOff())),
          ],
        ),
      if (screen.refused)
        Notice(
          t('screen.refused'),
          body: t('screen.refusedBody'),
          icon: LucideIcons.lock,
          actions: [
            Btn(t('screen.settings'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: _busy ? null : () => _do((_) => _openAccess())),
            Btn(t('screen.off'), look: Look.ghost, tone: Tone.neutral, small: true, onPressed: _busy ? null : () => _do((_) => screen.switchOff())),
          ],
        ),
    ],
  ];

  Widget _trackers(NightsStore store) => AppCard(
    child: Gaps(12, [
      Heading(t('trackers.title'), hint: t('trackers.lead')),
      for (final tracker in store.trackers) _tracker(store, tracker),
      if (store.trackers.length > 1) Text(t('trackers.joinNote'), style: context.smallMuted),
      ..._choices(store),
      if (store.unsentKey ?? ref.watch(signalsProvider).unsentKey ?? ref.watch(screenProvider).unsentKey case final why?)
        Notice(
          t('trackers.unsent'),
          body: t(why),
          icon: LucideIcons.cloudOff,
          tone: Tone.warning,
          actions: [Btn(t('common.retry'), onPressed: load, look: Look.outline, tone: Tone.neutral, small: true)],
        ),
    ]),
  );

  Widget _whileClosed(NightsStore store) => switch (store.whileClosed) {
    true => Text(t('health.closed.on'), style: context.smallMuted),
    null => Text(t('health.closed.never'), style: context.smallMuted),
    false => Notice(
      t('health.closed.off'),
      icon: LucideIcons.moon,
      actions: [
        Btn(
          t('health.closed.allow'),
          look: Look.outline,
          tone: Tone.neutral,
          small: true,
          onPressed: _busy
              ? null
              : () => _do((store) async {
                  if (!await store.alsoWhileClosed()) _denied(store, t('health.closed.denied'));
                }),
        ),
      ],
    ),
  };

  /// Its nights are counted; of steps and the pulse it is only said that they are there. So is the
  /// time this phone was in use, which the server does not count among what a tracker measures.
  String _measured(NightsStore store, Tracker tracker) {
    final screen = store.isThisPhone(tracker);
    return [
      if (tracker.nights > 0 || (tracker.measures.isEmpty && !screen)) t('trackers.nights', const {}, tracker.nights),
      for (final signal in tracker.measures)
        if (signal != Signal.sleep) t('trackers.measures.${signal.name}'),
      if (screen) t('screen.measured'),
    ].join(' · ');
  }

  /// Where several trackers measure the same, the person says which of them counts.
  List<Widget> _choices(NightsStore store) {
    final choices = [
      for (final signal in Signal.values)
        if (choicesFor(store.trackers, signal) case final trackers when trackers.length > 1) (signal: signal, trackers: trackers),
    ];
    return [
      if (choices.isNotEmpty) ...[
        const Divider(),
        Heading(t('trackers.main'), hint: t('trackers.several')),
        for (final (:signal, :trackers) in choices)
          Field(
            t('trackers.signals.${signal.name}'),
            child: Choice<String>(
              label: t('trackers.signals.${signal.name}'),
              value: (trackers.where((tracker) => tracker.mainFor.contains(signal)).firstOrNull ?? trackers.first).id,
              options: {for (final tracker in trackers) tracker.id: tracker.name},
              enabled: !_busy,
              onChanged: (id) => unawaited(
                _do((store) async {
                  await store.choose(trackers.firstWhere((tracker) => tracker.id == id), signal);
                  await ref.read(signalsProvider).loadAnew();
                }),
              ),
            ),
          ),
      ],
    ];
  }

  Widget _tracker(NightsStore store, Tracker tracker) {
    final heard = switch (tracker.syncedAt) {
      null => t('trackers.never'),
      final at => t('trackers.synced', {'when': momentText(at, ref.watch(sessionProvider).timeZone)}),
    };
    final main = store.trackers.first;
    Widget button(String label, String spoken, Future<void> Function(NightsStore store) what) =>
        Btn(label, semanticLabel: spoken, look: Look.outline, tone: Tone.neutral, small: true, onPressed: _busy ? null : () => _do(what));
    final row = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 2,
                children: [
                  Text(tracker.name, style: context.small),
                  Text('${_measured(store, tracker)} · $heard', style: context.smallMuted),
                ],
              ),
            ),
            IconBtn(LucideIcons.trash2, label: t('trackers.remove.open', {'name': tracker.name}), onPressed: _busy ? null : () => _remove(tracker)),
          ],
        ),
        if (tracker.joinedTo != null)
          button(t('trackers.part'), t('trackers.partLabel', {'name': tracker.name}), (store) async {
            await store.join(tracker, null);
            toast(t('trackers.parted'), icon: LucideIcons.check);
          })
        // A phone counts steps in a pocket and a strap on a wrist: one is not the other anew.
        else if (!tracker.main && !countedByPhone(tracker.id))
          button(t('trackers.join', {'name': main.name}), t('trackers.joinLabel', {'name': tracker.name, 'to': main.name}), (store) async {
            await store.join(tracker, main);
            toast(t('trackers.joined'), icon: LucideIcons.check);
          }),
      ],
    );
    if (tracker.joinedTo == null) return row;
    // Under the one it is joined to, which comes right before it.
    return Container(
      margin: const EdgeInsets.only(left: 4),
      padding: const EdgeInsets.only(left: 12),
      decoration: BoxDecoration(
        border: Border(left: BorderSide(color: context.colors.border, width: 2)),
      ),
      child: row,
    );
  }
}

/// Android failed to hand over the nights it has.
class Unreadable extends StatelessWidget {
  const Unreadable({super.key, required this.onRetry});
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Notice(
    t('health.unreadable'),
    icon: LucideIcons.circleAlert,
    tone: Tone.warning,
    actions: [Btn(t('common.retry'), onPressed: onRetry, look: Look.outline, tone: Tone.neutral, small: true)],
  );
}
