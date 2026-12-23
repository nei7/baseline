import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../scores/scores_store.dart';
import 'aims_card.dart';
import 'goals_card.dart';
import 'level_card.dart';
import 'year_map.dart';

/// The level, the challenges of the week, the aims of the person, goals, the year and achievements.
/// Needs a connection.
class ProgressPage extends ConsumerStatefulWidget {
  const ProgressPage({super.key});

  @override
  ConsumerState<ProgressPage> createState() => _ProgressPageState();
}

class _ProgressPageState extends ConsumerState<ProgressPage> with Reloading {
  ProgressOverview? _overview;
  String? _errorKey;

  @override
  Future<void> load() async {
    String? errorKey;
    try {
      // What was just done on this phone counts too.
      await ref.read(outboxProvider).flush();
      if (!mounted) return;
      // The aims first: reading them is when the server settles their points, which the overview counts.
      await ref.read(scoresProvider).loadAims();
      if (!mounted) return;
      _overview = await ref.read(apiProvider).getProgressOverview(date: ref.read(sessionProvider).today());
    } on Object catch (error) {
      errorKey = problemMessageKey(error);
    }
    if (mounted) setState(() => _errorKey = errorKey);
  }

  @override
  Widget build(BuildContext context) {
    final overview = _overview;
    return PageBody(
      title: t('progress.title'),
      description: t('progress.lead'),
      onRefresh: load,
      children: [
        if (overview == null)
          Waiting(errorKey: _errorKey, onRetry: load)
        else ...[
          LevelCard(overview.progress),
          if (overview.challenges.isNotEmpty)
            AppCard(
              child: Gaps(16, [
                Heading(t('progress.challenges.title'), hint: t('progress.challenges.lead')),
                for (final challenge in overview.challenges) _ChallengeRow(challenge),
              ]),
            ),
          AimsCard(onChanged: () => unawaited(load())),
          GoalsCard(overview.goals, onChanged: () => unawaited(load())),
          AppCard(child: Gaps(12, [Heading(t('progress.year.title')), YearMap(overview.days, today: ref.watch(sessionProvider).today())])),
          AppCard(child: Gaps(16, [Heading(t('progress.achievements.title')), for (final achievement in overview.achievements) _AchievementRow(achievement)])),
        ],
      ],
    );
  }
}

/// One not reached simply ends with the week; nothing says it was missed.
class _ChallengeRow extends StatelessWidget {
  const _ChallengeRow(this.challenge);
  final Challenge challenge;

  @override
  Widget build(BuildContext context) {
    final name = t('progress.challenges.kinds.${challenge.key.wire}', {}, challenge.target);
    final count = '${challenge.done} / ${challenge.target}';
    return Gaps(8, [
      ExcludeSemantics(
        child: Row(
          spacing: 8,
          children: [
            Expanded(child: Text(name, style: context.body)),
            if (challenge.done >= challenge.target) Icon(LucideIcons.check, size: 16, color: context.colors.primary),
            Text(count, style: context.smallMuted.copyWith(fontFeatures: tabular)),
          ],
        ),
      ),
      Meter(min(1, challenge.done / challenge.target), color: context.colors.area(challenge.area), label: name, valueLabel: count),
    ]);
  }
}

IconData _iconOf(AchievementKey key) => switch (key) {
  AchievementKey.activeDays => LucideIcons.calendarDays,
  AchievementKey.comeback => LucideIcons.undo2,
  AchievementKey.workouts => LucideIcons.dumbbell,
  AchievementKey.foodDays => LucideIcons.utensils,
  AchievementKey.checkins => LucideIcons.smile,
  AchievementKey.journalDays => LucideIcons.notebookPen,
  AchievementKey.habitDays => LucideIcons.repeat,
  AchievementKey.tasks => LucideIcons.listChecks,
};

/// What has been reached, when, and how far the next step is.
class _AchievementRow extends StatelessWidget {
  const _AchievementRow(this.achievement);
  final Achievement achievement;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final last = achievement.tiers.where((tier) => tier.reachedOn != null).lastOrNull;
    final next = achievement.tiers.where((tier) => tier.reachedOn == null).firstOrNull;
    final key = achievement.key.wire;
    return MergeSemantics(
      child: Row(
        spacing: 12,
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(color: last == null ? c.elevated : c.primary, shape: BoxShape.circle),
            child: Icon(_iconOf(achievement.key), size: 20, color: last == null ? c.dimmed : c.onPrimary),
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t('progress.achievements.names.$key'), style: context.strong),
                if (last != null) Text('${t('progress.achievements.counts.$key', {}, last.count)} · ${dayMonthYear(last.reachedOn!)}', style: context.small),
                if (next != null) Text(t('progress.achievements.next', {'value': achievement.value, 'count': next.count}), style: context.smallMuted),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
