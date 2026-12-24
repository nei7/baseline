import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/time_view.dart' show focusMin, glanceSec;
import '../../domain/weeks.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/day_chart.dart';
import '../../widgets/inputs.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../help/crisis_lines.dart';
import '../reminders/week_ready.dart';
import '../training/training_page.dart';
import 'assistant_store.dart';
import 'week_text.dart';

/// The review of one week, with its Monday in the address. Every number on the page is the app's own
/// count, kept with the review; only the sentences are the model's, and the page says so. Reading a
/// review sends nothing anywhere: only writing one does, and that needs the consent. Reviews are
/// not kept on the phone, so the page needs a connection.
class WeekPage extends ConsumerStatefulWidget {
  const WeekPage(this.monday, {super.key});
  final LocalDate monday;

  @override
  ConsumerState<WeekPage> createState() => _WeekPageState();
}

class _WeekPageState extends ConsumerState<WeekPage> with Reloading {
  WeekReview? _review;
  bool _loaded = false;
  String? _errorKey;
  bool _writing = false;

  LocalDate get _today => ref.read(sessionProvider).today();

  @override
  void didUpdateWidget(WeekPage old) {
    super.didUpdateWidget(old);
    if (old.monday == widget.monday) return;
    _review = null;
    _loaded = false;
    _errorKey = null;
    unawaited(load());
  }

  @override
  Future<void> load() async {
    final week = widget.monday;
    final store = ref.read(assistantProvider);
    WeekReview? found;
    String? errorKey;
    try {
      final review = store.loadWeek(week);
      // Together: the first to fail says why, in its own words.
      await Future.wait<void>([review, store.loadWeeks(), store.loadState()]);
      if (store.state == null) throw ApiProblem.network;
      found = await review;
    } on Object catch (error) {
      errorKey = problemMessageKey(error);
    }
    // Another week was opened meanwhile: this answer belongs to the one before.
    if (!mounted || week != widget.monday) return;
    setState(() {
      // What is on the screen stays when asking again failed: it is still what the server last said.
      _errorKey = _loaded ? null : errorKey;
      if (errorKey == null) {
        _review = found;
        _loaded = true;
      }
    });
    _sawIt(found);
  }

  /// A whole review on the screen is one this phone has nothing left to tell of.
  void _sawIt(WeekReview? review) {
    if (review != null && review.facts.over) unawaited(ref.read(weekReadyProvider).seen(review.monday));
  }

  /// The week is over for the person: its Sunday is behind them.
  bool get _over => addDays(widget.monday, 6) < _today;

  Future<void> _write() async {
    final week = widget.monday;
    setState(() => _writing = true);
    try {
      final written = await ref.read(assistantProvider).writeWeek(countedTo(week, _today));
      if (mounted && week == widget.monday) setState(() => _review = written);
      _sawIt(written);
    } on Object catch (error) {
      // Nothing recorded in a week is not an error of anybody's.
      if (error is ApiProblem && error.code == 'conflict') {
        toast(t(_over ? 'assistant.week.nothing' : 'assistant.summary.nothing'), icon: LucideIcons.info);
      } else {
        toastProblem(error);
      }
    } finally {
      if (mounted) setState(() => _writing = false);
    }
  }

  void _open(LocalDate monday) => context.replace('/assistant/week/$monday');

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(assistantProvider);
    final state = store.state;
    final session = ref.watch(sessionProvider);
    final today = session.today();
    final monday = widget.monday;
    final current = startOfIsoWeek(today);
    final review = _review;

    return PageBody(
      title: t('assistant.week.title'),
      description: weekText(monday, today),
      onRefresh: load,
      actions: [
        IconBtn(LucideIcons.chevronLeft, label: t('assistant.week.previous'), onPressed: () => _open(addDays(monday, -7))),
        IconBtn(LucideIcons.chevronRight, label: t('assistant.week.next'), onPressed: monday < current ? () => _open(addDays(monday, 7)) : null),
      ],
      children: [
        if (_errorKey != null)
          Waiting(errorKey: _errorKey, onRetry: load)
        else if (!_loaded || state == null)
          const Waiting()
        else ...[
          if (!state.available)
            Notice(t('assistant.off.title'), body: t('assistant.off.body'), icon: LucideIcons.plugZap)
          // What was written stays readable. Writing anew sends the week to the model, and waits for a yes.
          else if (!state.enabled)
            Notice(
              t('assistant.week.consent.title'),
              body: t('assistant.week.consent.body'),
              icon: LucideIcons.sparkles,
              actions: [
                Btn(t('assistant.settings.title'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => context.push('/assistant/settings')),
              ],
            ),
          if (review == null)
            AppCard(
              child: Gaps(12, [
                Heading(t('assistant.week.none.title'), hint: store.ready ? t(_over ? 'assistant.week.none.past' : 'assistant.summary.lead.week') : null),
                if (store.ready)
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Btn(t('assistant.summary.write'), icon: LucideIcons.sparkles, loading: _writing, onPressed: _write),
                  ),
              ]),
            )
          else ...[
            AppCard(
              label: t('assistant.week.overview'),
              child: Gaps(10, [
                Semantics(header: true, child: Text(review.headline, style: context.strong.copyWith(fontSize: 18))),
                if (review.overview.isNotEmpty) Text(review.overview, style: context.body),
                Text(
                  [
                    t('assistant.week.written', {'when': dayMonth(localDateAt(DateTime.parse(review.createdAt), session.timeZone))}),
                    if (!review.facts.over) ...[
                      t('assistant.week.partial', {'day': weekdayDayMonth(review.facts.to)}),
                      if (_over && store.ready) t('assistant.week.partialOver'),
                    ],
                  ].join(' '),
                  style: context.smallMuted,
                ),
                if (store.ready)
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Btn(
                      t('assistant.summary.again'),
                      icon: LucideIcons.refreshCw,
                      look: Look.outline,
                      tone: Tone.neutral,
                      small: true,
                      loading: _writing,
                      onPressed: _write,
                    ),
                  ),
              ]),
            ),
            // Shown by the app itself, whatever the model wrote: the words of the week decide, not its answer.
            if (review.crisis)
              Semantics(
                container: true,
                label: t('assistant.crisis.title'),
                child: Gaps(12, [
                  Semantics(header: true, child: Text(t('assistant.crisis.title'), style: context.strong.copyWith(fontSize: 18))),
                  Text(t('assistant.crisis.body'), style: context.body),
                  const CrisisLines(),
                ]),
              ),
            for (final area in areasOf(review.facts))
              WeekAreaCard(
                area,
                // A week opened after another one starts with its own choices.
                key: ValueKey('${review.monday}:${area.name}'),
                facts: review.facts,
                text: review.sections.where((section) => section.area == area).firstOrNull?.text,
              ),
            // The phone and coding are a part of the page and no area of a review: those are a closed list an older app
            // reads. A review without their numbers has no such part, whatever words came with it.
            if (halvesOf(review.facts).isNotEmpty) WeekTimeCard(key: ValueKey('${review.monday}:time'), facts: review.facts, text: review.time),
            if (review.good.isNotEmpty || review.noticed.isNotEmpty || review.suggestions.isNotEmpty)
              AppCard(
                child: Gaps(16, [
                  for (final (group, lines) in [('good', review.good), ('noticed', review.noticed), ('suggestions', review.suggestions)])
                    if (lines.isNotEmpty)
                      Gaps(4, [
                        Semantics(header: true, child: Text(t('assistant.summary.groups.$group'), style: context.strong)),
                        Bullets(lines, style: context.body),
                      ]),
                ]),
              ),
            Text(t('assistant.summary.note'), style: context.tiny),
          ],
          if (_writing)
            Semantics(
              liveRegion: true,
              child: Row(
                spacing: 8,
                children: [
                  SizedBox.square(dimension: 14, child: CircularProgressIndicator(strokeWidth: 2, color: context.colors.muted)),
                  Expanded(child: Text(t('assistant.week.writing'), style: context.smallMuted)),
                ],
              ),
            ),
          if (store.weeks.isNotEmpty)
            Semantics(
              container: true,
              label: t('assistant.week.weeks'),
              child: Gaps(4, [
                Semantics(header: true, child: Text(t('assistant.week.weeks'), style: context.strong)),
                Rows(gap: 0, [
                  for (final week in store.weeks)
                    Semantics(
                      selected: week.monday == monday,
                      child: InkWell(
                        onTap: week.monday == monday ? null : () => _open(week.monday),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(weekText(week.monday, today), style: week.monday == monday ? context.strong : context.body),
                              Text(week.headline, style: context.smallMuted, maxLines: 1, overflow: TextOverflow.ellipsis),
                            ],
                          ),
                        ),
                      ),
                    ),
                ]),
              ]),
            ),
        ],
      ],
    );
  }
}

const _dayMinutes = 1440;

/// A bar for each day of the week that begins on [monday], with what is usual for the person as a band behind them.
DayChart _dayBars(
  LocalDate monday,
  List<num?> values, {
  required Color color,
  required String label,
  required String unit,
  int digits = 0,
  ({double low, double high})? usual,
}) {
  LocalDate dayAt(double minute) => addDays(monday, (minute / _dayMinutes).round());
  return DayChart(
    values,
    every: _dayMinutes.toDouble(),
    mark: DayMark.bars,
    days: true,
    color: color,
    label: label,
    unit: unit,
    digits: digits,
    band: usual,
    bandLabel: t('assistant.week.usualBand'),
    timeText: (minute) => capitalised(weekdayDayMonth(dayAt(minute))),
    tickText: (minute) => weekdayShort(isoWeekday(dayAt(minute))),
    tickEvery: _dayMinutes,
    height: 170,
  );
}

/// The numbers of a part of a week, two in a row: each with its name above, and under it what it is
/// set against and the same number of the week before.
class _Numbers extends StatelessWidget {
  const _Numbers(this.numbers);
  final List<WeekNumber> numbers;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) => Wrap(
      runSpacing: 14,
      children: [
        for (final number in numbers)
          SizedBox(
            width: box.maxWidth / 2,
            child: Padding(
              padding: const EdgeInsets.only(right: 12),
              child: MergeSemantics(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(t('assistant.week.numbers.${number.key}'), style: context.smallMuted),
                    Text(
                      number.value,
                      style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: context.colors.highlighted, fontFeatures: tabular),
                    ),
                    if (number.aside case (:final kind, :final value))
                      Text(t('assistant.week.aside.${kind.name}', {'value': value}), style: context.smallMuted.copyWith(fontFeatures: tabular)),
                    if (number.before case final before?)
                      Text(t('assistant.week.before', {'value': before}), style: context.smallMuted.copyWith(fontFeatures: tabular)),
                  ],
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

/// One part of a week: the numbers the app counted, each next to the same number of the week before,
/// the days as a small chart where the days are known, and under them what the model wrote about it.
/// A part without a paragraph still has its numbers. Nothing is graded: sleep is hours next to what
/// is usual for the person, food stands next to their own target, and no colour says good or bad.
class WeekAreaCard extends StatefulWidget {
  const WeekAreaCard(this.area, {super.key, required this.facts, this.text});
  final WeekArea area;
  final WeekFacts facts;

  /// The paragraph of the model; null when it wrote none.
  final String? text;

  @override
  State<WeekAreaCard> createState() => _WeekAreaCardState();
}

class _WeekAreaCardState extends State<WeekAreaCard> {
  /// Which of the two numbers of food the bars show.
  bool _protein = false;

  /// A bar for each day, for the parts whose days are known.
  Widget? _bars(BuildContext context) {
    final WeekAreaCard(:facts, :area) = widget;
    final monday = facts.from;
    DayChart chart(List<num?> values, {required Color color, required String label, required String unit, int digits = 0, UsualHours? usual}) =>
        _dayBars(monday, values, color: color, label: label, unit: unit, digits: digits, usual: usual == null ? null : (low: usual.low, high: usual.high));
    if (area == WeekArea.nutrition) {
      if (facts.nutrition case final food?) {
        return chart(
          byDay(monday, food.days, date: (day) => day.date, value: (day) => _protein ? day.proteinG : day.kcal),
          color: context.colors.nutrition,
          label: t('assistant.week.charts.${_protein ? 'protein' : 'kcal'}'),
          unit: _protein ? 'g' : 'kcal',
        );
      }
    }
    if (area == WeekArea.sleep) {
      if (facts.sleep case final sleep?) {
        return chart(
          byDay(monday, sleep.nights, date: (night) => night.date, value: (night) => night.hours),
          color: context.colors.mind,
          label: t('assistant.week.charts.sleep'),
          unit: 'h',
          digits: 1,
          usual: sleep.usual,
        );
      }
    }
    if (area == WeekArea.movement) {
      if (facts.steps case final steps?) {
        return chart(
          byDay(monday, steps.days, date: (day) => day.date, value: (day) => day.steps),
          color: context.colors.strength,
          label: t('assistant.week.charts.steps'),
          unit: t('signals.steps.unit'),
        );
      }
    }
    return null;
  }

  /// What the chart needs said next to it to be read right.
  String? get _note {
    final WeekAreaCard(:facts, :area) = widget;
    return switch (area) {
      WeekArea.nutrition when facts.nutrition != null => t('assistant.week.notes.food'),
      WeekArea.sleep when facts.sleep != null => [t('assistant.week.notes.sleep'), if (facts.sleep!.usual != null) t('nights.usualNote')].join(' '),
      WeekArea.mood when facts.mood != null => t('mind.mood.note'),
      _ => null,
    };
  }

  @override
  Widget build(BuildContext context) {
    final WeekAreaCard(:facts, :area, :text) = widget;
    final numbers = weekNumbers(facts, area);
    final training = area == WeekArea.training ? facts.training : null;
    // One check-in is a number, not a chart.
    final moods = area == WeekArea.mood ? (facts.mood?.days ?? const <WeekMoodDay>[]) : const <WeekMoodDay>[];
    final bars = _bars(context);
    final name = t('assistant.week.areas.${area.wire}');
    return AppCard(
      label: name,
      child: Gaps(16, [
        Semantics(header: true, child: Text(name, style: context.strong)),
        if (numbers.isNotEmpty) _Numbers(numbers),
        if (area == WeekArea.habits)
          if (facts.habits case final habits? when habits.each.isNotEmpty) HabitDays(habits.each),
        if (training != null && training.sessions.isNotEmpty)
          Rows(gap: 8, [
            for (final session in training.sessions)
              MergeSemantics(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(session.name, style: context.body),
                    Text(
                      '${capitalised(weekdayDayMonth(session.date))} · ${t('training.setsAndVolume', {'sets': session.sets, 'volume': formatDecimal(session.volumeKg, 0)})}',
                      style: context.smallMuted.copyWith(fontFeatures: tabular),
                    ),
                  ],
                ),
              ),
          ]),
        if (training != null && training.muscles.isNotEmpty)
          Gaps(10, [
            Semantics(
              header: true,
              child: Text(
                t('assistant.week.muscles'),
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
              ),
            ),
            MuscleBars(training.muscles),
            Text(t('training.week.note'), style: context.smallMuted),
          ]),
        if (bars != null) ...[
          if (area == WeekArea.nutrition)
            Segments<bool>(
              value: _protein,
              options: {false: t('assistant.summary.tiles.kcal'), true: t('assistant.summary.tiles.protein')},
              onChanged: (protein) => setState(() => _protein = protein),
            ),
          bars,
        ],
        if (moods.length >= 2)
          LineChart(
            [
              ChartSeries(label: t('mind.mood.series'), color: context.colors.mind, points: [for (final day in moods) (date: day.date, value: day.mood)]),
            ],
            label: t('assistant.week.charts.mood'),
            unit: t('mind.mood.unit'),
            digits: 0,
            range: (1, 5),
            height: 170,
          ),
        if (_note case final note?) Text(note, style: context.smallMuted),
        if (text != null) ...[const Divider(), Text(text, style: context.body)],
      ]),
    );
  }
}

/// The phone and coding in a week, as one more part of its page: minutes a day next to what is usual
/// for the person and to the week before, what took the most time by the names the person knows it
/// under, the days as bars, and under them what the model wrote. Like the areas, every number is the
/// app's own count. These are measurements and nothing more: no grade, no aim, no limit, and no
/// colour that says good or bad. A week with one of the two goes by its name alone.
class WeekTimeCard extends StatefulWidget {
  const WeekTimeCard({super.key, required this.facts, this.text});
  final WeekFacts facts;

  /// The paragraph of the model; null when it wrote none.
  final String? text;

  @override
  State<WeekTimeCard> createState() => _WeekTimeCardState();
}

class _WeekTimeCardState extends State<WeekTimeCard> {
  /// Which of the two the bars show: one at a time, each with its own usual range.
  WeekHalf _picked = WeekHalf.screen;

  @override
  Widget build(BuildContext context) {
    final WeekTimeCard(:facts, :text) = widget;
    final time = facts.time;
    final halves = halvesOf(facts);
    if (time == null || halves.isEmpty) return const SizedBox.shrink();
    final half = halves.contains(_picked) ? _picked : halves.first;
    final coding = half == WeekHalf.coding;
    final usual = coding ? time.coding?.usual : time.screen?.usual;
    // The two go by one name, and one of them alone by its own.
    final name = halves.length == 1 ? t('assistant.week.halves.${halves.single.name}') : t('assistant.week.areas.time');
    final numbers = weekTimeNumbers(facts);
    // What took the most time, by the names the person knows it under.
    final named = [('apps', time.screen?.apps ?? const <WeekTimeName>[]), ('projects', time.coding?.projects ?? const <WeekTimeName>[])];
    final note = [
      t('assistant.week.notes.time'),
      if (time.screen != null) t('assistant.week.notes.screen'),
      if (time.coding?.focusMin != null) t('assistant.week.notes.focus', {'minutes': focusMin, 'seconds': glanceSec}),
      if (time.screen?.usual != null || time.coding?.usual != null) t('assistant.week.notes.usualDays'),
    ].join(' ');
    return AppCard(
      label: name,
      child: Gaps(16, [
        Semantics(header: true, child: Text(name, style: context.strong)),
        if (numbers.isNotEmpty) _Numbers(numbers),
        for (final (key, rows) in named)
          if (rows.isNotEmpty)
            Gaps(10, [
              Semantics(
                header: true,
                child: Text(
                  t('assistant.week.named.$key'),
                  style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
                ),
              ),
              Rows(gap: 8, [
                for (final row in rows)
                  MergeSemantics(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.baseline,
                      textBaseline: TextBaseline.alphabetic,
                      spacing: 12,
                      children: [
                        Expanded(child: Text(row.name, style: context.body)),
                        Text(formatMinutes(row.minutes), style: context.smallMuted.copyWith(fontFeatures: tabular)),
                      ],
                    ),
                  ),
              ]),
            ]),
        if (halves.length > 1)
          Segments<WeekHalf>(
            value: half,
            options: {for (final each in halves) each: t('assistant.week.halves.${each.name}')},
            onChanged: (picked) => setState(() => _picked = picked),
          ),
        _dayBars(
          facts.from,
          byDay(facts.from, time.days, date: (day) => day.date, value: (day) => coding ? day.codingMin : day.screenMin),
          // The phone belongs to no area, so its bars have the colour of no area.
          color: coding ? context.colors.organisation : context.colors.muted,
          label: t('assistant.week.charts.${half.name}'),
          unit: 'min',
          usual: usual == null ? null : (low: usual.low, high: usual.high),
        ),
        Text(note, style: context.smallMuted),
        if (text != null) ...[const Divider(), Text(text, style: context.body)],
      ]),
    );
  }
}

/// How full the hue is: the whole version, the smaller one, a part of it.
const _fill = {WeekDayMark.done: 1.0, WeekDayMark.minimal: 0.6, WeekDayMark.partial: 0.3};

/// The habits of a week, each day by day from Monday on. One hue for a habit, that of its area,
/// lighter for less; a day off, a planned break and a day without an entry are drawn without it.
/// Nothing here is red and nothing is called missed: a square says what was written down.
class HabitDays extends StatelessWidget {
  const HabitDays(this.habits, {super.key});
  final List<WeekHabit> habits;

  /// The words of a mark. A day the habit waited on without an entry is "no entry", as on the page of the habit.
  static String markText(WeekDayMark mark) =>
      mark == WeekDayMark.off ? t('assistant.week.habits.off') : t('habits.status.${mark == WeekDayMark.open ? 'none' : mark.wire}');

  /// [hue] is the colour of what was done; the legend has one of its own, because it stands for every habit.
  Widget _square(BuildContext context, WeekDayMark mark, Color hue, {double width = double.infinity, double height = 20}) {
    final c = context.colors;
    // A day the habit was not expected on has no square at all, only a dot that keeps its place.
    if (mark == WeekDayMark.off) {
      return SizedBox(
        width: width,
        height: height,
        child: Center(
          child: Container(
            width: 4,
            height: 4,
            decoration: BoxDecoration(color: c.accented, shape: BoxShape.circle),
          ),
        ),
      );
    }
    final fill = _fill[mark];
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: mark == WeekDayMark.skipped
            ? null
            : fill == null
            ? c.elevated
            : hue.withValues(alpha: fill),
        borderRadius: BorderRadius.circular(3),
        border: mark == WeekDayMark.skipped ? Border.all(color: c.accented, width: 1.5) : null,
      ),
    );
  }

  /// What a habit has on a weekday: a square that says what it is when touched. Nothing for a day the
  /// review does not reach, because the week was still going on.
  Widget _day(BuildContext context, WeekHabit habit, int day) {
    final mark = habit.days.elementAtOrNull(day - 1);
    if (mark == null) return const SizedBox(height: 20);
    final words = t('assistant.week.habits.day', {'day': weekdayLong(day), 'mark': markText(mark)});
    return Tooltip(
      message: words,
      triggerMode: TooltipTriggerMode.tap,
      excludeFromSemantics: true,
      child: Semantics(container: true, label: words, child: _square(context, mark, context.colors.area(habit.area))),
    );
  }

  @override
  Widget build(BuildContext context) {
    // Only what this week has: a legend of everything would be longer than the week. An entry over a
    // limit is drawn like a day without one, and named only on its own square.
    final there = {for (final habit in habits) ...habit.days};
    final legend = [
      for (final mark in const [WeekDayMark.done, WeekDayMark.minimal, WeekDayMark.partial, WeekDayMark.skipped, WeekDayMark.open, WeekDayMark.off])
        if (there.contains(mark)) mark,
    ];
    Widget week(List<Widget> days) => Row(spacing: 4, children: [for (final day in days) Expanded(child: day)]);
    return Gaps(12, [
      ExcludeSemantics(
        child: week([for (var day = 1; day <= 7; day++) Text(weekdayShort(day), style: context.tiny, textAlign: TextAlign.center)]),
      ),
      for (final habit in habits)
        Gaps(6, [
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            spacing: 12,
            children: [
              Expanded(child: Text(habit.name, style: context.body)),
              Text('${habit.kept} / ${habit.expected}', style: context.smallMuted.copyWith(fontFeatures: tabular)),
            ],
          ),
          week([for (var day = 1; day <= 7; day++) _day(context, habit, day)]),
        ]),
      Wrap(
        spacing: 16,
        runSpacing: 4,
        children: [
          for (final mark in legend)
            Row(
              mainAxisSize: MainAxisSize.min,
              spacing: 6,
              children: [
                _square(context, mark, context.colors.muted, width: 20, height: 12),
                Text(markText(mark), style: context.tiny),
              ],
            ),
        ],
      ),
    ]);
  }
}
