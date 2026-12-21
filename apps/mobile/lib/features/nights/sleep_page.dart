import 'package:collection/collection.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/files.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/basics.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import 'nights_card.dart';
import 'nights_store.dart';
import 'strap_card.dart';
import 'strap_diary.dart';
import 'strap_store.dart';

/// Nights measured by a strap or a watch: one night at a time, next to what is usual for the same
/// person, and the last months, the last year or all of them as a chart. No score and no verdict: the
/// devices are not that exact, and the page says how exact they are.
class SleepPage extends ConsumerStatefulWidget {
  const SleepPage({super.key});

  @override
  ConsumerState<SleepPage> createState() => _SleepPageState();
}

class _SleepPageState extends ConsumerState<SleepPage> with Reloading {
  /// The day of the night on the screen; the latest one until another is chosen.
  LocalDate? _chosen;
  NightMetric _metric = NightMetric.asleep;
  bool _saving = false;

  /// Whether it is settled how far back the nights go: by what there is, or by the person.
  bool _settled = false;
  late final NightsStore _store;

  @override
  void initState() {
    super.initState();
    _store = ref.read(nightsProvider);
  }

  @override
  Future<void> load() async {
    await _store.load();
    await _widen();
  }

  /// The last months, unless there is hardly a night in them and there are more from before: a few
  /// alone would pass for all there is. Then as far back as it takes, until the person chooses.
  Future<void> _widen() async {
    // Without the server nobody knows what there is.
    while (mounted && !_settled && _store.trackers.isNotEmpty) {
      final next = NightPeriod.values.elementAtOrNull(_store.period.index + 1);
      if (next == null || _store.nights.length >= usualMinNights || !_store.hasMore) {
        _settled = true;
      } else if (!await _store.show(next)) {
        return;
      }
    }
  }

  @override
  void dispose() {
    _store.period = NightPeriod.months;
    super.dispose();
  }

  /// Pulled down by the person, who wants what is new in the strap too.
  Future<void> _refresh() async {
    await ref.read(strapProvider).visit(asked: true);
    await load();
  }

  Future<void> _show(NightPeriod period) async {
    _settled = true;
    if (!await _store.show(period)) toast(t('nights.periodFailed'), icon: LucideIcons.cloudOff);
  }

  /// To the night nearest to a day.
  void _goTo(LocalDate day) {
    int away(Night night) => diffDays(day, night.date).abs();
    setState(() => _chosen = _store.nights.reduce((nearest, night) => away(night) < away(nearest) ? night : nearest).date);
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final saved = await saveFile(ref.read(apiProvider), ApiPath.exportNights(), 'baseline-noce-${ref.read(sessionProvider).today()}.csv');
      if (saved) toast(t('nights.downloaded'), icon: LucideIcons.check);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(nightsProvider);
    final strap = ref.watch(strapProvider);
    final nights = store.nights;
    return PageBody(
      title: t('nights.title'),
      description: t('nights.lead'),
      onRefresh: _refresh,
      children: [
        if (strap.strap != null && strap.hasNews) const StrapNews(),
        if (_missingOn(ref, ref.watch(sessionProvider).today()) case final holes?) _MissingNight(holes),
        if (store.unreadable) Unreadable(onRetry: load),
        if (!store.loaded)
          Waiting(errorKey: store.errorKey, onRetry: load)
        else if (nights.isEmpty)
          Empty(
            t('nights.emptyTitle'),
            icon: LucideIcons.moon,
            body: t(
              strap.strap != null
                  ? 'strap.first'
                  : store.here
                  ? 'health.howTo'
                  : 'nights.emptyBody',
            ),
            action: Btn(t('nav.settings'), look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/settings')),
          )
        else ...[
          _night(store),
          _many(store),
          _evidence(own: nights.any((night) => countedHere(night.tracker))),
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
    final session = ref.watch(sessionProvider);
    final figures = [
      for (final metric in NightMetric.values)
        if (nightValue(night, metric) case final value?) (metric: metric, value: value, usual: usualOf(nights, night, metric, store.trackers)),
    ];
    final stages = [
      for (final (stage, minutes) in [('deep', night.deepMin), ('rem', night.remMin), ('light', night.lightMin)])
        if (minutes != null) (stage: stage, minutes: minutes),
    ];
    VoidCallback? step(int by) => index + by < 0 || index + by >= nights.length ? null : () => setState(() => _chosen = nights[index + by].date);
    return AppCard(
      child: Gaps(16, [
        Heading(
          capitalised(weekdayDayMonth(night.date, today: session.today())),
          hint: '${clockTime(night.startedAt, session.timeZone)} – ${clockTime(night.endedAt, session.timeZone)} · ${store.nameOf(night.tracker)}',
          trailing: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              IconBtn(LucideIcons.chevronLeft, label: t('nights.previous'), onPressed: step(-1)),
              IconBtn(LucideIcons.chevronRight, label: t('nights.next'), onPressed: step(1)),
            ],
          ),
        ),
        if (store.period != NightPeriod.months)
          Field(
            t('nights.goTo'),
            child: DateBox(value: night.date, first: nights.first.date, last: nights.last.date, onChanged: (day) => _goTo(day!)),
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

  Widget _many(NightsStore store) {
    final nights = store.nights;
    final (:weekly, :lines) = nightLines([
      for (final night in nights)
        (
          date: night.date,
          tracker: shownUnder(store.trackers, night.tracker),
          value: _metric == NightMetric.asleep ? sleepHoursOf(night.asleepMin) : nightValue(night, _metric),
        ),
    ]);
    // The main tracker first, with a whole line; those of the others are broken.
    final order = [for (final tracker in store.trackers.reversed) tracker.id];
    final ordered = sortedBy(lines, (a, b) => order.indexOf(b.tracker).compareTo(order.indexOf(a.tracker)));
    final label = t('nights.metrics.${_metric.name}');
    // Whether one line has nights of more than one tracker.
    final measured = {
      for (final night in nights)
        if (nightValue(night, _metric) != null) night.tracker,
    };
    final mixed = {for (final id in measured) shownUnder(store.trackers, id)}.length < measured.length;
    final notes = [if (weekly) t('nights.weekly'), if (lines.length > 1) t('nights.severalLines'), if (mixed) t('nights.joinedLine')];
    return AppCard(
      child: Gaps(12, [
        Heading(t('nights.many')),
        Segments<NightMetric>(
          label: t('nights.many'),
          value: _metric,
          // Without what nothing here measures.
          options: {
            for (final metric in NightMetric.values)
              if (nights.any((night) => nightValue(night, metric) != null)) metric: t('nights.short.${metric.name}'),
          },
          onChanged: (metric) => setState(() => _metric = metric),
        ),
        if (lines.fold(0, (count, line) => count + line.points.length) >= 2)
          LineChart(
            [
              for (final (index, (:tracker, :points)) in ordered.indexed)
                ChartSeries(label: lines.length == 1 ? label : store.nameOf(tracker), color: context.colors.mind, dashed: index > 0, points: points),
            ],
            label: label,
            unit: nightUnit(_metric),
            digits: _metric == NightMetric.asleep ? 1 : nightDigits(_metric),
            weekly: weekly,
          )
        else
          Text(t('nights.chartEmpty'), style: context.smallMuted),
        // Without older nights there is nothing to choose from.
        if (store.period != NightPeriod.months || store.hasMore)
          Segments<NightPeriod>(
            label: t('nights.period'),
            value: store.period,
            options: {for (final period in NightPeriod.values) period: t('nights.periods.${period.name}')},
            onChanged: _show,
          ),
        if (notes.isNotEmpty) Text(notes.join(' '), style: context.smallMuted),
        Btn(t('nights.download'), icon: LucideIcons.download, look: Look.outline, tone: Tone.neutral, loading: _saving, onPressed: _save),
      ]),
    );
  }

  /// [own]: some of the nights were worked out here, from the seconds of the strap.
  Widget _evidence({required bool own}) {
    final content = ref.watch(contentProvider);
    return AppCard(
      child: Fold(
        t('nights.evidence.title'),
        child: Gaps(8, [
          for (final part in ['sleep', 'stages', if (own) 'own', 'hrv', 'limits']) Text(t('nights.evidence.$part'), style: context.smallMuted),
          Sources([
            for (final key in ['miller2022', 'chinoy2021', 'nunan2010']) content.source(key),
            if (own) ...content.ownNightSources,
          ]),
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

/// The hours for which there is no night of [date], because the strap wrote nothing down in them.
/// null when there is one after all, perhaps from another tracker, or nothing is missing.
List<MissingHours>? _missingOn(WidgetRef ref, LocalDate date) =>
    ref.watch(nightsProvider).nightOf(date) == null ? ref.watch(strapProvider.select((store) => store.missing[date])) : null;

/// Why last night is not there. Half of it would look like a short night, and it was not one.
class _MissingNight extends ConsumerWidget {
  const _MissingNight(this.holes);
  final List<MissingHours> holes;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final zone = ref.watch(sessionProvider).timeZone;
    String clock(DateTime moment) => clockTime(moment.toIso8601String(), zone);
    return AppCard(
      child: Heading(
        t('strap.missing.title'),
        hint: [
          for (final (:from, :to, :why) in holes) t('strap.missing.${why?.name ?? 'silent'}', {'from': clock(from), 'to': clock(to)}),
          t('strap.missing.so'),
        ].join(' '),
      ),
    );
  }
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
    if (night == null) {
      // In the morning the night is still on its way for a while.
      final coming = ref.watch(strapProvider.select((strap) => strap.visiting && strap.strap != null));
      if (coming) return AppCard(child: Busy(t('strap.today')));
      final holes = _missingOn(ref, date);
      return holes == null ? const SizedBox.shrink() : _MissingNight(holes);
    }
    final usual = usualOf(store.nights, night, NightMetric.asleep, store.trackers);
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
