import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../mind/mind_store.dart';
import '../mind/safety_plan_view.dart';
import 'crisis_lines.dart';

/// Where to get help right now. Open to everybody, logged in or not, and without a connection.
/// The person's own plan comes first when they have one.
class HelpContent extends ConsumerStatefulWidget {
  const HelpContent({super.key});

  @override
  ConsumerState<HelpContent> createState() => _HelpContentState();
}

class _HelpContentState extends ConsumerState<HelpContent> {
  @override
  void initState() {
    super.initState();
    if (ref.read(userIdProvider) != null) unawaited(ref.read(mindProvider).loadPlan());
  }

  @override
  Widget build(BuildContext context) {
    final onboarded = ref.watch(sessionProvider).profile != null;
    final mind = onboarded ? ref.watch(mindProvider) : null;
    return Gaps(24, [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(header: true, child: Text(t('help.title'), style: context.title)),
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(t('help.lead'), style: context.body),
          ),
        ],
      ),
      if (mind?.plan case final plan?)
        AppCard(
          child: Gaps(12, [
            Heading(
              t('safetyPlan.yours'),
              trailing: Btn(t('safetyPlan.edit'), look: Look.link, tone: Tone.neutral, small: true, onPressed: () => context.push('/mind/safety-plan')),
            ),
            SafetyPlanView(plan),
          ]),
        ),
      const CrisisLines(),
      if (mind != null && mind.planKnown && mind.plan == null)
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            t('safetyPlan.write'),
            icon: LucideIcons.shield,
            look: Look.outline,
            tone: Tone.neutral,
            onPressed: () => context.push('/mind/safety-plan'),
          ),
        ),
      Text(t('help.note'), style: context.smallMuted),
      Text(t('help.verified', {'date': dayMonthYear(ref.watch(contentProvider).crisis.verifiedOn)}), style: context.smallMuted),
    ]);
  }
}
