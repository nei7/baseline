import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/nights.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import 'night_sync.dart';
import 'nights_store.dart';

/// The nights other apps left on this phone, and all that measures the nights of the person, wherever
/// it is. Reading them here is off until asked for: these are data about health, and they leave the
/// phone for the server of the person. The strap the phone reads itself has its own card (StrapCard).
class NightsCard extends ConsumerStatefulWidget {
  const NightsCard({super.key});

  @override
  ConsumerState<NightsCard> createState() => _NightsCardState();
}

class _NightsCardState extends ConsumerState<NightsCard> with Reloading {
  bool _busy = false;

  /// Also when the person comes back from the settings of Android, where the answer may have changed.
  @override
  Future<void> load() => ref.read(nightsProvider).load();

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
    return Gaps(16, [_apps(store), if (store.trackers.isNotEmpty || store.unsentKey != null) _trackers(store)]);
  }

  Widget _apps(NightsStore store) => AppCard(
    child: Gaps(12, [
      Heading(t('health.card'), hint: t('health.lead')),
      if (store.available == false)
        Text(t('health.unavailable'), style: context.smallMuted)
      else ...[
        SwitchRow(
          t('health.here'),
          value: store.here,
          onChanged: _busy || store.available == null ? null : (on) => _do((store) => _switch(store, on: on)),
        ),
        if (store.here) ..._reading(store),
        if (store.ofApps.isEmpty && !store.unreadable) Text(t('health.howTo'), style: context.smallMuted),
        Text(t('health.privacy'), style: context.smallMuted),
      ],
    ]),
  );

  Widget _trackers(NightsStore store) => AppCard(
    child: Gaps(12, [
      Heading(t('trackers.title'), hint: t('trackers.lead')),
      for (final tracker in store.trackers) _tracker(store, tracker),
      if (store.trackers.length > 1) Text('${t('trackers.several')} ${t('trackers.joinNote')}', style: context.smallMuted),
      if (store.unsentKey case final why?)
        Notice(
          t('trackers.unsent'),
          body: t(why),
          icon: LucideIcons.cloudOff,
          tone: Tone.warning,
          actions: [Btn(t('common.retry'), onPressed: load, look: Look.outline, tone: Tone.neutral, small: true)],
        ),
    ]),
  );

  List<Widget> _reading(NightsStore store) => [
    if (store.unreadable) Unreadable(onRetry: load) else if (store.ofApps.isEmpty) Text(t('health.none', {'n': daysRead}), style: context.small),
    switch (store.whileClosed) {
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
    },
  ];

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
                  Wrap(
                    spacing: 8,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(tracker.name, style: context.small),
                      if (tracker.main && store.trackers.length > 1) Pill(t('trackers.main'), tone: Tone.primary),
                    ],
                  ),
                  Text('${t('trackers.nights', const {}, tracker.nights)} · $heard', style: context.smallMuted),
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
        else if (!tracker.main)
          Wrap(
            spacing: 8,
            children: [
              button(t('trackers.join', {'name': main.name}), t('trackers.joinLabel', {'name': tracker.name, 'to': main.name}), (store) async {
                await store.join(tracker, main);
                toast(t('trackers.joined'), icon: LucideIcons.check);
              }),
              button(t('trackers.choose'), t('trackers.chooseLabel', {'name': tracker.name}), (store) => store.choose(tracker, Signal.sleep)),
            ],
          ),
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
