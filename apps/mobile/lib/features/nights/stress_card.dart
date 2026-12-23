import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/chart.dart' as chart;
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../../domain/scores.dart';
import '../../domain/signals.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/day_chart.dart';
import '../../widgets/parts_bar.dart';
import '../scores/score_parts.dart';
import '../scores/scores_store.dart';

/// The stress of the body through one day, as the server reads it from the pulse and its variability
/// while the body was still: a level from 0 to 3 for each five minutes, the mean of the day with the
/// word for it, how the measured time divides between the levels, and the days before. Where there is
/// no level the chart has a gap, never a zero. What the person said of their own stress in the
/// check-in stands next to it: neither corrects the other.
class StressCard extends ConsumerWidget {
  const StressCard({super.key, required this.date, required this.heart, required this.said});
  final LocalDate date;

  /// The pulse of the day, with the levels the server worked out from it.
  final HeartDay heart;

  /// The stress the person gave the day themselves, from 1 to 5.
  final int? said;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final title = t('signals.arousal.title');
    final HeartDay(:levels, :stress, :usual) = heart;
    final scores = ref.watch(scoresProvider);
    final days = scores.daysTo(date);
    // Only the strap the phone reads says when the body was still.
    final tellsStill = heart.usualDays > 0 || heart.trackers.nonNulls.any(countedHere);
    final strong = context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted);
    final parts = stress == null ? const <StressPart>[] : stressParts(lowMin: stress.lowMin, midMin: stress.midMin, highMin: stress.highMin);

    return AppCard(
      child: Gaps(12, [
        Heading(title, hint: t('signals.arousal.what')),
        if (stress == null)
          Text(
            usual != null
                ? t('signals.arousal.none')
                : tellsStill
                ? t('signals.arousal.later', {'n': usualMinNights})
                : t('signals.arousal.cannot'),
            style: context.smallMuted,
          )
        else
          MergeSemantics(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t('signals.arousal.average', {'level': levelText(stress.average)}), style: context.title.copyWith(fontFeatures: tabular)),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 6,
                  children: [
                    Dot(c.level(stress.band), size: 8),
                    Text(levelWord('stress', stress.band), style: context.small),
                  ],
                ),
              ],
            ),
          ),
        if (levelBars(levels).isNotEmpty) ...[
          DayChart(
            levels,
            every: pieceMin.toDouble(),
            mark: DayMark.bars,
            color: c.mind,
            label: '${t('signals.arousal.chart')}, ${dayMonthYear(date)}',
            unit: title,
            digits: 1,
            tableEvery: 60 ~/ pieceMin,
            tickEvery: 360,
            timeText: minuteText,
            scale: chart.Axis(0, stressMost.toDouble(), [for (var level = 0; level <= stressMost; level++) level.toDouble()]),
            colorOf: (level) => c.level(stressBand(level)),
            valueText: (level) => t('scores.outOf', {'value': levelText(level), 'most': stressMost}),
            // A level of nothing is a calm piece of the day, and still a piece with a level.
            least: 2,
          ),
          Text(t('signals.arousal.gap'), style: context.tiny),
        ],
        if (stress != null) ...[
          PartsBar([
            for (final part in parts) (color: c.level(part.band), amount: part.minutes.toDouble()),
          ], label: [for (final (:band, :minutes, share: _) in parts) '${t('signals.arousal.legend.${band.wire}')}: ${formatMinutes(minutes)}'].join(', ')),
          Wrap(
            spacing: 16,
            runSpacing: 4,
            children: [
              for (final (:band, :minutes, share: _) in parts) PartKey(t('signals.arousal.legend.${band.wire}'), formatMinutes(minutes), color: c.level(band)),
            ],
          ),
          Text(t('signals.arousal.measured', {'time': formatMinutes(stress.measuredMin)}), style: context.smallMuted),
        ],
        if (said != null) ...[
          const Divider(),
          Text(t('signals.arousal.stress', {'n': said}), style: context.small),
          if (stress != null) Text(t('signals.arousal.both'), style: context.smallMuted),
        ],
        if (scoreBars(days, ScoreKind.stress, scoresFrom(date), date).isNotEmpty) ...[
          const Divider(),
          Text(t('signals.arousal.days.title'), style: strong),
          ScoreBars(days, kind: ScoreKind.stress, to: date, name: title, label: t('signals.arousal.days.label', {'n': scoreDays})),
        ],
      ]),
    );
  }
}
