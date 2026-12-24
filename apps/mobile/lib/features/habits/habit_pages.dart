import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/content.dart';
import '../../domain/dates.dart';
import '../../domain/habit_rule_text.dart';
import '../../domain/habit_rules.dart';
import '../../domain/ids.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../today/today_store.dart';
import 'habit_form.dart';
import 'habit_text.dart';
import 'habits_data.dart';
import 'rule_choices.dart';
import 'rule_words.dart';

class HabitsPage extends ConsumerWidget {
  const HabitsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ways = Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        Btn(t('habits.fromLibrary'), icon: LucideIcons.library, look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/habits/library')),
        Btn(t('habits.own'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/habits/new')),
      ],
    );
    Widget row(Habit habit, {bool archived = false}) => LinkRow(
      title: habit.name,
      subtitle: archived ? null : [scheduleLabel(habit.schedule), ?habit.time, ?habit.cue].join(' · '),
      leading: archived ? null : Dot(context.colors.area(habit.area)),
      onTap: () => context.push('/habits/${habit.id}'),
    );
    return PageBody(
      title: t('habits.title'),
      description: t('habits.lead'),
      actions: [Btn(t('library.add'), icon: LucideIcons.plus, semanticLabel: t('habits.add'), small: true, onPressed: () => context.push('/habits/library'))],
      onRefresh: () => ref.refresh(habitsProvider.future),
      children: [
        Answer(
          ref.watch(habitsProvider),
          onRetry: () => ref.invalidate(habitsProvider),
          builder: (habits) {
            final active = habits.where((habit) => habit.archivedAt == null).toList();
            final archived = habits.where((habit) => habit.archivedAt != null).toList();
            return Gaps(16, [
              if (habits.isEmpty) AppCard(child: Text(t('habits.empty'), style: context.smallMuted)),
              if (active.isNotEmpty) AppCard(child: Rows([for (final habit in active) row(habit)], gap: 8)),
              if (archived.isNotEmpty)
                AppCard(
                  child: Gaps(12, [
                    Heading(t('habits.archived')),
                    Rows([for (final habit in archived) row(habit, archived: true)], gap: 8),
                  ]),
                ),
              ways,
            ]);
          },
        ),
      ],
    );
  }
}

/// Habits to start from, each with how it works in practice, what the research found, what it did not, and where to read it.
class HabitLibraryPage extends ConsumerStatefulWidget {
  const HabitLibraryPage({super.key});

  @override
  ConsumerState<HabitLibraryPage> createState() => _HabitLibraryPageState();
}

class _HabitLibraryPageState extends ConsumerState<HabitLibraryPage> {
  String? _activeTopic;

  String _templateMeta(HabitTemplate template) => [
    scheduleLabel(template.schedule),
    if (template.target != null && template.unit != null) '${formatDecimal(template.target)} ${template.unit}',
    areaName(template.area),
  ].join(' · ');

  @override
  Widget build(BuildContext context) {
    final content = ref.watch(contentProvider);
    final taken = {for (final habit in ref.watch(habitsProvider).valueOrNull ?? const <Habit>[]) habit.templateId};
    final visibleTopics = _activeTopic == null ? content.habitTopics : [_activeTopic!];
    final labelStyle = context.tiny.copyWith(fontWeight: FontWeight.w500, color: context.colors.muted);
    return PageBody(
      title: t('library.title'),
      description: t('library.lead'),
      actions: [
        Btn(t('habits.own'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => context.push('/habits/new')),
      ],
      children: [
        AppCard(
          child: Gaps(12, [
            Heading(t('library.howTitle')),
            Bullets([t('library.how1'), t('library.how2'), t('library.how3')]),
            Sources(content.formationSources),
          ]),
        ),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            Btn(
              t('library.allTopics'),
              small: true,
              look: _activeTopic == null ? Look.soft : Look.outline,
              tone: _activeTopic == null ? Tone.primary : Tone.neutral,
              onPressed: () => setState(() => _activeTopic = null),
            ),
            for (final topic in content.habitTopics)
              Btn(
                t('library.topics.$topic'),
                small: true,
                look: _activeTopic == topic ? Look.soft : Look.outline,
                tone: _activeTopic == topic ? Tone.primary : Tone.neutral,
                onPressed: () => setState(() => _activeTopic = _activeTopic == topic ? null : topic),
              ),
          ],
        ),
        for (final topic in visibleTopics)
          if (content.habitLibrary.where((template) => template.topic == topic).toList() case final templates when templates.isNotEmpty)
            Gaps(12, [
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Semantics(
                  header: true,
                  child: Text(
                    t('library.topics.$topic'),
                    style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
                  ),
                ),
              ),
              for (final template in templates)
                AppCard(
                  child: Gaps(8, [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      spacing: 12,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            spacing: 2,
                            children: [
                              Row(
                                spacing: 8,
                                children: [
                                  Dot(context.colors.area(template.area)),
                                  Expanded(
                                    child: Semantics(header: true, child: Text(template.name, style: context.strong)),
                                  ),
                                ],
                              ),
                              Text(_templateMeta(template), style: context.tiny),
                            ],
                          ),
                        ),
                        EvidenceBadge(template.evidence),
                      ],
                    ),
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        spacing: 4,
                        children: [
                          Text(t('library.whatItIs'), style: labelStyle),
                          Text(template.how, style: context.small),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        spacing: 4,
                        children: [
                          Text(t('library.research'), style: labelStyle),
                          Text(template.why, style: context.small),
                        ],
                      ),
                    ),
                    if (template.caveat != null) Text(template.caveat!, style: context.smallMuted),
                    Sources(template.sources),
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Wrap(
                        spacing: 12,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Btn(t('library.add'), icon: LucideIcons.plus, look: Look.soft, onPressed: () => context.push('/habits/new?template=${template.id}')),
                          if (taken.contains(template.id))
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              spacing: 4,
                              children: [
                                Icon(LucideIcons.check, size: 16, color: context.colors.muted),
                                Text(t('library.taken'), style: context.smallMuted),
                              ],
                            ),
                        ],
                      ),
                    ),
                  ]),
                ),
            ]),
        Text(t('library.verified', {'date': dayMonthYear(content.habitsVerifiedOn)}), style: context.smallMuted),
      ],
    );
  }
}

class NewHabitPage extends ConsumerStatefulWidget {
  const NewHabitPage({super.key, this.templateId});
  final String? templateId;

  @override
  ConsumerState<NewHabitPage> createState() => _NewHabitPageState();
}

class _NewHabitPageState extends ConsumerState<NewHabitPage> {
  // Chosen once for this form, so sending it twice (a double tap, a retry) still makes one habit.
  final _id = newId();
  bool _saving = false;

  Future<void> _save(HabitInput Function(LocalDate effectiveFrom) habit) async {
    setState(() => _saving = true);
    try {
      await saveHabit(ref, _id, habit);
      toast(t('habits.created'), icon: LucideIcons.check);
      if (mounted) context.go('/');
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final template = ref.read(contentProvider).habitLibrary.where((template) => template.id == widget.templateId).firstOrNull;
    final labelStyle = context.tiny.copyWith(fontWeight: FontWeight.w500, color: context.colors.muted);
    return PageBody(
      title: t('habits.newTitle'),
      description: t(template == null ? 'habits.newLead' : 'habits.newFromTemplate'),
      children: [
        if (template != null)
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 4,
              children: [
                Text(t('library.whatItIs'), style: labelStyle),
                Text(template.how, style: context.small),
              ],
            ),
          ),
        AppCard(
          child: HabitForm(template: template, submitLabel: t('habits.create'), loading: _saving, onSubmit: _save),
        ),
      ],
    );
  }
}

class HabitPage extends ConsumerStatefulWidget {
  const HabitPage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<HabitPage> createState() => _HabitPageState();
}

class _HabitPageState extends ConsumerState<HabitPage> {
  bool _editing = false;
  bool _saving = false;

  Future<void> _run(Future<void> Function() action, String doneKey) async {
    setState(() => _saving = true);
    try {
      await action();
      toast(t(doneKey), icon: LucideIcons.check);
      if (mounted) setState(() => _editing = false);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _archive(Habit habit, {required bool archived}) => _run(
    () => saveHabit(
      ref,
      habit.id,
      (from) => HabitInput(
        name: habit.name,
        kind: habit.kind,
        area: habit.area,
        unit: habit.unit,
        target: habit.target,
        minimalTarget: habit.minimalTarget,
        cue: habit.cue,
        minimalLabel: habit.minimalLabel,
        schedule: habit.schedule,
        templateId: habit.templateId,
        auto: habit.auto,
        // What keeps the habit goes with it into the archive and back.
        rule: habit.rule,
        time: habit.time,
        archived: archived,
        position: null,
        effectiveFrom: from,
      ),
    ),
    archived ? 'habits.archivedDone' : 'habits.restored',
  );

  Future<void> _delete(Habit habit) async {
    if (!await confirm(context, title: t('habits.deleteTitle', {'name': habit.name}), body: t('habits.deleteBody'), yes: t('habits.delete'))) return;
    await _run(() async {
      await removeHabit(ref, habit.id);
      if (mounted) context.pop();
    }, 'habits.deleted');
  }

  @override
  Widget build(BuildContext context) => PageBody(
    children: [
      Answer(
        ref.watch(habitHistoryProvider(widget.id)),
        onRetry: () => ref.invalidate(habitHistoryProvider(widget.id)),
        builder: (history) => _content(context, history),
      ),
    ],
  );

  Widget _content(BuildContext context, HabitHistory history) {
    final HabitHistory(:habit, :stats) = history;
    final template = ref.read(contentProvider).habitLibrary.where((template) => template.id == habit.templateId).firstOrNull;
    return Gaps(16, [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(header: true, child: Text(habit.name, style: context.title)),
          Text([scheduleLabel(habit.schedule), ?habit.time, ?habit.cue].join(' · '), style: context.smallMuted),
        ],
      ),
      if (habit.archivedAt != null) Notice(t('habits.archivedNote'), icon: LucideIcons.archive),
      AppCard(
        child: Gaps(16, [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: Figure(t('habits.consistency'), stats.consistency == null ? '–' : '${(stats.consistency! * 100).round()}%')),
              Expanded(
                child: Figure(
                  t('habits.streak'),
                  '${stats.streak}',
                  unit: t(stats.streakUnit == StreakUnit.weeks ? 'habits.unitWeeks' : 'habits.unitDays', {}, stats.streak),
                ),
              ),
              Expanded(child: Figure(t('habits.kept30'), '${stats.kept}', unit: '/ ${stats.expected}')),
            ],
          ),
          Text(t('habits.statsNote'), style: context.smallMuted),
        ]),
      ),
      if (habit.rule != null) _RuleCard(habit),
      AppCard(child: Gaps(16, [Heading(t('habits.last12Weeks')), _HistoryGrid(history)])),
      if (template != null)
        AppCard(
          child: Gaps(8, [
            Heading(t('habits.why'), trailing: EvidenceBadge(template.evidence)),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 4,
              children: [
                Text(
                  t('library.whatItIs'),
                  style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: context.colors.muted),
                ),
                Text(template.how, style: context.small),
              ],
            ),
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 4,
                children: [
                  Text(
                    t('library.research'),
                    style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: context.colors.muted),
                  ),
                  Text(template.why, style: context.small),
                ],
              ),
            ),
            if (template.caveat != null) Text(template.caveat!, style: context.smallMuted),
            Sources(template.sources),
          ]),
        ),
      AppCard(
        child: Gaps(16, [
          Heading(
            t('habits.settings'),
            hint: _editing ? t('habits.editNote') : null,
            trailing: _editing
                ? null
                : Btn(
                    t('habits.edit'),
                    icon: LucideIcons.pencil,
                    look: Look.outline,
                    tone: Tone.neutral,
                    small: true,
                    onPressed: () => setState(() => _editing = true),
                  ),
          ),
          if (_editing)
            HabitForm(
              habit: habit,
              submitLabel: t('common.save'),
              loading: _saving,
              onSubmit: (input) => _run(() => saveHabit(ref, habit.id, input), 'habits.saved'),
            )
          else
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (habit.archivedAt == null)
                  Btn(
                    t('habits.archive'),
                    icon: LucideIcons.archive,
                    look: Look.outline,
                    tone: Tone.neutral,
                    loading: _saving,
                    onPressed: () => _archive(habit, archived: true),
                  )
                else
                  Btn(
                    t('habits.restore'),
                    icon: LucideIcons.archiveRestore,
                    look: Look.outline,
                    tone: Tone.neutral,
                    loading: _saving,
                    onPressed: () => _archive(habit, archived: false),
                  ),
                Btn(t('habits.delete'), icon: LucideIcons.trash2, look: Look.ghost, tone: Tone.error, onPressed: () => _delete(habit)),
              ],
            ),
        ]),
      ),
    ]);
  }
}

/// The rule that keeps a habit, in words, and under it what the rule counted today so far.
class _RuleCard extends ConsumerStatefulWidget {
  const _RuleCard(this.habit);
  final Habit habit;

  @override
  ConsumerState<_RuleCard> createState() => _RuleCardState();
}

class _RuleCardState extends ConsumerState<_RuleCard> {
  @override
  void initState() {
    super.initState();
    // What the rule counted comes with the day. Not during the build: the copy on the phone may change what the screen watches at once.
    scheduleMicrotask(() {
      if (mounted && ref.read(todayProvider).day == null) unawaited(ref.read(todayProvider).load());
    });
  }

  @override
  Widget build(BuildContext context) {
    final habit = widget.habit;
    final table = ref.watch(contentProvider).ruleTable;
    // The names of the apps a condition is narrowed to: the rule says them instead of their ids.
    final named = habit.rule!.all.any((condition) => condition.only != null && table.sourceOf(condition.of)?.only == RuleOnly.apps);
    final apps = named ? appNamesOf(ref.watch(ruleChoicesProvider).valueOrNull ?? noRuleChoices) : const <String, String>{};
    // The habit on the list of today, which has what the rule counted so far.
    final item = ref.watch(todayProvider).day?.habits.where((item) => item.habit.id == habit.id).firstOrNull;
    // A line for each condition. Not next to a log by hand, which has the last word.
    final lines = item == null || (item.log != null && !item.log!.auto)
        ? const <String>[]
        : [for (final words in todayWords(table, ruledOf(habit), item.counted)) wordsText(words, t)];
    final running = item != null && lines.isNotEmpty && stillCounting(counted: item.counted, log: item.log);
    return AppCard(
      child: Gaps(12, [
        Heading(t('habits.rule.title')),
        RuleWords(ruledOf(habit), apps: apps),
        if (lines.isNotEmpty)
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 4,
            children: [
              Text([t('today.title'), if (running) t('habits.rule.running')].join(' · '), style: context.tiny.copyWith(fontWeight: FontWeight.w500)),
              for (final line in lines) Text(line, style: context.small.copyWith(fontFeatures: tabular)),
            ],
          ),
        Text(t('habits.rule.notes.byHand'), style: context.smallMuted),
      ]),
    );
  }
}

/// Twelve columns of seven days, Monday on top. One hue, lighter for less. A tap says what day it was.
class _HistoryGrid extends StatefulWidget {
  const _HistoryGrid(this.history);
  final HabitHistory history;

  @override
  State<_HistoryGrid> createState() => _HistoryGridState();
}

class _HistoryGridState extends State<_HistoryGrid> {
  LocalDate? _chosen;

  String _label(LocalDate date, HabitLogStatus? status) => '${capitalised(weekdayDayMonth(date))}: ${t('habits.status.${status?.wire ?? 'none'}')}';

  BoxDecoration _look(BuildContext context, HabitLogStatus? status, {bool before = false}) {
    final c = context.colors;
    final color = switch (status) {
      HabitLogStatus.done => c.primary,
      HabitLogStatus.minimal => c.primary.withValues(alpha: 0.6),
      HabitLogStatus.partial => c.primary.withValues(alpha: 0.25),
      HabitLogStatus.skipped => Colors.transparent,
      _ => c.elevated.withValues(alpha: before ? 0.4 : 1),
    };
    return BoxDecoration(
      color: color,
      borderRadius: BorderRadius.circular(3),
      border: status == HabitLogStatus.skipped ? Border.all(color: c.accented, width: 1.5) : null,
    );
  }

  @override
  Widget build(BuildContext context) {
    final HabitHistory(:from, :to, :habit, :logs) = widget.history;
    final statuses = {for (final log in logs) log.date: log.status};
    return Gaps(12, [
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 8,
        children: [
          Column(
            spacing: 4,
            children: [for (var day = 1; day <= 7; day++) SizedBox(height: 18, child: Text(weekdayShort(day), style: context.tiny.copyWith(height: 1.5)))],
          ),
          for (var week = 0; week < historyWeeks; week++)
            Expanded(
              child: Column(
                spacing: 4,
                children: [
                  for (var weekday = 0; weekday < 7; weekday++)
                    if (addDays(from, week * 7 + weekday) case final date)
                      if (date > to)
                        const SizedBox(height: 18)
                      else
                        Semantics(
                          container: true,
                          label: _label(date, statuses[date]),
                          child: GestureDetector(
                            behavior: HitTestBehavior.opaque,
                            onTap: () => setState(() => _chosen = date),
                            child: Container(height: 18, decoration: _look(context, statuses[date], before: date < habit.startDate)),
                          ),
                        ),
                ],
              ),
            ),
        ],
      ),
      if (_chosen case final date?) Text(_label(date, statuses[date]), style: context.small),
      Wrap(
        spacing: 16,
        runSpacing: 4,
        children: [
          for (final status in [HabitLogStatus.done, HabitLogStatus.minimal, HabitLogStatus.partial, HabitLogStatus.skipped, null])
            Row(
              mainAxisSize: MainAxisSize.min,
              spacing: 6,
              children: [
                Container(width: 12, height: 12, decoration: _look(context, status)),
                Text(t('habits.status.${status?.wire ?? 'none'}'), style: context.tiny),
              ],
            ),
        ],
      ),
    ]);
  }
}
