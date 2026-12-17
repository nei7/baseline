import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../domain/planner.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../today/sync_notice.dart';
import 'plan_form.dart';
import 'plan_item_row.dart';
import 'planner_store.dart';

/// How far ahead "the days to come" look.
const _upcomingDays = 60;

enum _View { today, upcoming, inbox, done }

/// The plan as lists: today, the days to come, tasks without a day, and what was done lately.
class PlanPage extends ConsumerStatefulWidget {
  const PlanPage({super.key});

  @override
  ConsumerState<PlanPage> createState() => _PlanPageState();
}

class _PlanPageState extends ConsumerState<PlanPage> with Reloading {
  _View _view = _View.today;

  @override
  Future<void> load() => ref.read(plannerProvider).load();

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(plannerProvider);
    final now = store.currentDate;
    final inbox = inboxTasks(store.known);
    return PageBody(
      title: t('plan.title'),
      description: t('plan.lead'),
      actions: [
        Btn(
          t('plan.calendar.title'),
          icon: LucideIcons.calendarDays,
          look: Look.outline,
          tone: Tone.neutral,
          small: true,
          onPressed: () => context.push('/plan/calendar'),
        ),
      ],
      onRefresh: load,
      children: [
        const SyncNotice(),
        QuickTask(date: _view == _View.inbox ? null : now, placeholder: t(_view == _View.inbox ? 'plan.quick.inbox' : 'plan.quick.today')),
        Segments(
          value: _view,
          options: {
            for (final view in _View.values)
              view: view == _View.inbox && inbox.isNotEmpty ? t('plan.views.inboxCount', {'n': inbox.length}) : t('plan.views.${view.name}'),
          },
          onChanged: (view) => setState(() => _view = view),
        ),
        if (!store.loaded)
          Waiting(errorKey: store.errorKey, onRetry: load)
        else
          ...switch (_view) {
            _View.today => _today(store, now),
            _View.upcoming => _upcoming(store, now),
            _View.inbox => [inbox.isEmpty ? _nothing('plan.empty.inbox') : AppCard(label: t('plan.views.inbox'), child: PlanRows(inbox))],
            _View.done => _done(store),
          },
      ],
    );
  }

  Widget _nothing(String key) => Text(t(key), style: context.smallMuted);

  Widget _day(LocalDate date, Iterable<PlannerItem> items) =>
      AppCard(child: Gaps(12, [Heading(capitalised(weekdayDayMonth(date))), if (items.isEmpty) _nothing('plan.empty.today') else PlanRows(items)]));

  List<Widget> _today(PlannerStore store, LocalDate now) {
    final earlier = earlierTasks(store.known, now);
    return [
      if (earlier.isNotEmpty)
        AppCard(
          child: Gaps(12, [
            Heading(t('plan.earlier.title'), hint: t('plan.earlier.lead')),
            PlanRows(earlier, showDate: true),
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(
                t('plan.earlier.moveAll'),
                look: Look.outline,
                tone: Tone.neutral,
                small: true,
                onPressed: () {
                  for (final item in earlier) {
                    unawaited(store.moveTo(item, now));
                  }
                },
              ),
            ),
          ]),
        ),
      _day(now, dayPlan(store.known, now).map((occurrence) => occurrence.item)),
    ];
  }

  List<Widget> _upcoming(PlannerStore store, LocalDate now) {
    final days = planBetween(store.known, addDays(now, 1), addDays(now, _upcomingDays));
    return days.isEmpty
        ? [_nothing('plan.empty.upcoming')]
        : [for (final date in days.keys.toList()..sort()) _day(date, days[date]!.map((occurrence) => occurrence.item))];
  }

  List<Widget> _done(PlannerStore store) {
    final days = <LocalDate, List<PlannerItem>>{};
    for (final item in store.known) {
      if (item.kind == PlannerKind.task && item.doneDate != null) (days[item.doneDate!] ??= []).add(item);
    }
    return days.isEmpty ? [_nothing('plan.empty.done')] : [for (final date in (days.keys.toList()..sort()).reversed) _day(date, days[date]!)];
  }
}

/// Adding with one line: what is typed becomes a task for [date], or one without a day.
class QuickTask extends ConsumerStatefulWidget {
  const QuickTask({super.key, required this.date, required this.placeholder});
  final LocalDate? date;
  final String placeholder;

  @override
  ConsumerState<QuickTask> createState() => _QuickTaskState();
}

class _QuickTaskState extends ConsumerState<QuickTask> {
  String _text = '';

  PlannerItemInput _take() {
    final title = _text.trim();
    setState(() => _text = '');
    return newPlanInput(PlannerKind.task, widget.date, title);
  }

  void _add() {
    if (_text.trim().isEmpty) return;
    unawaited(ref.read(plannerProvider).save(newId(), _take()));
  }

  @override
  Widget build(BuildContext context) => Row(
    spacing: 8,
    children: [
      Expanded(
        child: TextBox(
          value: _text,
          onChanged: (text) => setState(() => _text = text),
          onSubmitted: (_) => _add(),
          placeholder: widget.placeholder,
          semanticLabel: t('plan.quick.label'),
          maxLength: 200,
          action: TextInputAction.done,
        ),
      ),
      Btn(t('plan.quick.add'), onPressed: _text.trim().isEmpty ? null : _add),
      IconBtn(
        LucideIcons.slidersHorizontal,
        label: t('plan.quick.more'),
        outlined: true,
        onPressed: () => unawaited(openPlanForm(context, start: _take())),
      ),
    ],
  );
}
