import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';

/// A meter whose empty part is a lighter step of the same hue, so the whole bar reads as one thing.
class Meter extends StatelessWidget {
  const Meter(this.value, {super.key, required this.color, required this.label, required this.valueLabel});
  final double value;
  final Color color;
  final String label;
  final String valueLabel;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    label: label,
    value: valueLabel,
    child: ClipRRect(
      borderRadius: BorderRadius.circular(4),
      child: Container(
        height: 8,
        color: color.withValues(alpha: 0.22),
        alignment: Alignment.centerLeft,
        child: FractionallySizedBox(
          widthFactor: value.clamp(0, 1),
          child: Container(
            decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(4)),
          ),
        ),
      ),
    ),
  );
}

/// The level and the four areas.
class LevelCard extends StatelessWidget {
  const LevelCard(this.progress, {super.key, this.link = false});
  final Progress progress;

  /// Offer the way to the progress screen.
  final bool link;

  LevelProgress _of(Area area) => switch (area) {
    Area.strength => progress.areas.strength,
    Area.nutrition => progress.areas.nutrition,
    Area.mind => progress.areas.mind,
    Area.organisation => progress.areas.organisation,
  };

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final overall = progress.overall;
    final toNext = t('progress.toNext', {'xp': overall.levelSpan - overall.intoLevel, 'level': overall.level + 1});
    return AppCard(
      child: Gaps(8, [
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(t('progress.levelLabel'), style: context.smallMuted),
                  Text(
                    '${overall.level}',
                    style: TextStyle(fontSize: 48, height: 1.1, fontWeight: FontWeight.w600, color: c.highlighted),
                  ),
                ],
              ),
            ),
            Text(t('progress.total', {'xp': overall.xp}), style: context.smallMuted),
          ],
        ),
        Meter(overall.fraction, color: c.primary, label: t('progress.levelLabel'), valueLabel: toNext),
        ExcludeSemantics(child: Text(toNext, style: context.smallMuted)),
        Padding(
          padding: const EdgeInsets.only(top: 12, bottom: 4),
          child: Text(
            t('progress.areasTitle'),
            style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
          ),
        ),
        Gaps(12, [
          for (final area in areaOrder)
            Gaps(6, [
              Row(
                spacing: 8,
                children: [
                  Icon(areaIcon(area), size: 16, color: c.muted),
                  Expanded(child: Text(areaName(area), style: context.small)),
                  Text(t('progress.areaLevel', {'level': _of(area).level}), style: context.smallMuted.copyWith(fontFeatures: tabular)),
                ],
              ),
              Meter(_of(area).fraction, color: c.area(area), label: areaName(area), valueLabel: t('progress.total', {'xp': _of(area).xp})),
            ]),
        ]),
        if (link)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(t('progress.open'), look: Look.link, tone: Tone.neutral, small: true, onPressed: () => context.push('/progress')),
          ),
      ]),
    );
  }
}
