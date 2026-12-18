import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import 'nights_store.dart';

/// Reading the nights a strap left on this phone. Off until asked for: these are data about health,
/// and they leave the phone for the server of the person.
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

  Future<void> _switch(NightsStore store, {required bool on}) async {
    if (!on) return store.switchOff();
    if (await store.switchOn()) return;
    toast(
      t('health.denied'),
      body: t('health.deniedBody'),
      icon: LucideIcons.lock,
      actionLabel: t('health.settings'),
      onAction: () => unawaited(store.openSettings()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(nightsProvider);
    return AppCard(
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
          if (store.here) ..._found(store),
          if (!store.here || store.found == 0) Text(t('health.howTo'), style: context.smallMuted),
          Text(t('health.privacy'), style: context.smallMuted),
        ],
      ]),
    );
  }

  List<Widget> _found(NightsStore store) {
    if (store.unreadable) return [Unreadable(onRetry: load)];
    return [
      if (store.source case final source? when store.sources.length > 1)
        Field(
          t('health.source'),
          child: Choice<String>(value: source, options: store.sources, enabled: !_busy, onChanged: (app) => _do((store) => store.choose(app))),
        ),
      Text(
        store.found == 0 ? t('health.none', {'n': daysRead}) : t('health.found', {'app': store.sources[store.source], 'days': daysRead}, store.found),
        style: context.small,
      ),
    ];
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
