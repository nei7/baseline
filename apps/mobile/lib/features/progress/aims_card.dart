import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/aims.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../scores/scores_store.dart';
import '../scores/today_cards.dart';

/// The aims of a person, next to their goals: every kind with a switch, and a number for those that
/// have one of their own. A change is shown and sent at once, and counts from today. Whether an aim
/// is met, and what it earns, says only the server. One that is not met costs nothing, and nothing
/// here says so. Without an answer about the aims, or with a server from before there were any,
/// there is no card.
class AimsCard extends ConsumerStatefulWidget {
  const AimsCard({super.key, required this.onChanged});

  /// The server has taken a change: an aim that is met already may have earned its points.
  final VoidCallback onChanged;

  @override
  ConsumerState<AimsCard> createState() => _AimsCardState();
}

class _AimsCardState extends ConsumerState<AimsCard> {
  /// The sending this card already waits for. Taps that come meanwhile go out with it.
  Future<void>? _waiting;

  Future<void> _set(Aim aim, {required bool active, double? amount}) async {
    final rule = aimRules[aim.kind]!.amount;
    // An aim switched off keeps its number, so that switching it on again brings the same one back.
    final sending = ref.read(scoresProvider).setAim(aim.kind, active: active, amount: rule == null ? null : amount ?? aim.amount ?? rule.start);
    if (identical(sending, _waiting)) return;
    _waiting = sending;
    await sending;
    if (identical(sending, _waiting)) _waiting = null;
    if (mounted) widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final aims = ref.watch(scoresProvider).aims;
    if (aims == null || aims.isEmpty) return const SizedBox.shrink();
    int? pointsOf(SummaryKind period) => aims.where((aim) => aim.period == period).firstOrNull?.xp;
    return AppCard(
      child: Gaps(16, [
        Heading(t('aims.title'), hint: t('aims.lead', {'day': pointsOf(SummaryKind.day), 'week': pointsOf(SummaryKind.week)})),
        for (final aim in aims) _AimForm(aim, onSet: _set),
        Gaps(4, [Text(t('aims.form.fromToday'), style: context.tiny), Text(t('aims.form.notScores'), style: context.tiny)]),
      ]),
    );
  }
}

class _AimForm extends StatelessWidget {
  const _AimForm(this.aim, {required this.onSet});
  final Aim aim;
  final Future<void> Function(Aim aim, {required bool active, double? amount}) onSet;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final Aim(:kind, :active) = aim;
    final name = t('aims.kinds.${kind.wire}');
    final about = t('aims.about.${kind.wire}');
    final rule = aimRules[kind]!.amount;
    final amount = aim.amount ?? rule?.start;
    void toggle() => onSet(aim, active: !active);
    return Gaps(8, [
      Semantics(
        container: true,
        label: t('aims.form.switch', {'name': name}),
        value: about,
        toggled: active,
        onTap: toggle,
        excludeSemantics: true,
        child: InkWell(
          onTap: toggle,
          child: Row(
            spacing: 12,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      spacing: 8,
                      children: [
                        Dot(c.area(aim.area), size: 8),
                        Flexible(
                          child: Text(
                            name,
                            style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                          ),
                        ),
                      ],
                    ),
                    Text(about, style: context.smallMuted),
                    Text(t(aim.period == SummaryKind.week ? 'aims.form.xpWeek' : 'aims.form.xpDay', {'xp': aim.xp}), style: context.tiny),
                  ],
                ),
              ),
              Switch(value: active, onChanged: (_) => toggle()),
            ],
          ),
        ),
      ),
      if (active && rule != null && amount != null) _Stepper(kind, amount, onChanged: (next) => onSet(aim, active: true, amount: next)),
      if (active && rule == null) ...[
        Text(t('aims.form.byTargets'), style: context.small),
        // Without a target in the food diary the aim has nothing to go by.
        if (aim.target == null)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(t('aims.form.setTargets'), look: Look.link, tone: Tone.neutral, small: true, onPressed: () => context.push('/nutrition/targets')),
          ),
      ],
    ]);
  }
}

/// The number of an aim between two buttons: a step down and a step up, as far as the aim goes.
class _Stepper extends StatelessWidget {
  const _Stepper(this.kind, this.amount, {required this.onChanged});
  final AimKind kind;
  final double amount;
  final ValueChanged<double> onChanged;

  @override
  Widget build(BuildContext context) {
    final label = t('aims.form.number.${kind.wire}');
    final written = aimAmountText(kind, amount);
    final (less, more) = (steppedAim(kind, amount, -1), steppedAim(kind, amount, 1));
    return Row(
      spacing: 4,
      children: [
        Expanded(
          child: ExcludeSemantics(child: Text(label, style: context.small)),
        ),
        IconBtn(
          LucideIcons.minus,
          label: '$label: ${t('aims.form.less')}',
          outlined: true,
          size: 18,
          onPressed: less == null || less == amount ? null : () => onChanged(less),
        ),
        Semantics(
          container: true,
          label: label,
          value: written,
          liveRegion: true,
          child: ExcludeSemantics(
            child: SizedBox(
              width: 92,
              child: Text(
                written,
                textAlign: TextAlign.center,
                style: context.strong.copyWith(fontFeatures: tabular),
              ),
            ),
          ),
        ),
        IconBtn(
          LucideIcons.plus,
          label: '$label: ${t('aims.form.more')}',
          outlined: true,
          size: 18,
          onPressed: more == null || more == amount ? null : () => onChanged(more),
        ),
      ],
    );
  }
}
