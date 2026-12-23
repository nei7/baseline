import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/nights.dart';
import '../../domain/scores.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../../widgets/score_ring.dart';
import 'score_parts.dart';
import 'scores_store.dart';

/// The sleep score of the night on the screen: the number as the server worked it out, the three
/// parts it is made of, what the hours are measured against, and the nights before. The formula is
/// our own, and the card says so before anything else. Without a score there is no card: a night of
/// a tracker that does not count on its day has none, and neither has a server from before there
/// were scores.
class SleepScoreCard extends ConsumerWidget {
  const SleepScoreCard(this.night, {super.key});
  final Night night;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.watch(scoresProvider);
    final score = store.dayOf(night.date)?.sleep;
    // The score is of the night that counts on that day, which may be another tracker's.
    if (score == null || score.tracker != night.tracker) return const SizedBox.shrink();
    final c = context.colors;
    final title = t('scores.sleep.title');
    final share = nightValue(night, NightNumber.share);
    final ownAim = score.needFrom == SleepNeedFrom.aim;
    return AppCard(
      child: Gaps(14, [
        Heading(title, hint: t('scores.sleep.lead')),
        Center(
          child: ScoreRing(
            name: title,
            value: score.score,
            most: 100,
            band: levelWord('sleep', score.band),
            color: c.level(score.band),
            size: 104,
            named: false,
          ),
        ),
        ScorePart(
          t('scores.sleep.parts.hours'),
          score.hours,
          note: t('scores.sleep.hoursNote', {'asleep': formatMinutes(score.asleepMin), 'need': formatMinutes(score.needMin)}),
        ),
        ScorePart(
          t('scores.sleep.parts.regular'),
          score.regular,
          note: score.regular == null ? t('scores.sleep.regularLater', {'n': regularMinNights}) : t('scores.sleep.regularNote'),
        ),
        ScorePart(
          t('scores.sleep.parts.steady'),
          score.steady,
          note: share == null ? '' : t('scores.sleep.steadyNote', {'share': nightText(NightNumber.share, share)}),
        ),
        Text(ownAim ? t('scores.sleep.needAim', {'hours': formatMinutes(score.needMin)}) : t('scores.sleep.needDefault'), style: context.small),
        // The aims are set next to the goals. A server without aims has nowhere to set one.
        if (!ownAim && store.knowsAims != false)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(t('scores.sleep.setAim'), look: Look.link, tone: Tone.neutral, small: true, onPressed: () => context.push('/progress')),
          ),
        const Divider(),
        Text(
          t('scores.sleep.days.title'),
          style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
        ),
        ScoreBars(store.daysTo(night.date), kind: ScoreKind.sleep, to: night.date, name: title, label: t('scores.sleep.days.label', {'n': scoreDays})),
        const Divider(),
        Fold(
          t('scores.sleep.evidence.title'),
          child: Gaps(8, [
            for (final part in ['own', 'hours', 'regular', 'steady', 'stages', 'words']) Text(t('scores.sleep.evidence.$part'), style: context.smallMuted),
            Sources(ref.watch(contentProvider).scoreSources['sleep'] ?? const []),
          ]),
        ),
      ]),
    );
  }
}
