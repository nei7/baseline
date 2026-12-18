import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import 'reminder_keeper.dart';

/// The notification that says what is on now. Unlike the reminders it names what is in the app,
/// so it is off until asked for, and says so. [RemindersCard] below it loads what both show.
class NowCard extends ConsumerStatefulWidget {
  const NowCard({super.key});

  @override
  ConsumerState<NowCard> createState() => _NowCardState();
}

class _NowCardState extends ConsumerState<NowCard> {
  bool _busy = false;

  Future<void> _switch({required bool on}) async {
    final keeper = ref.read(reminderKeeperProvider);
    setState(() => _busy = true);
    try {
      if (!on) {
        await keeper.switchNowOff();
      } else if (!await keeper.switchNowOn()) {
        toast(t('reminders.denied'), body: t('reminders.deniedBody'), icon: LucideIcons.bellOff);
      }
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AppCard(
    child: Gaps(12, [
      Heading(t('now.card'), hint: t('now.lead')),
      SwitchRow(
        t('now.here'),
        value: ref.watch(reminderKeeperProvider).nowHere,
        onChanged: _busy ? null : (on) => _switch(on: on),
      ),
      Text(t('now.names'), style: context.smallMuted),
      Text(t('now.onPhone'), style: context.smallMuted),
    ]),
  );
}
