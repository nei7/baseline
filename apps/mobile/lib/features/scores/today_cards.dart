import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/basics.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../../domain/scores.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/parts_bar.dart';
import '../../widgets/score_ring.dart';
import '../progress/level_card.dart';
import 'score_parts.dart';
import 'scores_store.dart';

/// The scores of today on the first screen: sleep, recovery and the load as three rings, each a way
/// to its page, and the stress of the body as a thin bar of its levels. Every number is the server's.
/// A day without any score has no card, and neither has a server from before there were scores.
class ScoresTodayCard extends ConsumerWidget {
  const ScoresTodayCard(this.date, {super.key});
  final LocalDate date;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final day = ref.watch(scoresProvider).dayOf(date);
    if (day == null) return const SizedBox.shrink();
    final ScoreDay(:sleep, :recovery, :strain, :stress) = day;
    if (sleep == null && recovery == null && strain == null && stress == null) return const SizedBox.shrink();
    final c = context.colors;

    Widget way(String path, String label, ScoreRing ring) => Expanded(
      child: Semantics(
        button: true,
        child: Tooltip(
          message: label,
          child: InkWell(
            borderRadius: BorderRadius.circular(radius),
            onTap: () => context.push(path),
            child: Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: ring),
          ),
        ),
      ),
    );

    return AppCard(
      child: Gaps(12, [
        Heading(t('scores.today.title')),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 8,
          children: [
            way(
              '/mind/sleep',
              t('scores.today.openSleep'),
              ScoreRing(
                name: t('scores.today.sleep'),
                value: sleep?.score,
                most: 100,
                band: sleep == null ? null : levelWord('sleep', sleep.band),
                color: sleep == null ? null : c.level(sleep.band),
                reason: t('scores.today.noSleep'),
              ),
            ),
            way(
              '/mind/recovery',
              t('scores.today.openRecovery'),
              ScoreRing(
                name: t('scores.today.recovery'),
                value: recovery?.score,
                most: 100,
                band: recovery == null ? null : levelWord('recovery', recovery.band),
                color: recovery == null ? null : c.level(recovery.band),
                reason: t('scores.today.noRecovery'),
              ),
            ),
            way(
              '/mind/signals',
              t('scores.today.openStrain'),
              ScoreRing(
                name: t('scores.today.strain'),
                value: strain?.value,
                most: strainMost,
                digits: 1,
                band: strain == null ? null : strainWord(strain.band),
                color: strain == null ? null : c.strain(strain.band),
                reason: t('scores.today.noStrain'),
              ),
            ),
          ],
        ),
        if (stress != null) _StressLine(stress),
        // Today is not over, so these two can still change.
        if (strain != null || stress != null) Text(t('scores.today.soFar'), style: context.tiny),
      ]),
    );
  }
}

/// The stress of the body through the day in one line: its mean level, the word for it, and how the
/// measured time divides between the levels.
class _StressLine extends StatelessWidget {
  const _StressLine(this.stress);
  final StressDay stress;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final name = t('scores.today.stress');
    final said = '${t('scores.today.stressValue', {'level': levelText(stress.average)})}, ${levelWord('stress', stress.band)}';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 6,
      children: [
        ExcludeSemantics(
          child: Row(
            spacing: 8,
            children: [
              Expanded(
                child: Text(
                  name,
                  style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                ),
              ),
              Flexible(
                child: Text(
                  said,
                  style: context.small.copyWith(fontFeatures: tabular),
                  textAlign: TextAlign.end,
                ),
              ),
            ],
          ),
        ),
        PartsBar(
          [
            for (final (:band, :minutes, share: _) in stressParts(lowMin: stress.lowMin, midMin: stress.midMin, highMin: stress.highMin))
              (color: c.level(band), amount: minutes.toDouble()),
          ],
          label: '$name: $said',
          height: 8,
        ),
      ],
    );
  }
}

/// A number of hours as it is said: "7 h 30 min".
String hoursText(double hours) => formatMinutes(jsRound(hours * 60).toInt());

/// The number of an aim as the form and the first screen write it: hours, an hour of the day, or a count.
String aimAmountText(AimKind kind, double amount) => switch (kind) {
  AimKind.sleepHours => hoursText(amount),
  AimKind.bedtime => dayClockText(amount),
  _ => formatDecimal(amount, 0),
};

/// How far an aim is today, or in this week, in words. Where nothing is recorded yet it says only
/// what the aim is, and for the two that go by the food diary, that the diary has no target.
String aimProgressText(Aim aim) {
  final Aim(:kind, :value, :target, :amount) = aim;
  String count(double number) => formatDecimal(number, 0);
  switch (kind) {
    case AimKind.bedtime:
      // The night is counted from noon, and the aim keeps its hour since midnight.
      final by = amount == null ? '' : dayClockText(amount);
      return value == null ? t('aims.amount.targetBedtime', {'target': by}) : t('aims.amount.bedtime', {'value': clockText(value), 'target': by});
    case AimKind.protein || AimKind.energy:
      if (target == null) return t('aims.amount.noTarget');
      final unit = kind == AimKind.protein ? 'g' : 'kcal';
      if (value == null) return t('aims.amount.target', {'target': '${count(target)} $unit'});
      return t(kind == AimKind.protein ? 'aims.amount.grams' : 'aims.amount.kcal', {'value': count(value), 'target': count(target)});
    case AimKind.sleepHours || AimKind.steps || AimKind.workouts || AimKind.foodDays:
      if (target == null) return '';
      if (value == null) return t('aims.amount.target', {'target': aimAmountText(kind, target)});
      return t(aim.period == SummaryKind.week ? 'aims.amount.week' : 'aims.amount.plain', {
        'value': aimAmountText(kind, value),
        'target': aimAmountText(kind, target),
      });
  }
}

/// The aims a person set for themselves, on the first screen: how far each is, and the points of
/// those that are met. An aim that is not met says nothing of it. Without an aim there is no card.
class AimsTodayCard extends ConsumerWidget {
  const AimsTodayCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final aims = activeAims(ref.watch(scoresProvider).aims ?? const []);
    if (aims.isEmpty) return const SizedBox.shrink();
    return AppCard(
      child: Gaps(14, [
        Heading(
          t('aims.today.title'),
          trailing: Btn(t('aims.today.edit'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => context.push('/progress')),
        ),
        for (final aim in aims) _AimRow(aim),
      ]),
    );
  }
}

class _AimRow extends StatelessWidget {
  const _AimRow(this.aim);
  final Aim aim;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final name = t('aims.kinds.${aim.kind.wire}');
    final progress = aimProgressText(aim);
    final share = aimShare(kind: aim.kind, value: aim.value, target: aim.target);
    final points = t('aims.today.xp', {'xp': aim.xp});
    // Energy is judged when the day is over: until then it can only be on its way.
    final later = aim.kind == AimKind.energy && aim.target != null && !aim.met;
    return Semantics(
      container: true,
      label: name,
      value: [
        progress,
        if (aim.met) ...[t('aims.today.met'), points],
        if (later) t('aims.today.energyLater'),
      ].join(', '),
      child: ExcludeSemantics(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 4,
          children: [
            Row(
              spacing: 6,
              children: [
                Expanded(
                  child: Text(
                    name,
                    style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                  ),
                ),
                if (aim.met) ...[
                  Icon(LucideIcons.check, size: 16, color: c.primary),
                  Text(t('aims.today.met'), style: context.small),
                  Text(points, style: context.smallMuted.copyWith(fontFeatures: tabular)),
                ],
              ],
            ),
            Text(progress, style: context.smallMuted.copyWith(fontFeatures: tabular)),
            if (share != null) Meter(share, color: c.area(aim.area), label: name, valueLabel: progress),
            if (later) Text(t('aims.today.energyLater'), style: context.tiny),
          ],
        ),
      ),
    );
  }
}
