import 'dart:async';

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
import '../../domain/signals.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/day_chart.dart';
import '../../widgets/inputs.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/more.dart';
import 'load_card.dart';
import 'nights_card.dart';
import 'nights_store.dart';
import 'signals_store.dart';
import 'strap_card.dart';
import 'strap_store.dart';

/// The pulse and the steps of one day, each piece of it from one device, the load worked out from that
/// pulse, and the steps of the last weeks. When the body was stirred up is shown next to the stress the
/// person gave themselves, and never as a score: no device can tell nerves from joy or coffee.
class SignalsPage extends ConsumerStatefulWidget {
  const SignalsPage({super.key});

  @override
  ConsumerState<SignalsPage> createState() => _SignalsPageState();
}

class _SignalsPageState extends ConsumerState<SignalsPage> with Reloading {
  /// null until the person chooses one: then it is today, or the last day something was counted on.
  LocalDate? _chosen;

  /// The day whose pulse could not be read, and the one whose load could not.
  LocalDate? _failed;
  LocalDate? _loadFailed;

  LocalDate get _today => ref.read(sessionProvider).today();
  LocalDate _dayOf(SignalsStore store) => _chosen ?? store.steps.lastOrNull?.date ?? _today;

  @override
  Future<void> load() async {
    await (ref.read(signalsProvider).load(), ref.read(nightsProvider).load()).wait;
    if (mounted) await _loadDay();
  }

  /// The pulse of the chosen day and its load, each of which may fail by itself.
  Future<void> _loadDay() async {
    final store = ref.read(signalsProvider);
    final day = _dayOf(store);
    final (heartThere, loadThere) = await (store.loadHeart(day), store.loadLoad(day)).wait;
    // Another day was chosen meanwhile, and it has asked for its own.
    if (!mounted || day != _dayOf(store)) return;
    setState(() {
      _failed = heartThere ? null : day;
      _loadFailed = loadThere ? null : day;
    });
  }

  void _goTo(LocalDate day) {
    setState(() => _chosen = day);
    unawaited(_loadDay());
  }

  /// Pulled down by the person, who wants what is new in the strap too.
  Future<void> _refresh() async {
    await ref.read(strapProvider).visit(asked: true);
    if (mounted) await load();
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(signalsProvider);
    final nights = ref.watch(nightsProvider);
    final strap = ref.watch(strapProvider);
    final trackers = nights.trackers;
    final some = trackers.any((tracker) => tracker.measures.any((signal) => signal != Signal.sleep));
    final day = _dayOf(store);
    return PageBody(
      title: t('signals.title'),
      description: t('signals.lead'),
      onRefresh: _refresh,
      children: [
        if (strap.strap != null && strap.hasNews) const StrapNews(),
        if (store.unreadable) Unreadable(onRetry: load),
        if (!store.loaded || (!nights.loaded && trackers.isEmpty))
          Waiting(errorKey: store.errorKey ?? nights.errorKey, onRetry: load)
        else if (!some)
          Empty(
            t('signals.emptyTitle'),
            icon: LucideIcons.heartPulse,
            body: t('signals.emptyBody'),
            action: Btn(t('nav.settings'), look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/settings')),
          )
        else ...[
          Row(
            children: [
              IconBtn(LucideIcons.chevronLeft, label: t('signals.previous'), onPressed: () => _goTo(addDays(day, -1))),
              Expanded(
                child: DateBox(label: t('signals.goTo'), value: day, last: _today.compareTo(day) < 0 ? day : _today, onChanged: (date) => _goTo(date!)),
              ),
              IconBtn(LucideIcons.chevronRight, label: t('signals.next'), onPressed: day.compareTo(_today) >= 0 ? null : () => _goTo(addDays(day, 1))),
            ],
          ),
          _heart(store, trackers, day),
          // Before the server has said anything about the load, only that it could not be asked.
          if (store.knowsLoad ?? _loadFailed == day) LoadCard(date: day, report: store.loads[day], failed: _loadFailed == day),
          _steps(store, trackers, day),
          _weeks(store, nights),
          _evidence(),
        ],
      ],
    );
  }

  Widget _heart(SignalsStore store, List<Tracker> trackers, LocalDate day) {
    final heart = store.hearts[day];
    final title = t('signals.heart.title');
    if (heart == null) {
      return AppCard(child: Gaps(12, [Heading(title, hint: _failed == day ? t('signals.heart.failed') : null), if (_failed != day) const Waiting()]));
    }
    final HeartDay(:average, :highest, :usual, :aroused) = heart;
    if (average == null) return AppCard(child: Heading(title, hint: t('signals.heart.empty')));
    final stress = store.stressOn(day);
    // Only the strap the phone reads says when the body was still.
    final tellsStill = heart.usualDays > 0 || heart.trackers.nonNulls.any(countedHere);
    return AppCard(
      child: Gaps(12, [
        Heading(title, hint: namesOf(trackers, heart.trackers).join(', ')),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: Figure(t('signals.heart.average'), '$average/min')),
            Expanded(child: Figure(t('signals.heart.highest'), '$highest/min')),
            if (usual != null) Expanded(child: Figure(t('signals.heart.usual'), '${usual.low.round()}–${usual.high.round()}/min')),
          ],
        ),
        DayChart(
          heart.beats,
          every: pieceMin.toDouble(),
          mark: DayMark.line,
          color: context.colors.mind,
          label: '$title, ${dayMonthYear(day)}',
          unit: t('signals.heart.unit'),
          tableEvery: 60 ~/ pieceMin,
          tickEvery: 360,
          timeText: minuteText,
          band: usual == null ? null : (low: usual.low, high: usual.high),
          bandLabel: t('signals.heart.usual'),
          spans: [for (final ArousedStretch(:fromMin, :toMin) in aroused) (from: fromMin, to: toMin)],
          spansLabel: t('signals.arousal.title'),
        ),
        const Divider(),
        Text(t('signals.arousal.title'), style: context.strong),
        if (aroused.isNotEmpty)
          Text(
            [for (final ArousedStretch(:fromMin, :toMin) in aroused) '${minuteText(fromMin)}–${minuteText(toMin)}'].join(', '),
            style: context.small.copyWith(fontFeatures: tabular),
          )
        else
          Text(
            usual != null
                ? t('signals.arousal.none')
                : tellsStill
                ? t('signals.arousal.later', {'n': usualMinNights})
                : t('signals.arousal.cannot'),
            style: context.smallMuted,
          ),
        if (stress != null) Text(t('signals.arousal.stress', {'n': stress}), style: context.small),
        if (usual != null) Text(t('signals.arousal.what'), style: context.smallMuted),
      ]),
    );
  }

  Widget _steps(SignalsStore store, List<Tracker> trackers, LocalDate day) {
    final steps = store.stepsOn(day);
    final title = t('signals.steps.title');
    if (steps == null) return AppCard(child: Heading(title, hint: t('signals.steps.empty')));
    return AppCard(
      child: Gaps(12, [
        Heading(title, hint: namesOf(trackers, steps.trackers).join(', ')),
        Text(formatDecimal(steps.total, 0), style: context.title.copyWith(fontFeatures: tabular)),
        DayChart(
          steps.steps,
          every: 60,
          mark: DayMark.bars,
          color: context.colors.strength,
          label: '${t('signals.steps.hours')}, ${dayMonthYear(day)}',
          unit: t('signals.steps.unit'),
          tickEvery: 360,
          timeText: minuteText,
        ),
      ]),
    );
  }

  Widget _weeks(SignalsStore store, NightsStore nights) {
    // Without today: a day that is not over would pass for one with hardly a step.
    final whole = [
      for (final day in store.steps)
        if (day.date.compareTo(_today) < 0) day,
    ];
    final lines = stepLines(whole, nights.trackers);
    final enough = whole.length >= 2;
    return AppCard(
      child: Gaps(12, [
        Heading(t('signals.steps.weeks')),
        if (enough)
          LineChart(
            [
              for (final (index, (:tracker, :points)) in lines.indexed)
                ChartSeries(
                  label: lines.length == 1 ? t('signals.steps.title') : nights.nameOf(tracker),
                  color: context.colors.strength,
                  dashed: index > 0,
                  points: points,
                ),
            ],
            label: t('signals.steps.weeks'),
            unit: t('signals.steps.unit'),
            digits: 0,
          ),
        Text(
          enough ? [t('signals.steps.whole'), if (lines.length > 1) t('signals.steps.severalLines')].join(' ') : t('signals.steps.weeksEmpty'),
          style: context.smallMuted,
        ),
      ]),
    );
  }

  Widget _evidence() {
    final content = ref.watch(contentProvider);
    return AppCard(
      child: Fold(
        t('nights.evidence.title'),
        child: Gaps(8, [
          for (final part in ['one', 'usual', 'stress', 'laboratory', 'wrist', 'steps']) Text(t('signals.evidence.$part'), style: context.smallMuted),
          Sources([
            for (final key in ['siepe2025', 'vanDeVen2025', 'moghaddam2026', 'nunan2010']) content.source(key),
          ]),
        ]),
      ),
    );
  }
}

/// The steps of today on the first screen, when something counts them. There is no goal, and nothing is
/// said about how many there are.
class StepsTodayCard extends ConsumerWidget {
  const StepsTodayCard(this.date, {super.key});
  final LocalDate date;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final steps = ref.watch(signalsProvider).stepsOn(date);
    if (steps == null) return const SizedBox.shrink();
    final trackers = ref.watch(nightsProvider).trackers;
    final from = namesOf(trackers, steps.trackers).join(', ');
    // Today is not over, so it matters up to when they are counted.
    final asOf = ([
      for (final tracker in trackers)
        if (steps.trackers.contains(tracker.id)) ?tracker.syncedAt,
    ]..sort()).lastOrNull;
    return AppCard(
      child: Heading(
        '${t('signals.steps.title')}: ${formatDecimal(steps.total, 0)}',
        hint: [
          if (from.isNotEmpty) from,
          if (asOf != null) t('signals.asOf', {'when': momentText(asOf, ref.watch(sessionProvider).timeZone)}),
        ].join('\n'),
        trailing: Btn(
          t('signals.open'),
          semanticLabel: t('signals.openLabel'),
          look: Look.outline,
          tone: Tone.neutral,
          onPressed: () => context.push('/mind/signals'),
        ),
      ),
    );
  }
}
