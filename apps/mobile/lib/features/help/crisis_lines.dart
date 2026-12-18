import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/links.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

/// The help lines and the emergency number, shown in a conversation with the assistant when
/// somebody writes of suicide or of hurting themselves. Built from data that ships with the app,
/// so it is there without a connection.
class CrisisLines extends ConsumerWidget {
  const CrisisLines({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final crisis = ref.watch(contentProvider).crisis;
    return Gaps(16, [
      for (final line in crisis.lines)
        AppCard(
          child: Gaps(4, [
            Semantics(header: true, child: Text(t('help.lines.${line.key}.name'), style: context.strong)),
            Text('${t('help.lines.${line.key}.description')}${line.alwaysOn ? ' ${t('help.alwaysOn')}.' : ''}', style: context.smallMuted),
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  Btn(t('help.call', {'number': line.phoneLabel}), icon: LucideIcons.phone, onPressed: () => call(line.phone)),
                  Btn(t('help.openSite'), icon: LucideIcons.externalLink, look: Look.outline, tone: Tone.neutral, onPressed: () => openLink(line.url)),
                ],
              ),
            ),
          ]),
        ),
      Notice(
        t('help.emergencyTitle'),
        body: t('help.emergencyBody'),
        icon: LucideIcons.siren,
        tone: Tone.error,
        actions: [
          Btn(t('help.call', {'number': crisis.emergencyNumber}), tone: Tone.error, onPressed: () => call(crisis.emergencyNumber)),
        ],
      ),
    ]);
  }
}
