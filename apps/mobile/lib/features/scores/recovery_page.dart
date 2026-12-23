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
import '../../domain/scores.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/score_ring.dart';
import '../nights/nights_store.dart';
import '../nights/strap_store.dart';
import 'score_parts.dart';
import 'scores_store.dart';

/// The recovery of one day: where the night lies among the nights of the same person, as the server
/// worked it out, with the three parts it is made of and the days before. The formula is our own and
/// the page says so. A night that cannot be told this way says what is missing, and nothing else.
class RecoveryPage extends ConsumerStatefulWidget {
  const RecoveryPage({super.key});

  @override
  ConsumerState<RecoveryPage> createState() => _RecoveryPageState();
}

class _RecoveryPageState extends ConsumerState<RecoveryPage> with Reloading {
  /// null until the person chooses one: then it is the day of the last night, or today.
  LocalDate? _chosen;

  /// The day whose recovery could not be read.
  LocalDate? _failed;

  LocalDate get _today => ref.read(sessionProvider).today();
  LocalDate _dayOf(NightsStore nights) => _chosen ?? nights.nights.lastOrNull?.date ?? _today;

  @override
  Future<void> load() async {
    await ref.read(nightsProvider).load();
    if (mounted) await _loadDay();
  }

  /// The scores of the days that end on the chosen one.
  Future<void> _loadDay() async {
    final day = _dayOf(ref.read(nightsProvider));
    final there = await ref.read(scoresProvider).load(scoresFrom(day), day);
    // Another day was chosen meanwhile, and it has asked for its own.
    if (!mounted || day != _dayOf(ref.read(nightsProvider))) return;
    setState(() => _failed = there ? null : day);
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
    final nights = ref.watch(nightsProvider);
    final scores = ref.watch(scoresProvider);
    final day = _dayOf(nights);
    // The last day there can be anything of: a night may end after the day of the person has begun.
    final last = [_today, day, ?nights.nights.lastOrNull?.date].reduce((a, b) => a.compareTo(b) > 0 ? a : b);
    return PageBody(
      title: t('scores.recovery.title'),
      description: t('scores.recovery.lead'),
      onRefresh: _refresh,
      children: [
        if (!nights.loaded)
          Waiting(errorKey: nights.errorKey, onRetry: load)
        else if (nights.nights.isEmpty && _chosen == null)
          Empty(
            t('scores.recovery.emptyTitle'),
            icon: LucideIcons.heartPulse,
            body: t('scores.recovery.emptyBody'),
            action: Btn(t('nav.settings'), look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/settings')),
          )
        else ...[
          Row(
            children: [
              IconBtn(LucideIcons.chevronLeft, label: t('scores.recovery.previous'), onPressed: () => _goTo(addDays(day, -1))),
              Expanded(
                child: DateBox(label: t('scores.recovery.goTo'), value: day, last: last, onChanged: (date) => _goTo(date!)),
              ),
              IconBtn(LucideIcons.chevronRight, label: t('scores.recovery.next'), onPressed: day.compareTo(last) >= 0 ? null : () => _goTo(addDays(day, 1))),
            ],
          ),
          _one(scores, nights, day),
          if (scoreBars(scores.daysTo(day), ScoreKind.recovery, scoresFrom(day), day).isNotEmpty)
            AppCard(
              child: Gaps(12, [
                Heading(t('scores.recovery.days.title')),
                ScoreBars(
                  scores.daysTo(day),
                  kind: ScoreKind.recovery,
                  to: day,
                  name: t('scores.recovery.title'),
                  label: t('scores.recovery.days.label', {'n': scoreDays}),
                ),
              ]),
            ),
          _evidence(),
        ],
      ],
    );
  }

  Widget _one(ScoresStore scores, NightsStore nights, LocalDate day) {
    final c = context.colors;
    final title = capitalised(weekdayDayMonth(day, today: _today));
    // A server from before there were scores is not asked, and has nothing to say.
    if (_failed == day || scores.knowsScores == false) return AppCard(child: Heading(title, hint: t('scores.recovery.failed')));
    if (!scores.answered(day)) return AppCard(child: Gaps(12, [Heading(title), const Waiting()]));

    final found = scores.dayOf(day);
    final recovery = found?.recovery;
    final tracker = found?.sleep?.tracker;
    final heading = Heading(title, hint: tracker == null ? null : nights.nameOf(tracker));
    if (found?.sleep == null) return AppCard(child: Gaps(8, [heading, Text(t('scores.recovery.missing.noNight'), style: context.smallMuted)]));
    if (recovery == null) {
      final missing = found!.recoveryMissing;
      return AppCard(
        child: Gaps(8, [
          heading,
          Text(
            t('scores.recovery.missing.title'),
            style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
          ),
          if (missing.contains(RecoveryMissing.hrv)) Text(t('scores.recovery.missing.hrv'), style: context.small),
          if (missing.contains(RecoveryMissing.resting)) Text(t('scores.recovery.missing.resting'), style: context.small),
          if (missing.contains(RecoveryMissing.nights))
            Text(t('scores.recovery.missing.nights', {'needed': usualMinNights, 'n': found.recoveryNights}), style: context.small),
        ]),
      );
    }

    String hrv(double value) => formatDecimal(value, nightDigits(NightNumber.hrv));
    String beats(double value) => formatDecimal(value, nightDigits(NightNumber.restingHr));
    return AppCard(
      child: Gaps(14, [
        heading,
        Center(
          child: ScoreRing(
            name: t('scores.recovery.title'),
            value: recovery.score,
            most: 100,
            band: levelWord('recovery', recovery.band),
            color: c.level(recovery.band),
            size: 104,
            named: false,
          ),
        ),
        Text(t('scores.recovery.partsLead'), style: context.smallMuted),
        ScorePart(
          t('scores.recovery.parts.hrv'),
          recovery.hrv,
          note: t('scores.recovery.hrvNote', {'value': hrv(recovery.hrvMs), 'low': hrv(recovery.usualHrv.low), 'high': hrv(recovery.usualHrv.high)}),
        ),
        ScorePart(
          t('scores.recovery.parts.resting'),
          recovery.resting,
          note: t('scores.recovery.restingNote', {
            'value': beats(recovery.restingHr),
            'low': beats(recovery.usualResting.low),
            'high': beats(recovery.usualResting.high),
          }),
        ),
        ScorePart(t('scores.recovery.parts.sleep'), recovery.sleep, note: t('scores.recovery.sleepNote', {'score': recovery.sleep})),
        Text(t('scores.recovery.nights', {'n': recovery.nights}), style: context.smallMuted),
      ]),
    );
  }

  Widget _evidence() => AppCard(
    child: Fold(
      t('scores.recovery.evidence.title'),
      child: Gaps(8, [
        for (final part in ['own', 'self', 'oneNight', 'training', 'validated']) Text(t('scores.recovery.evidence.$part'), style: context.smallMuted),
        Sources(ref.watch(contentProvider).scoreSources['recovery'] ?? const []),
      ]),
    ),
  );
}

/// The way to the page about recovery, among the ways to sleep and to the pulse. A server from
/// before there were scores has no such page, and then there is no way to it either.
class RecoveryEntryCard extends ConsumerWidget {
  const RecoveryEntryCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scores = ref.watch(scoresProvider);
    if (scores.knowsScores != true) return const SizedBox.shrink();
    final recovery = scores.dayOf(ref.watch(sessionProvider).today())?.recovery;
    return AppCard(
      child: Heading(
        t('scores.recovery.title'),
        hint: recovery == null
            ? t('scores.recovery.about')
            : '${t('scores.outOf', {'value': recovery.score, 'most': 100})}, ${levelWord('recovery', recovery.band)}',
        trailing: Btn(
          t('scores.recovery.open'),
          semanticLabel: t('scores.recovery.openLabel'),
          look: Look.outline,
          tone: Tone.neutral,
          onPressed: () => context.push('/mind/recovery'),
        ),
      ),
    );
  }
}
