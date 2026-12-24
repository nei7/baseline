import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/habit_rule_text.dart';
import '../../i18n/texts.dart';

/// The rule of a habit in words: a sentence for each condition, and under them what has to be
/// known to read them right (the week, hours over midnight, when "at most" is said).
class RuleWords extends ConsumerWidget {
  const RuleWords(this.habit, {super.key, this.apps = const {}});
  final Ruled habit;

  /// The names of apps by their ids, for a condition narrowed to some of them.
  final Map<String, String> apps;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final lines = [for (final words in ruleWords(ref.watch(contentProvider).ruleTable, habit, apps)) wordsText(words, t)];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 6,
      children: [
        for (final line in lines) Text(line, style: context.small),
        if (lines.length > 1) Text(t('habits.rule.allMust'), style: context.smallMuted),
        for (final note in ruleNotes(kind: habit.kind, rule: habit.rule)) Text(t('habits.rule.notes.$note'), style: context.smallMuted),
      ],
    );
  }
}
