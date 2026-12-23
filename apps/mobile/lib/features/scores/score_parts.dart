/// The pieces the screens with scores share: the word and the colour of a band, a part of a score
/// with its note, and a score day after day.
library;

import 'package:flutter/material.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/chart.dart' as chart;
import '../../domain/dates.dart';
import '../../domain/scores.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/night_bars.dart';
import '../progress/level_card.dart';

/// The word for a band of a score: of `sleep`, of `recovery` or of `stress`. The word always stands
/// next to the number, and the colour only repeats it.
String levelWord(String score, LevelBand band) => t('scores.bands.$score.${band.wire}');

/// The word for a band of the load on its scale.
String strainWord(StrainBand band) => t('scores.bands.strain.${band.wire}');

extension BandColors on AppColors {
  /// Three steps of one hue, never a red: a low number is no alarm.
  Color level(LevelBand band) => levels[band.index];

  /// The bands of the load share the steps of the zones of effort, one each.
  Color strain(StrainBand band) => zones[band.index];
}

/// A level of stress as it is written: always with one decimal place.
String levelText(num level) => formatDecimal(level, 1);

/// One of the parts a score is made of: its name, its number of 100 as a bar, and a note on what the
/// number stands on.
class ScorePart extends StatelessWidget {
  const ScorePart(this.name, this.value, {super.key, required this.note});
  final String name;

  /// From 0 to 100. null: the part cannot be told yet, and the note says when it will be.
  final int? value;
  final String note;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final value = this.value;
    final written = value == null ? null : t('scores.outOf', {'value': value, 'most': 100});
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 4,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                name,
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
              ),
            ),
            if (value != null)
              ExcludeSemantics(
                child: Text(
                  '$value',
                  style: context.small.copyWith(fontWeight: FontWeight.w600, color: c.highlighted, fontFeatures: tabular),
                ),
              ),
          ],
        ),
        if (written != null) Meter(ringShare(value, 100), color: c.mind, label: name, valueLabel: written),
        Text(note, style: context.smallMuted),
      ],
    );
  }
}

/// One of the scores with a band of three, day after day: a bar for each of the days that end on one,
/// in the colour of its band. The scale is always the whole of it, so a day looks the same whatever
/// the days around it were.
class ScoreBars extends StatelessWidget {
  const ScoreBars(this.days, {super.key, required this.kind, required this.to, required this.name, required this.label});
  final List<ScoreDay> days;

  /// `sleep`, `recovery` or `stress`: the load has more bands and a chart of its own.
  final ScoreKind kind;

  /// The last of the days shown.
  final LocalDate to;

  /// What the number is called in the table, and what the chart shows, for people who cannot see it.
  final String name;
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final stress = kind == ScoreKind.stress;
    final most = stress ? stressMost.toDouble() : 100.0;
    final from = scoresFrom(to);
    final bars = scoreBars(days, kind, from, to);
    if (bars.isEmpty) return const SizedBox.shrink();
    final bands = [
      for (final band in LevelBand.values)
        if (bars.any((bar) => bar.band == band.wire)) band,
    ];
    return NightBars(
      [
        for (final (:date, index: _, :value, :band) in bars)
          (
            date: date,
            // A score of nothing is still a day with a score: it keeps a sliver of a bar.
            parts: [(color: c.level(LevelBand.of(band)), low: 0.0, high: value > 0 ? value : most / 100)],
            cells: ['${stress ? levelText(value) : formatDecimal(value, 0)}, ${levelWord(kind.name, LevelBand.of(band))}'],
          ),
      ],
      columns: [(label: name, color: null)],
      axis: chart.Axis(0, most, stress ? [0, 1, 2, 3] : [0, 25, 50, 75, 100]),
      tickText: (tick) => formatDecimal(tick, 0),
      kind: BarsKind.stacked,
      label: label,
      from: from,
      to: to,
      keys: [for (final band in bands) (label: levelWord(kind.name, band), color: c.level(band))],
      height: 170,
    );
  }
}
