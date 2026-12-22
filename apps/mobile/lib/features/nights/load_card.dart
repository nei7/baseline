import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/load.dart';
import '../../domain/nights.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/load_chart.dart';
import '../../widgets/more.dart';
import '../../widgets/zone_bar.dart';

/// The load of one day: a number worked out from the pulse alone, next to what is usual for the same
/// person, the minutes in the zones of effort, and the days before. It is no score and has no goal,
/// so nothing here says that more or less of it would be better. The server works it out; this only
/// shows it, and says what it stands on.
class LoadCard extends ConsumerWidget {
  const LoadCard({super.key, required this.date, required this.report, required this.failed});

  /// The chosen day, the last of those in the report.
  final LocalDate date;

  /// null until it is there.
  final LoadReport? report;
  final bool failed;

  static String _range(LoadRange usual) {
    final (low, high) = (amountText(usual.low), amountText(usual.high));
    return low == high ? low : '$low–$high';
  }

  /// The last seven days next to the three weeks before them: two means side by side, and no word on which is better.
  static String _lately(LoadReport report) {
    final LoadReport(:recent, :before) = report;
    if (recent == null) return t('signals.load.recent.later', {'needed': recentMinDays});
    final said = {'recent': amountText(recent.load), 'recentDays': recent.days};
    return before == null
        ? t('signals.load.recent.alone', {...said, 'needed': beforeMinDays})
        : t('signals.load.recent.both', {...said, 'before': amountText(before.load), 'beforeDays': before.days});
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final title = t('signals.load.title');
    final report = this.report;
    if (failed) return AppCard(child: Heading(title, hint: t('signals.load.failed')));
    if (report == null) return AppCard(child: Gaps(12, [Heading(title), const Waiting()]));

    // The chosen day, when something measured its pulse.
    final day = report.items.where((item) => item.date == date).firstOrNull;
    final LoadReport(:basis, :usual, :missing) = report;
    final (load, zoneMin) = (day?.load, day?.zoneMin);
    final from = loadFrom(date);
    final known = basis != null && day != null;
    Widget way(String label, String path) => Align(
      alignment: Alignment.centerLeft,
      child: Btn(label, look: Look.link, tone: Tone.neutral, small: true, onPressed: () => context.push(path)),
    );

    return AppCard(
      child: Gaps(12, [
        Heading(title, hint: t('signals.load.lead')),
        if (day == null)
          Text(t('signals.heart.empty'), style: context.smallMuted)
        else if (basis == null || load == null || zoneMin == null) ...[
          Text(
            t('signals.load.missing.title'),
            style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
          ),
          if (missing.contains(LoadMissing.resting))
            Gaps(2, [
              Text(t('signals.load.missing.resting', {'n': restingMinNights}), style: context.small),
              way(t('signals.load.missing.nights'), '/mind/sleep'),
            ]),
          if (missing.contains(LoadMissing.highest))
            Gaps(2, [Text(t('signals.load.missing.highest'), style: context.small), way(t('signals.load.profile'), '/settings')]),
        ] else ...[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: Figure(t('signals.load.day'), amountText(load))),
              if (usual != null) Expanded(child: Figure(t('signals.load.usual'), _range(usual))),
            ],
          ),
          if (usual == null) Text(t('signals.load.usualLater', {'needed': usualMinNights, 'n': usualMinNights - report.usualDays}), style: context.smallMuted),
          // Next to the number, because it says how to read it.
          if (!day.whole)
            Text(t('signals.load.partial', {'time': formatMinutes(day.measuredMin.round()), 'hours': wholeDayMin ~/ 60}), style: context.smallMuted),
          ZoneBar(zoneMin),
        ],
        if (loadBars(report.items, from, date).isNotEmpty) ...[
          const Divider(),
          Text(
            t('signals.load.days.title', {'n': loadDays}),
            style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
          ),
          LoadChart(report.items, from: from, to: date, usual: usual, color: context.colors.strength, label: t('signals.load.days.label')),
          if (known) Text(_lately(report), style: context.small),
        ],
        if (known) ...[
          const Divider(),
          Text(
            t(basis.highestFrom == HighestPulseFrom.own ? 'signals.load.basis.own' : 'signals.load.basis.age', {
              'resting': formatDecimal(basis.resting, 1),
              'highest': basis.highest,
            }),
            style: context.tiny,
          ),
          if (basis.highestFrom == HighestPulseFrom.age) way(t('signals.load.profile'), '/settings'),
          if (basis.sex == null) Text(t('signals.load.basis.sexUnknown'), style: context.tiny),
        ],
        const Divider(),
        Fold(
          t('nights.evidence.title'),
          child: Gaps(8, [
            for (final part in ['what', 'strength', 'movement', 'heat', 'burst', 'weight', 'zones', 'whole', 'usual', 'age'])
              Text(t('signals.load.evidence.$part'), style: context.smallMuted),
            Sources(ref.watch(contentProvider).loadSources),
          ]),
        ),
      ]),
    );
  }
}
