import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import 'strap_card.dart';
import 'strap_store.dart';

/// Pairing a strap with this phone. What the person gives up by it is said before, and not after.
class StrapPage extends ConsumerStatefulWidget {
  const StrapPage({super.key});

  @override
  ConsumerState<StrapPage> createState() => _StrapPageState();
}

class _StrapPageState extends ConsumerState<StrapPage> with Reloading {
  late final StrapStore _store = ref.read(strapProvider);

  @override
  Future<void> load() => _store.load();

  @override
  void dispose() {
    // Looking takes a lot of the battery. Not at once: the other screens may not change while this one goes.
    if (_store.looking) unawaited(Future(_store.stopLooking));
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(strapProvider);
    return PageBody(
      title: t('strap.card'),
      children: [
        if (store.available == false)
          Empty(t('strap.unavailable'), icon: LucideIcons.bluetoothOff)
        else if (store.strap != null && store.pairing == null)
          const AppCard(child: StrapAtHand())
        else ...[
          AppCard(
            child: Gaps(14, [
              Heading(t('strap.before')),
              for (final (index, step) in ['free', 'blue', 'near'].indexed) _Step(index + 1, t('strap.steps.$step')),
            ]),
          ),
          Notice(t('strap.once'), body: t('strap.onceBody'), icon: LucideIcons.info),
          ..._looking(store),
          Text(t('strap.firmware'), style: context.smallMuted),
        ],
      ],
    );
  }

  List<Widget> _looking(StrapStore store) => [
    if (store.trouble != null) StrapNews(onRetry: store.look),
    if (store.pairing != null)
      AppCard(child: Gaps(8, [Busy(t('strap.connecting')), Text(t('strap.mayAsk'), style: context.smallMuted)]))
    else if (store.looking || store.found.isNotEmpty)
      AppCard(
        child: Gaps(12, [
          if (store.looking) Busy(t('strap.looking')),
          for (final strap in store.found)
            Row(
              spacing: 12,
              children: [
                Expanded(child: Text(strap.name.isEmpty ? strap.address : strap.name, style: context.strong)),
                Btn(t('strap.choose'), semanticLabel: t('strap.chooseLabel', {'name': strap.name}), small: true, onPressed: () => unawaited(store.pair(strap))),
              ],
            ),
        ]),
      )
    else if (store.trouble == null)
      Btn(t('strap.look'), icon: LucideIcons.bluetoothSearching, block: true, onPressed: store.available == null ? null : () => unawaited(store.look())),
  ];
}

class _Step extends StatelessWidget {
  const _Step(this.number, this.text);
  final int number;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SizedBox(width: 24, child: Text('$number.', style: context.strong)),
      Expanded(child: Text(text, style: context.small)),
    ],
  );
}
