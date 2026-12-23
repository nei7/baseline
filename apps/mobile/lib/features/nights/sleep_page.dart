import 'dart:async';
import 'dart:math';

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
import '../../domain/night_charts.dart';
import '../../domain/night_detail.dart';
import '../../domain/nights.dart';
import '../../domain/scores.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/more.dart';
import '../../widgets/night_bars.dart';
import '../../widgets/night_chart.dart';
import '../../widgets/night_stages.dart';
import '../../widgets/overlays.dart';
import '../scores/scores_store.dart';
import '../scores/sleep_score_card.dart';
import 'nights_card.dart';
import 'nights_store.dart';
import 'strap_card.dart';
import 'strap_diary.dart';
import 'strap_store.dart';

/// Nights measured by a strap or a watch: one night at a time, minute by minute where the tracker
/// says so, next to what is usual for the same person, the score the server gives it by a formula of
/// our own, and the nights before it as charts. The page says how exact the devices are, and grades
/// nobody: a low number is a number.
class SleepPage extends ConsumerStatefulWidget {
  const SleepPage({super.key});

  @override
  ConsumerState<SleepPage> createState() => _SleepPageState();
}

/// One number of a night in words, under the name it has in the texts, with what is usual in words when there is something usual.
typedef _Figure = ({String name, String text, String? usual});

class _SleepPageState extends ConsumerState<SleepPage> with Reloading {
  /// The day of the night on the screen; the latest one until another is chosen.
  LocalDate? _chosen;
  NightNumber _metric = NightNumber.asleep;
  bool _saving = false;

  /// Whether it is settled how far back the nights go: by what there is, or by the person.
  bool _settled = false;

  /// The night whose timeline was asked for last, as the server had it then, and the day of the one that has not come yet.
  String? _asked;
  LocalDate? _asking;
  bool _opened = false;
  late final NightsStore _store;

  @override
  void initState() {
    super.initState();
    _store = ref.read(nightsProvider);
  }

  @override
  Future<void> load() async {
    final again = _opened;
    _opened = true;
    await _store.load();
    await _widen();
    // The pulse of a night may come later than the night itself, so it is asked for again as well,
    // and its score with it.
    if (again && mounted) await (_loadDetail(), _loadScores()).wait;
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

  /// The night on the screen.
  Night? get _night => _store.nights.where((night) => night.date == _chosen).firstOrNull ?? _store.nights.lastOrNull;

  /// To the night nearest to a day.
  void _goTo(LocalDate day) {
    int away(Night night) => diffDays(day, night.date).abs();
    setState(() => _chosen = _store.nights.reduce((nearest, night) => away(night) < away(nearest) ? night : nearest).date);
  }

  /// Asks for the timeline and the pulse of the night on the screen. Without them it is shown as the list has it.
  Future<void> _loadDetail() async {
    final date = _night?.date;
    if (date == null) return;
    setState(() => _asking = date);
    await _store.loadDetail(date);
    if (mounted && _asking == date) setState(() => _asking = null);
  }

  /// The scores of the thirty days that end on the night on the screen.
  Future<void> _loadScores() async {
    final date = _night?.date;
    if (date != null) await ref.read(scoresProvider).load(scoresFrom(date), date);
  }

  /// Another night came on the screen, or the server has it anew: then its timeline is asked for. A
  /// night this phone shows in place of the server's is not: the server is being asked for the nights
  /// just then, and has it under no other day.
  void _watch(Night night) {
    if (!_store.saidByServer(night)) return;
    final shown = '${night.date} ${night.updatedAt}';
    if (shown == _asked) return;
    _asked = shown;
    // Not during the build: the answer changes what the screen watches.
    scheduleMicrotask(() {
      if (!mounted) return;
      unawaited(_loadDetail());
      unawaited(_loadScores());
    });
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
    final night = _night;
    if (night != null) _watch(night);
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
        else if (night == null)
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
          _one(store, night),
          SleepScoreCard(night),
          _many(store, night),
          _evidence(own: nights.any((night) => countedHere(night.tracker))),
          if (store.syncedAt case final at?)
            Text(t('nights.synced', {'when': momentText(at, ref.watch(sessionProvider).timeZone)}), style: context.smallMuted, textAlign: TextAlign.center),
        ],
      ],
    );
  }

  // ---- one night ----------------------------------------------------------------------------------

  /// What is said of the night in numbers, in this order. Waking up is counted on its timeline, and the mean pulse from its pulse.
  List<_Figure> _figures(NightsStore store, Night night, NightDetail? detail, String zone) {
    _Figure? of(NightNumber number) {
      final value = nightValue(night, number, zone);
      if (value == null) return null;
      final usual = usualOf(store.nights, night, number, store.trackers, zone);
      return (name: number.name, text: nightText(number, value), usual: usual == null ? null : usualText(number, usual));
    }

    return [
      ?of(NightNumber.fellAsleep),
      ?of(NightNumber.wokeUp),
      ?of(NightNumber.asleep),
      ?of(NightNumber.awake),
      ?of(NightNumber.share),
      if (detail?.stages case final stages?) (name: 'awakenings', text: '${awakenings(stages)}', usual: null),
      ?of(NightNumber.restingHr),
      if (meanPulse(detail?.heart?.beats ?? const []) case final beats?)
        (name: 'meanHr', text: nightText(NightNumber.restingHr, beats.toDouble()), usual: null),
      ?of(NightNumber.hrv),
      ?of(NightNumber.breaths),
    ];
  }

  Widget _one(NightsStore store, Night night) {
    final nights = store.nights;
    final index = nights.indexOf(night);
    final session = ref.watch(sessionProvider);
    final zone = session.timeZone;
    final day = weekdayDayMonth(night.date, today: session.today());
    // The timeline and the pulse of the night. Without them the night is shown as the list has it.
    final detail = store.detailOf(night.date);
    final figures = _figures(store, night, detail, zone);

    // The stages as parts of the night, when the tracker told all of them, each next to what is usual.
    final minutes = stageMinutes(night);
    final parts = [
      if (minutes != null)
        for (final stage in stageKeys)
          (
            stage: stage,
            minutes: minutes[stage]!,
            usual: switch (usualOf(nights, night, NightNumber.values.byName(stage.name), store.trackers)) {
              null => null,
              final usual => usualText(NightNumber.values.byName(stage.name), usual),
            },
          ),
    ];
    // What a tracker that told only some of them says.
    final some = [
      for (final (stage, length) in [(Stage.deep, night.deepMin), (Stage.rem, night.remMin), (Stage.light, night.lightMin)])
        if (length != null) (stage: stage, minutes: length),
    ];
    // How long nothing was written down in the night, in minutes.
    final gap = missingMinOf(detail?.stages ?? '');
    // A timeline worked out by this app shows the likeliest stage, and its minutes add up how likely each was.
    final ownTimeline = countedHere(night.tracker) && detail?.stages != null;

    VoidCallback? step(int by) => index + by < 0 || index + by >= nights.length ? null : () => setState(() => _chosen = nights[index + by].date);
    return AppCard(
      child: Gaps(16, [
        Heading(
          capitalised(day),
          hint: '${clockTime(night.startedAt, zone)} – ${clockTime(night.endedAt, zone)} · ${store.nameOf(night.tracker)}',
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
        if (detail == null && _asking == night.date)
          const _Coming()
        else if (detail != null && (detail.stages != null || detail.heart != null))
          NightChart(
            startedAt: night.startedAt,
            endedAt: night.endedAt,
            stages: detail.stages,
            heart: detail.heart,
            timeZone: zone,
            label: '${t('nights.chart.title')}, $day',
          ),
        for (final pair in figures.slices(2))
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 16,
            children: [
              for (final (:name, :text, :usual) in pair)
                Expanded(child: _Measured(t('nights.metrics.$name'), text, usual: usual == null ? null : t('nights.usual', {'range': usual}))),
              if (pair.length == 1) const Expanded(child: SizedBox.shrink()),
            ],
          ),
        Text(
          '${figures.any((figure) => figure.usual != null) ? t('nights.usualNote') : t('nights.usualLater', {'n': usualMinNights})} ${t('nights.shareNote')}',
          style: context.smallMuted,
        ),
        if (gap > 0) Text(t('nights.chart.gap', {'time': formatMinutes(gap)}), style: context.smallMuted),
        if (detail != null && detail.stages == null) Text(t('nights.chart.noStages'), style: context.smallMuted),
        if (parts.isNotEmpty || some.isNotEmpty) ...[
          const Divider(),
          Text(t('nights.stagesTitle'), style: context.strong),
          if (parts.isNotEmpty) ...[
            NightStages(parts),
            Text(t('nights.stageShares'), style: context.smallMuted),
            if (ownTimeline) Text(t('nights.chart.own'), style: context.smallMuted),
          ] else
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 16,
              children: [
                for (final (:stage, :minutes) in some) Expanded(child: _Measured(t('nights.stages.${stage.name}'), formatMinutes(minutes), small: true)),
              ],
            ),
        ],
      ]),
    );
  }

  // ---- many nights --------------------------------------------------------------------------------

  Widget _many(NightsStore store, Night night) {
    final nights = store.nights;
    final trackers = store.trackers;
    final zone = ref.watch(sessionProvider).timeZone;
    final c = context.colors;
    String under(String tracker) => shownUnder(trackers, tracker);

    // The mean sleep of the week that ends on the night, next to that of the four weeks before it.
    final lately = latelyAndBefore(valuesOf(nights, NightNumber.asleep, trackers), date: night.date, tracker: under(night.tracker));
    String sleep(double minutes) => unbroken(nightText(NightNumber.asleep, minutes));

    final (:weekly, :lines) = nightLines([
      for (final item in nights)
        (date: item.date, tracker: under(item.tracker), value: _metric == NightNumber.asleep ? sleepHoursOf(item.asleepMin) : nightValue(item, _metric)),
    ]);
    // The main tracker first, with a whole line; those of the others are broken.
    final order = [for (final tracker in trackers.reversed) tracker.id];
    final ordered = sortedBy(lines, (a, b) => order.indexOf(b.tracker).compareTo(order.indexOf(a.tracker)));
    final label = t('nights.metrics.${_metric.name}');
    // Whether one line has nights of more than one tracker.
    final measured = {
      for (final item in nights)
        if (nightValue(item, _metric) != null) item.tracker,
    };
    final mixed = measured.map(under).toSet().length < measured.length;
    final notes = [if (weekly) t('nights.weekly'), if (lines.length > 1) t('nights.severalLines'), if (mixed) t('nights.joinedLine')];

    // Bars cannot be told apart by their line as lines can, so they show the nights of one line: that of the night on the screen.
    final line = lineOf(nights, trackers, night.tracker);
    // The name of that line, when there is another one to take it for.
    final lineName = nights.map((item) => under(item.tracker)).toSet().length < 2 ? null : store.nameOf(under(night.tracker));
    // The days single nights are shown for: the thirty that end on the night on the screen.
    final (from, to) = (addDays(night.date, 1 - barsDays), night.date);

    final stages = stageColumns(line, night.date);
    final stageBars = <NightBar>[
      for (final (:date, :minutes) in stages.columns)
        (
          date: date,
          // From the bottom up: deep, light, REM, awake.
          parts: [
            for (final (at, stage) in stageKeys.reversed.indexed)
              (
                color: c.stages[stageKeys.indexOf(stage)],
                low: stageKeys.reversed.take(at).fold(0.0, (sum, below) => sum + minutes[below]!) / 60,
                high: stageKeys.reversed.take(at + 1).fold(0.0, (sum, below) => sum + minutes[below]!) / 60,
              ),
          ],
          cells: [for (final stage in stageKeys) formatMinutes(minutes[stage]!.round())],
        ),
    ];
    final stagesTitle = t(stages.weekly ? 'nights.stageWeeks' : 'nights.stageBars');

    final hours = hoursBars(line, night.date, zone);
    final bands = [
      for (final hour in const [NightNumber.fellAsleep, NightNumber.wokeUp]) ?usualOf(nights, night, hour, trackers, zone),
    ];
    final ends = [
      for (final bar in hours) ...[bar.from.toDouble(), bar.to.toDouble()],
      for (final band in bands) ...[band.low, band.high],
    ];

    return AppCard(
      child: Gaps(12, [
        Heading(t('nights.many')),
        // Without older nights there is nothing to choose from.
        if (store.period != NightPeriod.months || store.hasMore)
          Segments<NightPeriod>(
            label: t('nights.period'),
            value: store.period,
            options: {for (final period in NightPeriod.values) period: t('nights.periods.${period.name}')},
            onChanged: _show,
          ),
        if (lately != null)
          Text(
            t('nights.lately', {
              'lately': sleep(lately.lately.mean),
              'n': lately.lately.nights,
              'before': sleep(lately.before.mean),
              'm': lately.before.nights,
            }),
            style: context.small,
          ),
        // Seven do not fit side by side on a phone, and all are to be in sight: what is said of the
        // whole night in one row, and the parts of the night in another.
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 4,
          children: [
            for (final row in [nightMetrics, chartMetrics.sublist(nightMetrics.length)])
              // Without what nothing here measures.
              if ([...row.where((metric) => nights.any((item) => nightValue(item, metric) != null))] case final shown when shown.isNotEmpty)
                Segments<NightNumber>(
                  label: t('nights.many'),
                  value: _metric,
                  options: {for (final metric in shown) metric: t('nights.short.${metric.name}')},
                  onChanged: (metric) => setState(() => _metric = metric),
                ),
          ],
        ),
        if (lines.fold(0, (count, one) => count + one.points.length) >= 2)
          LineChart(
            [
              for (final (index, (:tracker, :points)) in ordered.indexed)
                ChartSeries(label: lines.length == 1 ? label : store.nameOf(tracker), color: c.mind, dashed: index > 0, points: points),
            ],
            label: label,
            unit: nightUnit(_metric),
            digits: _metric == NightNumber.asleep ? 1 : nightDigits(_metric),
            weekly: weekly,
          )
        else
          Text(t('nights.chartEmpty'), style: context.smallMuted),
        if (notes.isNotEmpty) Text(notes.join(' '), style: context.smallMuted),
        if (stageBars.length >= 2) ...[
          const Divider(),
          Heading(stagesTitle, hint: t(stages.weekly ? 'nights.weeklyBars' : 'nights.window')),
          NightBars(
            stageBars,
            kind: BarsKind.stacked,
            columns: [for (final stage in stageKeys) (label: t('nights.stages.${stage.name}'), color: c.stages[stageKeys.indexOf(stage)])],
            axis: hoursAxis(stageBars.map((bar) => bar.parts.last.high).fold(0.0, max)),
            tickText: (tick) => '${formatDecimal(tick, 0)} h',
            from: stages.weekly ? null : from,
            to: stages.weekly ? null : to,
            weekly: stages.weekly,
            label: stagesTitle,
          ),
        ],
        if (hours.length >= 2) ...[
          const Divider(),
          Heading(t('nights.hours.title'), hint: '${t('nights.hours.what')} ${t('nights.window')}'),
          NightBars(
            [
              for (final (:date, from: asleep, to: awake) in hours)
                (date: date, parts: [(color: c.mind, low: asleep.toDouble(), high: awake.toDouble())], cells: [clockText(asleep), clockText(awake)]),
            ],
            kind: BarsKind.hanging,
            columns: [(label: t('nights.metrics.fellAsleep'), color: null), (label: t('nights.metrics.wokeUp'), color: null)],
            axis: clockAxis(ends.reduce(min), ends.reduce(max)),
            tickText: clockText,
            from: from,
            to: to,
            bands: bands,
            bandsLabel: t('nights.hours.usual'),
            bandColor: c.mind,
            label: t('nights.hours.title'),
          ),
        ],
        if (lineName != null && (stageBars.length >= 2 || hours.length >= 2)) Text(t('nights.oneLine', {'name': lineName}), style: context.smallMuted),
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
          Text('${t('nights.evidence.sleep')} ${t('nights.evidence.awake')}', style: context.smallMuted),
          for (final part in ['stages', if (own) 'own', 'hrv', 'quality', 'regular', 'means', 'limits'])
            Text(t('nights.evidence.$part'), style: context.smallMuted),
          Sources([
            for (final key in ['miller2022', 'chinoy2021', 'nunan2010', 'ohayon2017', 'sletten2023', 'leota2026']) content.source(key),
            if (own) ...content.ownNightSources,
          ]),
        ]),
      ),
    );
  }
}

/// Where the timeline of a night will be, while it is on its way.
class _Coming extends StatelessWidget {
  const _Coming();

  @override
  Widget build(BuildContext context) => Semantics(
    label: t('common.loading'),
    child: Container(
      height: 220,
      decoration: BoxDecoration(color: context.colors.elevated, borderRadius: BorderRadius.circular(radius)),
    ),
  );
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
    final usual = usualOf(store.nights, night, NightNumber.asleep, store.trackers);
    final rest = [
      if (night.restingHr case final value?) '${t('nights.metrics.restingHr')} ${nightText(NightNumber.restingHr, value)}',
      if (night.hrvMs case final value?) '${t('nights.short.hrv')} ${nightText(NightNumber.hrv, value)}',
    ];
    final lines = [
      if (usual != null) t('nights.usual', {'range': usualText(NightNumber.asleep, usual)}),
      if (rest.isNotEmpty) rest.join(' · '),
    ];
    return AppCard(
      child: Heading(
        '${t('nights.last')}: ${nightText(NightNumber.asleep, night.asleepMin.toDouble())}',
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
