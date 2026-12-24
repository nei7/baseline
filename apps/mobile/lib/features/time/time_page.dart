import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/coding_view.dart';
import '../../domain/dates.dart';
import '../../domain/signals.dart';
import '../../domain/time_view.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/day_chart.dart';
import '../../widgets/day_timeline.dart';
import '../../widgets/inputs.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/overlays.dart';
import '../screen/screen_store.dart';
import 'time_bars.dart';
import 'time_store.dart';

const _dayMinutes = 1440;

/// Where a day went: sleep, workouts, the plan, coding and the phone on one clock, the numbers of
/// that day next to what is usual for the person, and the same over a month or twelve weeks. Facts
/// only: nothing here is a score, has a target or says how a day should be. None of it is kept on
/// the phone, so without a connection the page says that it cannot show the day now.
class TimePage extends ConsumerStatefulWidget {
  const TimePage({super.key});

  @override
  ConsumerState<TimePage> createState() => _TimePageState();
}

class _TimePageState extends ConsumerState<TimePage> with Reloading {
  /// null until the person chooses one: then it is today.
  LocalDate? _chosen;

  /// The day that could not be read.
  LocalDate? _failed;

  TimePeriod _period = TimePeriod.month;
  bool _reportFailed = false;
  TrendKind _picked = TrendKind.screen;
  bool _forgetting = false;

  LocalDate get _today => ref.read(sessionProvider).today();
  LocalDate get _date => _chosen ?? _today;

  /// What this phone knows of today goes to the server first, so that its answer has it.
  @override
  Future<void> load() async {
    await ref.read(timeProvider).sendOwn();
    if (mounted) await _ask();
  }

  Future<void> _ask() => (_loadDay(), _loadReport(), ref.read(timeProvider).loadLink()).wait;

  /// The chosen day, the one after it and what is usual before it. Only the day itself has to come.
  Future<void> _loadDay() async {
    final store = ref.read(timeProvider);
    final asked = _date;
    final (there, _, _) = await (store.loadDay(asked), store.loadUsual(asked), asked < _today ? store.loadDay(addDays(asked, 1)) : Future.value(false)).wait;
    // Another day was chosen meanwhile, and it has asked for its own.
    if (!mounted || asked != _date) return;
    setState(() => _failed = there ? null : asked);
  }

  Future<bool> _loadReport() async {
    final asked = _period;
    final there = await ref.read(timeProvider).loadReport(asked);
    if (mounted && asked == _period) setState(() => _reportFailed = !there);
    return there;
  }

  void _goTo(LocalDate day) {
    setState(() {
      _chosen = day;
      _failed = null;
    });
    unawaited(_loadDay());
  }

  Future<void> _choosePeriod(TimePeriod wanted) async {
    final before = _period;
    setState(() => _period = wanted);
    if (await _loadReport() || !mounted) return;
    // Unless another one was chosen meanwhile.
    if (_period == wanted) setState(() => _period = before);
    toast(t('time.trends.failed'), icon: LucideIcons.triangleAlert);
  }

  /// Has what the phones sent removed, after asking. A phone that still reads its use sends its days
  /// again, and of this one the question says so.
  Future<void> _forget() async {
    final sure = await confirm(
      context,
      title: t('time.forget.title'),
      body: [t('time.forget.body'), if (ref.read(screenProvider).here) t('time.forget.here')].join(' '),
      yes: t('time.forget.confirm'),
    );
    if (!sure || !mounted) return;
    setState(() => _forgetting = true);
    try {
      final removed = await ref.read(timeProvider).forgetScreen();
      toast(removed > 0 ? t('time.forget.done', {'n': removed}, removed) : t('time.forget.none'), icon: LucideIcons.check);
      // Only asked for again, and not sent first: this phone would put its days back at once.
      if (mounted) unawaited(_ask());
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _forgetting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(timeProvider);
    final today = ref.watch(sessionProvider).today();
    final date = _chosen ?? today;
    final day = store.dayOf(date);
    // An older server has none of this. Nothing leads here then, and a page opened anyway says so.
    if (store.knows == false) {
      return PageBody(
        title: t('time.title'),
        children: [Notice(t('errors.not_found'), icon: LucideIcons.circleAlert)],
      );
    }
    // The look back on the screen: the one chosen once it has come, and until then the one that was there before.
    final shown = store.reportOf(_period) != null ? _period : TimePeriod.values.where((period) => store.reportOf(period) != null).firstOrNull;
    final report = shown == null ? null : store.reportOf(shown);
    // What to say of a source that has sent nothing. Not before the days have come: until then nothing can be called missing.
    final TimeHints hints = report == null ? (screen: null, coding: null) : sourceHints(knownSources(report.days, day), store.link);
    final kinds = trendKinds(report?.days ?? const []);
    // The one chosen, or the first there is when the days have nothing of it.
    final kind = kinds.contains(_picked) ? _picked : kinds.firstOrNull;
    final sides = report == null ? const <SideRow>[] : sideRows(report.training);

    return PageBody(
      title: t('time.title'),
      description: t('time.lead'),
      onRefresh: load,
      children: [
        Row(
          children: [
            IconBtn(LucideIcons.chevronLeft, label: t('time.previous'), onPressed: () => _goTo(addDays(date, -1))),
            Expanded(
              child: DateBox(label: t('time.goTo'), value: date, last: today, onChanged: (value) => _goTo(value!)),
            ),
            IconBtn(LucideIcons.chevronRight, label: t('time.next'), onPressed: date >= today ? null : () => _goTo(addDays(date, 1))),
          ],
        ),
        if (day == null && _failed == date)
          Notice(
            t('time.failedTitle'),
            body: t('time.failedBody'),
            icon: LucideIcons.wifiOff,
            tone: Tone.warning,
            actions: [Btn(t('common.retry'), onPressed: load, look: Look.outline, tone: Tone.neutral, small: true)],
          )
        else if (day == null)
          const Waiting()
        else ...[
          _clock(day, store.dayOf(addDays(date, 1)), '${t('time.clock.title')}, ${weekdayDayMonth(date, today: today)}'),
          _screen(day, store.usualOf(date), hints.screen, isToday: date == today),
          _coding(day, store.usualOf(date), hints.coding, problemKey(store.link?.problem), isToday: date == today),
        ],
        if (report != null && shown != null && (kind != null || sides.isNotEmpty))
          _trends(report, shown, kinds, kind, sides, today)
        else if (report == null && _reportFailed && day != null)
          Text(t('time.trends.failed'), style: context.smallMuted),
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(t('time.forget.open'), look: Look.link, tone: Tone.neutral, small: true, loading: _forgetting, onPressed: _forget),
        ),
      ],
    );
  }

  Widget _clock(TimeDay day, TimeDay? next, String label) {
    final rows = timeRows(day, next);
    final notes = [
      if (rows.any((row) => row.kind == TimeRowKind.sleep)) t('time.clock.night'),
      if (day.coding != null && day.coding!.spans == null) t('time.clock.noHours'),
    ];
    return AppCard(
      child: Gaps(12, [
        Heading(t('time.clock.title'), hint: rows.isEmpty ? t('time.clock.empty') : null),
        if (rows.isNotEmpty) DayTimeline(day: day, next: next, label: label),
        if (notes.isNotEmpty) Text(notes.join(' '), style: context.smallMuted),
      ]),
    );
  }

  /// What „Zwykle” means, once something stands next to it; before that, when it will. Nothing while it is not known.
  List<String> _usualNotes(List<TimeFigure> figures, TimeUsual? usual) => [
    if (figures.any((figure) => figure.usual != null)) t('time.usualNote') else if (usual != null) t('time.usualLater', {'n': usualTimeMinDays}),
  ];

  Widget _figures(List<TimeFigure> figures) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 16,
    children: [
      for (final (:kind, :text, :usual) in figures)
        Expanded(child: _Number(t('time.figures.${kind.name}'), text, usual: usual == null ? null : t('time.usual', {'range': usual}))),
      // Half the width for one number as well, so that it stands where it does on another day.
      if (figures.length == 1) const Spacer(),
    ],
  );

  Widget _screen(TimeDay day, TimeUsual? usual, String? hint, {required bool isToday}) {
    final screen = day.screen;
    final title = t('time.screen.title');
    if (screen == null) {
      // A phone that reads its use already has nothing to switch on: its days are still to come.
      final toSwitchOn = ref.watch(screenProvider).here ? null : hint;
      return AppCard(child: Gaps(12, [Heading(title, hint: t(toSwitchOn ?? 'time.screen.empty')), if (toSwitchOn != null) _toSettings()]));
    }
    final figures = [
      for (final figure in dayFigures(day, usual))
        if (figure.kind == TimeFigureKind.screen || figure.kind == TimeFigureKind.unlocks) figure,
    ];
    final around = aroundSleepWords(day.aroundSleep);
    return AppCard(
      child: Gaps(12, [
        Heading(title),
        _figures(figures),
        Text(
          [
            if (untilWords(screen.until, today: isToday) case final until?) sayTime(until),
            if (screen.phones > 1) t('time.screen.phones', {'n': screen.phones}),
            t('time.screen.what'),
            ..._usualNotes(figures, usual),
          ].join(' '),
          style: context.smallMuted,
        ),
        if (screen.apps.isNotEmpty) ...[
          _Part(t('time.screen.apps')),
          // The phone belongs to no area, so its marks have a tone of the text, as on the clock of a day.
          TimeBars([for (final app in screen.apps) (name: app.name, seconds: app.seconds)], color: context.colors.muted),
        ],
        if (around.isNotEmpty) ...[
          _Part(t('time.around.title')),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 4,
            children: [for (final words in around) Text(sayTime(words), style: context.small)],
          ),
        ],
      ]),
    );
  }

  Widget _coding(TimeDay day, TimeUsual? usual, String? hint, String? problem, {required bool isToday}) {
    final coding = day.coding;
    final title = t('time.coding.title');
    final figures = [
      for (final figure in dayFigures(day, usual))
        if (figure.kind == TimeFigureKind.coding || figure.kind == TimeFigureKind.focus) figure,
    ];
    return AppCard(
      child: Gaps(12, [
        Heading(title, hint: coding == null ? t(hint ?? 'time.coding.empty') : null),
        if (coding != null) ...[
          _figures(figures),
          Text(
            [
              if (untilWords(coding.until, today: isToday) case final until?) sayTime(until),
              // Our own definition, and the screen says so.
              t('time.coding.focusWhat', {'minutes': focusMin, 'seconds': glanceSec}),
              if (day.focus == null) t('time.coding.focusNeeds'),
              ..._usualNotes(figures, usual),
            ].join(' '),
            style: context.smallMuted,
          ),
          // What the coding of the day went on, each list that has anything.
          for (final (name, items) in [(t('time.coding.projects'), coding.projects), (t('time.coding.languages'), coding.languages)])
            if (items.isNotEmpty) ...[_Part(name), TimeBars(_named(items), color: context.colors.organisation)],
        ],
        // Why WakaTime could not be read last time, and the way to where that is put right.
        if (problem != null) Text(t(problem), style: context.smallMuted),
        if (hint != null || problem != null) _toSettings(),
      ]),
    );
  }

  static List<({String name, int seconds})> _named(List<NamedSeconds> items) => [for (final item in items) (name: item.name, seconds: item.seconds)];

  Widget _toSettings() => Align(
    alignment: Alignment.centerLeft,
    child: Btn(t('time.toSettings'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => context.push('/settings')),
  );

  Widget _trends(TimeReport report, TimePeriod shown, List<TrendKind> kinds, TrendKind? kind, List<SideRow> sides, LocalDate today) {
    final c = context.colors;
    return AppCard(
      child: Gaps(12, [
        Heading(t('time.trends.title')),
        Segments<TimePeriod>(
          label: t('time.trends.title'),
          value: _period,
          options: {for (final period in TimePeriod.values) period: t('time.periods.${period.name}')},
          onChanged: (period) => unawaited(_choosePeriod(period)),
        ),
        if (kinds.length > 1)
          Segments<TrendKind>(
            value: kind,
            options: {for (final one in kinds) one: t('time.kinds.${one.name}')},
            onChanged: (one) => setState(() => _picked = one),
          ),
        if (kind != null) ..._trend(report, shown, kind, today),
        if (sides.isNotEmpty) ...[
          _Part(t('time.training.title')),
          Table(
            columnWidths: const {0: FlexColumnWidth(), 1: IntrinsicColumnWidth(), 2: IntrinsicColumnWidth()},
            defaultVerticalAlignment: TableCellVerticalAlignment.middle,
            border: TableBorder(horizontalInside: BorderSide(color: c.border)),
            children: [
              TableRow(
                children: [
                  const SizedBox.shrink(),
                  for (final side in ['trained', 'rest'])
                    Padding(
                      padding: const EdgeInsets.only(left: 12, bottom: 6),
                      child: Text(t('time.training.$side'), style: context.smallMuted, textAlign: TextAlign.end),
                    ),
                ],
              ),
              for (final (kind: of, :trained, :rest) in sides)
                TableRow(
                  children: [
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Text(t('time.training.kinds.${of.name}'), style: context.small),
                    ),
                    for (final side in [trained, rest])
                      Padding(
                        padding: const EdgeInsets.only(left: 12, top: 8, bottom: 8),
                        child: MergeSemantics(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text(
                                side.text,
                                style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted, fontFeatures: tabular),
                              ),
                              Text(t('time.training.days', {'n': side.days}, side.days), style: context.tiny.copyWith(fontFeatures: tabular)),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
            ],
          ),
          // Two things that went together, never that one made the other.
          Text(t('time.training.note'), style: context.smallMuted),
        ],
      ]),
    );
  }

  /// One number of the days of a report: its line, its means by the hour and by the weekday, and what the time went on.
  List<Widget> _trend(TimeReport report, TimePeriod shown, TrendKind kind, LocalDate today) {
    final c = context.colors;
    // The phone belongs to no area, so its marks have a tone of the text, as on the clock of a day.
    final color = kind == TrendKind.screen ? c.muted : c.organisation;
    final name = t('time.trends.names.${kind.name}');
    final line = trendLine(report.days, kind, today, weeks: shown == TimePeriod.quarter);
    final band = trendBand(report.usual, kind);
    final enough = line.points.length >= 2;
    int weekdayAt(double minute) => (minute / _dayMinutes).round() + 1;
    return [
      // The axes have numbers only, so each chart says above itself what they count in.
      _Part(t('time.trends.inHours', {'name': name}), line: false),
      if (enough)
        LineChart(
          [ChartSeries(label: name, color: color, points: line.points)],
          label: name,
          unit: 'h',
          weekly: line.weekly,
          band: band,
          bandLabel: t('time.trends.usual'),
        ),
      Text(
        enough
            ? [
                if (line.weekly) t('time.trends.weekly'),
                t(kind == TrendKind.coding ? 'time.trends.wholeCoding' : 'time.trends.whole'),
                if (band != null) t('time.usualNote'),
              ].join(' ')
            : t('time.trends.empty'),
        style: context.smallMuted,
      ),
      if (hourMeans(report, kind) case final hours?) ...[
        _Part(t('time.trends.byHour')),
        DayChart(
          hours,
          every: 60,
          mark: DayMark.bars,
          color: color,
          label: '$name: ${t('time.trends.byHour')}',
          unit: 'min',
          tickEvery: 360,
          timeText: minuteText,
        ),
      ],
      if (weekdayMeans(report, kind) case final weekdays?) ...[
        _Part(t('time.trends.byWeekday')),
        DayChart(
          weekdays,
          every: _dayMinutes.toDouble(),
          mark: DayMark.bars,
          days: true,
          color: color,
          label: '$name: ${t('time.trends.byWeekday')}',
          unit: 'h',
          digits: 1,
          tickEvery: _dayMinutes,
          timeText: (minute) => weekdayLong(weekdayAt(minute)),
          tickText: (minute) => weekdayShort(weekdayAt(minute)),
          height: 170,
        ),
      ],
      // What the time went on, where that is told: the apps of the phone, and the projects and languages of coding.
      for (final (title, items) in [
        if (kind == TrendKind.screen) (t('time.screen.apps'), [for (final app in report.apps) (name: app.name, seconds: app.seconds)]),
        if (kind == TrendKind.coding) ...[(t('time.coding.projects'), _named(report.projects)), (t('time.coding.languages'), _named(report.languages))],
      ])
        if (items.isNotEmpty) ...[_Part(title), TimeBars(items, color: color)],
    ];
  }
}

/// One number of a day with a word above it, and under it between which values it usually lies.
class _Number extends StatelessWidget {
  const _Number(this.label, this.value, {this.usual});
  final String label;
  final String value;
  final String? usual;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: context.smallMuted),
        Text(value, style: context.title.copyWith(fontFeatures: tabular)),
        if (usual != null) Text(usual!, style: context.smallMuted.copyWith(fontFeatures: tabular)),
      ],
    ),
  );
}

/// The name of a part of a card, under a line that sets it apart from the part before.
class _Part extends StatelessWidget {
  const _Part(this.title, {this.line = true});
  final String title;
  final bool line;

  @override
  Widget build(BuildContext context) => Container(
    padding: EdgeInsets.only(top: line ? 12 : 0),
    decoration: line
        ? BoxDecoration(
            border: Border(top: BorderSide(color: context.colors.border)),
          )
        : null,
    child: Semantics(
      header: true,
      child: Text(
        title,
        style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
      ),
    ),
  );
}

/// The time on the phone and the time coding of today so far, on the first screen, with the way to
/// the page „Czas”. Somebody whose phone sends nothing and who has not linked WakaTime has neither,
/// and no card. Nothing is said about how much it is.
class TimeTodayCard extends ConsumerWidget {
  const TimeTodayCard(this.date, {super.key});
  final LocalDate date;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final lines = todayLines(ref.watch(timeProvider).dayOf(date));
    if (lines.isEmpty) return const SizedBox.shrink();
    return AppCard(
      child: Heading(
        t('time.title'),
        // Today is not over, so each says up to when it was read.
        hint: [
          for (final (:kind, :text, :asOf) in lines)
            [
              t('time.today.${kind.name}', {'time': text}),
              if (asOf != null) t('time.today.asOf', {'time': asOf}),
            ].join(' · '),
        ].join('\n'),
        trailing: Btn(t('time.open'), semanticLabel: t('time.openLabel'), look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/mind/time')),
      ),
    );
  }
}

/// The way to the page „Czas”, among the pages about the head. A server from before it has none, and then no way either.
class TimeEntryCard extends ConsumerWidget {
  const TimeEntryCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(timeProvider).knows != true) return const SizedBox.shrink();
    return AppCard(
      child: Heading(
        t('time.title'),
        hint: t('time.about'),
        trailing: Btn(t('time.open'), semanticLabel: t('time.openLabel'), look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/mind/time')),
      ),
    );
  }
}
