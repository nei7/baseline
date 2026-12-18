import 'package:collection/collection.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/more.dart';
import 'nights_card.dart';
import 'nights_store.dart';

/// Nights measured by a strap or a watch: one night at a time, next to what is usual for the same
/// person, and the last weeks as a chart. No score and no verdict: the devices are not that exact,
/// and the page says how exact they are.
class SleepPage extends ConsumerStatefulWidget {
  const SleepPage({super.key});

  @override
  ConsumerState<SleepPage> createState() => _SleepPageState();
}

class _SleepPageState extends ConsumerState<SleepPage> with Reloading {
  /// The day of the night on the screen; the latest one until another is chosen.
  LocalDate? _chosen;
  NightMetric _metric = NightMetric.asleep;

  @override
  Future<void> load() => ref.read(nightsProvider).load();

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(nightsProvider);
    final nights = store.nights;
    return PageBody(
      title: t('nights.title'),
      description: t('nights.lead'),
      onRefresh: load,
      children: [
        if (store.unreadable) Unreadable(onRetry: load),
        if (!store.loaded)
          Waiting(errorKey: store.errorKey, onRetry: load)
        else if (nights.isEmpty)
          Empty(
            t('nights.emptyTitle'),
            icon: LucideIcons.moon,
            body: t(store.here ? 'health.howTo' : 'nights.emptyBody'),
            action: Btn(t('nav.settings'), look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/settings')),
          )
        else ...[
          _night(store),
          _weeks(nights),
          _evidence(),
          if (store.syncedAt case final at?)
            Text(t('nights.synced', {'when': momentText(at, ref.watch(sessionProvider).timeZone)}), style: context.smallMuted, textAlign: TextAlign.center),
        ],
      ],
    );
  }

  Widget _night(NightsStore store) {
    final nights = store.nights;
    final at = nights.indexWhere((night) => night.date == _chosen);
    final index = at == -1 ? nights.length - 1 : at;
    final night = nights[index];
    final timeZone = ref.watch(sessionProvider).timeZone;
    final figures = [
      for (final metric in NightMetric.values)
        if (nightValue(night, metric) case final value?) (metric: metric, value: value, usual: usualOf(nights, night, metric)),
    ];
    final stages = [
      for (final (stage, minutes) in [('deep', night.deepMin), ('rem', night.remMin), ('light', night.lightMin)])
        if (minutes != null) (stage: stage, minutes: minutes),
    ];
    VoidCallback? step(int by) => index + by < 0 || index + by >= nights.length ? null : () => setState(() => _chosen = nights[index + by].date);
    return AppCard(
      child: Gaps(16, [
        Heading(
          capitalised(weekdayDayMonth(night.date)),
          hint: ['${clockTime(night.startedAt, timeZone)} – ${clockTime(night.endedAt, timeZone)}', ?store.trackerOf(night)?.name].join(' · '),
          trailing: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              IconBtn(LucideIcons.chevronLeft, label: t('nights.previous'), onPressed: step(-1)),
              IconBtn(LucideIcons.chevronRight, label: t('nights.next'), onPressed: step(1)),
            ],
          ),
        ),
        for (final pair in figures.slices(2))
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 16,
            children: [
              for (final (:metric, :value, :usual) in pair)
                Expanded(
                  child: _Measured(
                    t('nights.metrics.${metric.name}'),
                    nightText(metric, value),
                    usual: usual == null ? null : t('nights.usual', {'range': usualText(metric, usual)}),
                  ),
                ),
              if (pair.length == 1) const Expanded(child: SizedBox.shrink()),
            ],
          ),
        Text(figures.any((figure) => figure.usual != null) ? t('nights.usualNote') : t('nights.usualLater', {'n': usualMinNights}), style: context.smallMuted),
        if (stages.isNotEmpty) ...[
          const Divider(),
          Text(t('nights.stagesTitle'), style: context.strong),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 16,
            children: [for (final (:stage, :minutes) in stages) Expanded(child: _Measured(t('nights.stages.$stage'), formatMinutes(minutes), small: true))],
          ),
        ],
      ]),
    );
  }

  Widget _weeks(List<Night> nights) {
    final points = [
      for (final night in nights)
        if (_metric == NightMetric.asleep ? sleepHoursOf(night.asleepMin) : nightValue(night, _metric) case final value?) (date: night.date, value: value),
    ];
    final label = t('nights.metrics.${_metric.name}');
    return AppCard(
      child: Gaps(12, [
        Heading(t('nights.weeks')),
        Segments<NightMetric>(
          label: t('nights.weeks'),
          value: _metric,
          options: {for (final metric in NightMetric.values) metric: t('nights.short.${metric.name}')},
          onChanged: (metric) => setState(() => _metric = metric),
        ),
        if (points.length >= 2)
          LineChart(
            [ChartSeries(label: label, color: context.colors.mind, points: points)],
            label: label,
            unit: nightUnit(_metric),
            digits: _metric == NightMetric.asleep ? 1 : nightDigits(_metric),
          )
        else
          Text(t('nights.chartEmpty'), style: context.smallMuted),
      ]),
    );
  }

  Widget _evidence() {
    final content = ref.watch(contentProvider);
    return AppCard(
      child: Fold(
        t('nights.evidence.title'),
        child: Gaps(8, [
          for (final part in ['sleep', 'stages', 'hrv', 'limits']) Text(t('nights.evidence.$part'), style: context.smallMuted),
          Sources([content.source('miller2022'), content.source('chinoy2021'), content.source('nunan2010')]),
        ]),
      ),
    );
  }
}

/// One number of a night, with what is usual for the person under it.
class _Measured extends StatelessWidget {
  const _Measured(this.label, this.value, {this.usual, this.small = false});
  final String label;
  final String value;
  final String? usual;
  final bool small;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: context.smallMuted),
        Text(value, style: (small ? context.strong : context.title).copyWith(fontFeatures: tabular)),
        if (usual != null) Text(usual!, style: context.smallMuted),
      ],
    ),
  );
}

/// Last night on the first screen, when a strap measured one. The number stands next to what is
/// usual for the same person; the app does not say whether it is good.
class NightTodayCard extends ConsumerWidget {
  const NightTodayCard(this.date, {super.key});
  final LocalDate date;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.watch(nightsProvider);
    final night = store.nightOf(date);
    if (night == null) return const SizedBox.shrink();
    final usual = usualOf(store.nights, night, NightMetric.asleep);
    final rest = [
      if (night.restingHr case final value?) '${t('nights.metrics.restingHr')} ${nightText(NightMetric.restingHr, value)}',
      if (night.hrvMs case final value?) '${t('nights.short.hrv')} ${nightText(NightMetric.hrv, value)}',
    ];
    final lines = [
      if (usual != null) t('nights.usual', {'range': usualText(NightMetric.asleep, usual)}),
      if (rest.isNotEmpty) rest.join(' · '),
    ];
    return AppCard(
      child: Heading(
        '${t('nights.last')}: ${nightText(NightMetric.asleep, night.asleepMin.toDouble())}',
        hint: lines.isEmpty ? null : lines.join('\n'),
        trailing: Btn(
          t('nights.open'),
          semanticLabel: t('nights.openLabel'),
          look: Look.outline,
          tone: Tone.neutral,
          onPressed: () => context.push('/mind/sleep'),
        ),
      ),
    );
  }
}
