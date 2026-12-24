import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/basics.dart';
import '../../domain/habit_rule_text.dart';
import '../../domain/habit_rules.dart';
import '../../domain/habits.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';

/// One habit on the list of the day. The common case is one tap: the round button keeps the habit
/// (or takes that back). Amounts get plus and minus; everything else is behind the menu.
///
/// A habit kept by a rule says what the rule counted so far next to what it asks for. It can still
/// be ticked by hand, and what is ticked by hand has the last word.
class HabitRow extends ConsumerWidget {
  const HabitRow(this.item, {super.key, required this.hard, required this.onLog, required this.onClear});
  final TodayHabit item;

  /// A hard day: the tap records the minimal version, and the row shows what that is.
  final bool hard;
  final ValueChanged<HabitLogInput> onLog;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final TodayHabit(:habit, :log, :stats) = item;
    final kept = isKept(log?.status);
    final skipped = log?.status == HabitLogStatus.skipped;
    // The day is as the rule of the habit counted it: nothing was logged by hand.
    final automatic = log?.auto ?? false;
    // Kept by something recorded elsewhere (a workout, the hours of the phone), not by a tap here.
    final autoKept = automatic && kept;
    final byHand = log != null && !automatic;
    final ruled = habit.rule != null;
    // A habit that is kept by staying under something: it does not wait to be done.
    final atMost = isAtMost(kind: habit.kind, rule: habit.rule);
    final counted = habit.kind != HabitKind.boolean;
    // The amount so far: what was logged, or else what the rule counted.
    final value = log?.value ?? item.counted?.value ?? 0;
    final step = stepFor(habit.kind, habit.target);

    void toggle() {
      // There is no tap to take back: the workout or the check-in keeps it. The menu can still mark a day off.
      if (autoKept) return;
      if (byHand && (kept || skipped)) return onClear();
      onLog(tickOf(item, hard: hard));
    }

    void add(double amount) {
      final next = max(0.0, jsRound((value + amount) * 100) / 100);
      next == 0 && habit.kind != HabitKind.limit ? onClear() : onLog(HabitLogInput(status: null, value: next));
    }

    final subtitle = skipped
        ? t('habits.row.skipped')
        : autoKept
        ? t('habits.row.autoKept')
        : hard && habit.minimalLabel != null
        ? t('habits.row.minimal', {'label': habit.minimalLabel})
        : habit.cue;
    // What the rule counted, a line for each condition. Not next to a log by hand, which has the last word.
    final countedLines = byHand
        ? const <String>[]
        : [for (final words in todayWords(ref.watch(contentProvider).ruleTable, ruledOf(habit), item.counted)) wordsText(words, t)];
    // The count can still change, and the day is not settled yet either way.
    final running = countedLines.isNotEmpty && stillCounting(counted: item.counted, log: log);
    final goal = hard && habit.minimalTarget != null ? habit.minimalTarget : habit.target;
    // What a rule counted is said in its own words. A rule that has counted nothing yet has no number, which is not a zero.
    final amount = !counted || countedLines.isNotEmpty
        ? null
        : '${ruled && log == null ? '–' : formatDecimal(value)} / ${formatDecimal(goal)} ${habit.unit ?? ''}'.trim();
    final details = [?amount, ...countedLines, if (running) t('habits.rule.running'), ?subtitle].join(' · ');
    final streak = stats.streak < 2 ? null : t(stats.streakUnit == StreakUnit.weeks ? 'habits.streakWeeks' : 'habits.streakDays', {}, stats.streak);

    final toggleLabel = autoKept
        ? t('habits.row.autoKeptNamed', {'name': habit.name})
        : t(byHand && (kept || skipped) ? 'habits.row.undoNamed' : 'habits.row.keepNamed', {'name': habit.name});

    return Row(
      children: [
        RoundTick(
          on: kept,
          off: skipped,
          label: toggleLabel,
          enabled: !autoKept,
          // A habit with "at most" is being counted, not waiting to be done: its button is no empty circle to tick.
          counting: atMost,
          icon: skipped ? LucideIcons.moon : (log?.status == HabitLogStatus.minimal ? LucideIcons.feather : null),
          onTap: toggle,
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                spacing: 8,
                children: [
                  // The area is shown by a mark; the name stays in the colour of text.
                  Dot(c.area(habit.area), size: 8),
                  Expanded(
                    child: Text(
                      habit.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: context.strong.copyWith(
                        fontWeight: FontWeight.w500,
                        color: kept ? c.muted : null,
                        decoration: kept ? TextDecoration.lineThrough : null,
                        decorationColor: c.muted,
                      ),
                    ),
                  ),
                ],
              ),
              if (details.isNotEmpty)
                Text(
                  details,
                  style: context.smallMuted.copyWith(fontFeatures: tabular),
                  // A rule with three conditions has a line for each.
                  maxLines: countedLines.length > 1 ? 4 : 2,
                  overflow: TextOverflow.ellipsis,
                ),
              if (streak != null)
                Row(
                  spacing: 4,
                  children: [
                    Icon(LucideIcons.flame, size: 14, color: c.muted),
                    Flexible(child: Text(streak, style: context.smallMuted)),
                  ],
                ),
            ],
          ),
        ),
        // An amount a rule counts is not typed in. Once it is logged by hand, it can be changed by hand.
        if (counted && !skipped && (!ruled || byHand)) ...[
          IconBtn(LucideIcons.minus, label: t('habits.row.less', {'name': habit.name}), onPressed: value <= 0 ? null : () => add(-step)),
          IconBtn(LucideIcons.plus, label: t('habits.row.more', {'name': habit.name}), onPressed: () => add(step)),
        ],
        MoreMenu(label: t('habits.row.menu', {'name': habit.name}), [
          if (habit.minimalLabel != null || habit.minimalTarget != null)
            (label: t('habits.row.doMinimal'), icon: LucideIcons.feather, onTap: () => onLog(const HabitLogInput(status: HabitLogAction.minimal, value: null))),
          (label: t('habits.row.skip'), icon: LucideIcons.moon, onTap: () => onLog(const HabitLogInput(status: HabitLogAction.skipped, value: null))),
          if (byHand) (label: t('habits.row.undo'), icon: LucideIcons.undo2, onTap: onClear),
          (label: t('habits.row.details'), icon: LucideIcons.chartNoAxesColumn, onTap: () => context.push('/habits/${habit.id}')),
        ]),
      ],
    );
  }
}
