import 'dart:math';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/basics.dart';
import '../../domain/habits.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';

/// One habit on the list of the day. The common case is one tap: the round button keeps the habit
/// (or takes that back). Amounts get plus and minus; everything else is behind the menu.
class HabitRow extends StatelessWidget {
  const HabitRow(this.item, {super.key, required this.hard, required this.onLog, required this.onClear});
  final TodayHabit item;

  /// A hard day: the tap records the minimal version, and the row shows what that is.
  final bool hard;
  final ValueChanged<HabitLogInput> onLog;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final TodayHabit(:habit, :log, :stats) = item;
    final kept = isKept(log?.status);
    final skipped = log?.status == HabitLogStatus.skipped;
    // Kept by something recorded elsewhere (a workout, the sleep in the check-in), not by a tap here.
    final automatic = log?.auto ?? false;
    final counted = habit.kind != HabitKind.boolean;
    final value = log?.value ?? 0;
    final step = stepFor(habit.kind, habit.target);

    void toggle() {
      // There is no tap to take back: the workout or the check-in keeps it. The menu can still mark a day off.
      if (automatic) return;
      if (kept || skipped) return onClear();
      // A limit is kept by confirming the count so far; the others by reaching the target.
      if (habit.kind == HabitKind.limit) return onLog(HabitLogInput(status: null, value: value));
      onLog(HabitLogInput(status: hard ? HabitLogAction.minimal : HabitLogAction.done, value: null));
    }

    void add(double amount) {
      final next = max(0.0, jsRound((value + amount) * 100) / 100);
      next == 0 && habit.kind != HabitKind.limit ? onClear() : onLog(HabitLogInput(status: null, value: next));
    }

    final subtitle = skipped
        ? t('habits.row.skipped')
        : automatic
        ? t('habits.row.autoKept')
        : hard && habit.minimalLabel != null
        ? t('habits.row.minimal', {'label': habit.minimalLabel})
        : habit.cue;
    final goal = hard && habit.minimalTarget != null ? habit.minimalTarget : habit.target;
    final details = [if (counted) '${formatDecimal(value)} / ${formatDecimal(goal)} ${habit.unit ?? ''}'.trim(), ?subtitle].join(' · ');
    final streak = stats.streak < 2 ? null : t(stats.streakUnit == StreakUnit.weeks ? 'habits.streakWeeks' : 'habits.streakDays', {}, stats.streak);

    final toggleLabel = automatic
        ? t('habits.row.autoKeptNamed', {'name': habit.name})
        : t(kept || skipped ? 'habits.row.undoNamed' : 'habits.row.keepNamed', {'name': habit.name});

    return Row(
      children: [
        Semantics(
          container: true,
          label: toggleLabel,
          button: true,
          toggled: kept,
          enabled: !automatic,
          child: Material(
            color: kept ? c.primary : (skipped ? c.elevated : Colors.transparent),
            shape: CircleBorder(side: BorderSide(width: 2, color: kept ? c.primary : (skipped ? c.border : c.accented))),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: toggle,
              child: SizedBox.square(
                dimension: 44,
                child: kept || skipped
                    ? Icon(
                        skipped
                            ? LucideIcons.moon
                            : log?.status == HabitLogStatus.minimal
                            ? LucideIcons.feather
                            : LucideIcons.check,
                        size: 20,
                        color: kept ? c.onPrimary : c.muted,
                      )
                    : null,
              ),
            ),
          ),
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
                  maxLines: 2,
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
        if (counted && !skipped) ...[
          IconBtn(LucideIcons.minus, label: t('habits.row.less', {'name': habit.name}), onPressed: value <= 0 ? null : () => add(-step)),
          IconBtn(LucideIcons.plus, label: t('habits.row.more', {'name': habit.name}), onPressed: () => add(step)),
        ],
        MoreMenu(label: t('habits.row.menu', {'name': habit.name}), [
          if (habit.minimalLabel != null || habit.minimalTarget != null)
            (label: t('habits.row.doMinimal'), icon: LucideIcons.feather, onTap: () => onLog(const HabitLogInput(status: HabitLogAction.minimal, value: null))),
          (label: t('habits.row.skip'), icon: LucideIcons.moon, onTap: () => onLog(const HabitLogInput(status: HabitLogAction.skipped, value: null))),
          if (log != null && !automatic) (label: t('habits.row.undo'), icon: LucideIcons.undo2, onTap: onClear),
          (label: t('habits.row.details'), icon: LucideIcons.chartNoAxesColumn, onTap: () => context.push('/habits/${habit.id}')),
        ]),
      ],
    );
  }
}
