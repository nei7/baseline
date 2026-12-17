import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/providers.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

/// What still waits for a connection, and what the server did not take.
class SyncNotice extends ConsumerWidget {
  const SyncNotice({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final outbox = ref.watch(outboxProvider);
    if (outbox.pending == 0 && outbox.dead == 0) return const SizedBox.shrink();
    return Gaps(8, [
      if (outbox.pending > 0) Notice(t('sync.pending', {}, outbox.pending), body: t('sync.pendingBody'), icon: LucideIcons.cloudUpload),
      if (outbox.dead > 0)
        Notice(
          t('sync.rejected', {}, outbox.dead),
          body: t('sync.rejectedBody'),
          icon: LucideIcons.triangleAlert,
          tone: Tone.warning,
          actions: [Btn(t('common.close'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: outbox.discardDead)],
        ),
    ]);
  }
}
