import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/strap.dart';
import '../../app/theme.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/overlays.dart';
import 'nights_store.dart';
import 'strap_store.dart';

/// The strap this phone reads itself, in the settings. Pairing one has a screen of its own (StrapPage).
class StrapCard extends ConsumerStatefulWidget {
  const StrapCard({super.key});

  @override
  ConsumerState<StrapCard> createState() => _StrapCardState();
}

class _StrapCardState extends ConsumerState<StrapCard> with Reloading {
  @override
  Future<void> load() => ref.read(strapProvider).load();

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(strapProvider);
    return AppCard(
      child: Gaps(12, [
        Heading(t('strap.card'), hint: t('strap.lead')),
        if (store.available == false)
          Text(t('strap.unavailable'), style: context.smallMuted)
        else if (store.strap == null)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(t('strap.connect'), icon: LucideIcons.bluetooth, onPressed: store.available == null ? null : () => context.push('/settings/strap')),
          )
        else
          const StrapAtHand(),
      ]),
    );
  }
}

/// The paired strap: how it is, what is being done with it, and letting it go.
class StrapAtHand extends ConsumerWidget {
  const StrapAtHand({super.key});

  Future<void> _leave(BuildContext context, StrapStore store) async {
    if (!await confirm(context, title: t('strap.leave.title'), body: t('strap.leave.body'), yes: t('strap.leave.submit'))) return;
    try {
      await store.leave();
      toast(t('strap.leave.done'), icon: LucideIcons.check);
    } on Object catch (error) {
      toastProblem(error);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.watch(strapProvider);
    final strap = store.strap;
    if (strap == null) return const SizedBox.shrink();
    final visited = switch (strap.visitedAt) {
      null => t('strap.never'),
      final at => t('strap.visited', {'when': momentText(at.toIso8601String(), ref.watch(sessionProvider).timeZone)}),
    };
    final nights = ref.watch(nightsProvider.select((store) => store.ofStrap?.nights.length ?? 0));
    return Gaps(12, [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 2,
        children: [
          Text(strap.name, style: context.strong),
          Text(
            [
              if (strap.battery case final battery?) t('strap.battery', {'n': battery}),
              visited,
            ].join(' · '),
            style: context.smallMuted,
          ),
          if (store.reaches case final last? when !store.visiting)
            Text(t('strap.reaches', {'when': momentText(last.toIso8601String(), ref.watch(sessionProvider).timeZone)}), style: context.smallMuted),
        ],
      ),
      if (store.hasNews) const StrapNews() else if (!strap.emptied) Text(t('strap.more'), style: context.smallMuted),
      if (nights == 0) Text(t('strap.first'), style: context.smallMuted),
      Text(t('strap.byItself'), style: context.smallMuted),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          // After a trouble there is a button right by it.
          if (store.trouble == null)
            Btn(
              t('strap.now'),
              look: Look.outline,
              tone: Tone.neutral,
              small: true,
              onPressed: store.visiting ? null : () => unawaited(store.visit(asked: true)),
            ),
          Btn(t('strap.leave.open'), look: Look.ghost, tone: Tone.neutral, small: true, onPressed: () => unawaited(_leave(context, store))),
        ],
      ),
    ]);
  }
}

/// What is being done with the strap right now, or why it did not work out. Shown when there is something to say.
class StrapNews extends ConsumerWidget {
  const StrapNews({super.key, this.onRetry});

  /// When not another visit.
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.watch(strapProvider);
    if (store.visiting) {
      return Busy(switch (store.upTo) {
        null => t('strap.connecting'),
        final upTo => t('strap.fetching', {'when': momentText(upTo.toIso8601String(), ref.watch(sessionProvider).timeZone)}),
      });
    }
    final trouble = store.trouble;
    if (trouble == null) return const SizedBox.shrink();
    return Notice(
      t('strap.troubles.${trouble.name}.title'),
      body: t('strap.troubles.${trouble.name}.body', {'firmware': store.strap?.firmware}),
      icon: LucideIcons.bluetoothOff,
      // Out of reach is nothing unusual, and what does not depend on the person is no alarm.
      tone: trouble == StrapTrouble.denied || trouble == StrapTrouble.refused ? Tone.warning : Tone.neutral,
      actions: [
        Btn(t('common.retry'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: onRetry ?? () => unawaited(store.visit(asked: true))),
        if (trouble == StrapTrouble.denied)
          Btn(t('strap.settings.app'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => unawaited(store.openSettings())),
        if (trouble == StrapTrouble.refused)
          Btn(t('strap.settings.bluetooth'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => unawaited(store.openPairings())),
      ],
    );
  }
}

/// Something that takes a while, and what it is.
class Busy extends StatelessWidget {
  const Busy(this.what, {super.key});
  final String what;

  @override
  Widget build(BuildContext context) => Row(
    spacing: 10,
    children: [
      const SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2)),
      Expanded(child: Text(what, style: context.small)),
    ],
  );
}
