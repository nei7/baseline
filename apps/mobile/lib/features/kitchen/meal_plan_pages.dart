import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/meal_plans.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../today/sync_notice.dart';
import 'meal_plan_parts.dart';
import 'meal_plan_sheets.dart';
import 'meal_plans_store.dart';
import 'recipe_parts.dart';

String _pathOf(String id) => '/nutrition/plans/$id';
String _daysText(KeptPlan plan) => t('mealPlans.days', const {}, plan.days.length);

/// An older server does not know meal plans. Nothing leads here then, but an address still can.
class _NotHere extends StatelessWidget {
  const _NotHere();

  @override
  Widget build(BuildContext context) => PageBody(
    title: t('mealPlans.title'),
    children: [Notice(t('errors.not_found'), icon: LucideIcons.circleAlert)],
  );
}

/// Meal plans: days of eating under a name, to come back to.
class MealPlansPage extends ConsumerStatefulWidget {
  const MealPlansPage({super.key});

  @override
  ConsumerState<MealPlansPage> createState() => _MealPlansPageState();
}

class _MealPlansPageState extends ConsumerState<MealPlansPage> with Reloading {
  @override
  Future<void> load() => ref.read(mealPlansProvider).load();

  Future<void> _begin() async {
    final named = await namePlan(context);
    if (named == null || !mounted) return;
    unawaited(context.push(_pathOf(ref.read(mealPlansProvider).begin(named.name, named.days))));
  }

  String _line(KeptPlan plan) => [
    _daysText(plan),
    switch (averageDay(plan.days)) {
      final average? => t('mealPlans.average', {'kcal': formatDecimal(average.kcal, 0)}),
      null => t('mealPlans.nothing'),
    },
  ].join(' · ');

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(mealPlansProvider);
    if (store.knows == false && store.plans.isEmpty) return const _NotHere();
    return PageBody(
      title: t('mealPlans.title'),
      description: t('mealPlans.lead'),
      onRefresh: load,
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(t('mealPlans.new'), icon: LucideIcons.plus, onPressed: _begin),
        ),
        const SyncNotice(),
        if (!store.loaded)
          Waiting(errorKey: store.errorKey, onRetry: load)
        else if (store.plans.isEmpty)
          Text(t('mealPlans.empty'), style: context.smallMuted)
        else
          Rows([
            for (final plan in store.plans)
              LinkRow(
                key: ValueKey(plan.id),
                title: plan.name,
                subtitle: _line(plan),
                below: plan.score == null ? null : ScoreLine.ofPlan(plan.score!),
                onTap: () => context.push(_pathOf(plan.id)),
              ),
          ], gap: 8),
      ],
    );
  }
}

/// A meal plan: its days, and above them how good they are for health and how they stand to the
/// person's targets. The days can be changed without a connection; the score, a proposal and what to
/// buy come from the server.
class MealPlanPage extends ConsumerStatefulWidget {
  const MealPlanPage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<MealPlanPage> createState() => _MealPlanPageState();
}

class _MealPlanPageState extends ConsumerState<MealPlanPage> with Reloading {
  /// The server was asked too: a plan begun on another device is not here until it answers.
  bool _answered = false;

  /// As it was when it was removed, for the moment this screen takes to go away.
  KeptPlan? _removed;

  MealPlanRating? _rating;
  bool _ratingFailed = false;

  /// The days the rating was last asked for, as the server is told of them. Only they matter: an
  /// answer of the server that brings the same days asks for nothing.
  String? _ratedDays;
  int _asked = 0;
  Timer? _soon;

  MealPlansStore get _store => ref.read(mealPlansProvider);

  @override
  void initState() {
    super.initState();
    ref.listenManual(mealPlansProvider, (_, _) => _follow());
  }

  @override
  void dispose() {
    _soon?.cancel();
    super.dispose();
  }

  @override
  Future<void> load() async {
    _follow();
    // Asked for again: the targets may have been changed since, and a rating that failed may come now.
    if (_rating != null || _ratingFailed) _rateIn(Duration.zero);
    await _store.load();
    if (mounted) setState(() => _answered = true);
  }

  // ---- how good it is ---------------------------------------------------------------------------

  void _follow() {
    final days = _store.find(widget.id)?.days;
    if (days == null) return;
    final told = jsonEncode(planDaysOf(days));
    if (told == _ratedDays) return;
    // The first time at once; then after a pause, for several changes in a row.
    _rateIn(_ratedDays == null ? Duration.zero : const Duration(milliseconds: 400));
    _ratedDays = told;
  }

  void _rateIn(Duration pause) {
    _soon?.cancel();
    _soon = Timer(pause, _rate);
  }

  Future<void> _rate() async {
    final mine = ++_asked;
    final days = _store.find(widget.id)?.days ?? const [];
    MealPlanRating? answer;
    var failed = false;
    if (days.any((day) => day.items.isNotEmpty)) {
      try {
        answer = await _store.rate(days);
      } on Object {
        // What was said of the days before is not true of these.
        failed = true;
      }
    }
    if (mine != _asked || !mounted) return;
    setState(() {
      _rating = answer;
      _ratingFailed = failed;
    });
    // The connection may come back without a word.
    if (failed) _rateIn(const Duration(seconds: 30));
  }

  // ---- changing the days ------------------------------------------------------------------------

  /// Always of the days as they are now: the server may have answered while a window was open.
  void _change(List<MealPlanDay> Function(List<MealPlanDay> days) change) {
    final plan = _store.find(widget.id);
    if (plan != null) unawaited(_store.change(widget.id, days: change(plan.days)));
  }

  void _changeItems(List<MealPlanItem> Function(MealPlanDay day) change) => _change((days) => [for (final day in days) day.copyWith(items: change(day))]);

  Future<void> _add(MealPlanDay to, MealSlot meal) async {
    final item = await pickForPlan(context, meal);
    if (item != null) _changeItems((day) => day.id == to.id ? [...day.items, item] : day.items);
  }

  void _open(MealPlanItem item) => unawaited(
    openPlanItem(
      context,
      item,
      onChange: (changed) => _changeItems((day) => [for (final other in day.items) other.id == item.id ? changed : other]),
      onRemove: () => _changeItems((day) => [...day.items.where((other) => other.id != item.id)]),
    ),
  );

  Future<void> _propose(KeptPlan plan) async {
    final added = await proposeForPlan(context, plan.days);
    if (added == null) return;
    _changeItems((day) => [...day.items, ...added.where((other) => other.id == day.id).expand((other) => other.items)]);
  }

  // ---- the plan itself --------------------------------------------------------------------------

  Future<void> _rename(KeptPlan plan) async {
    final named = await namePlan(context, now: plan.name);
    if (named != null) await _store.change(plan.id, name: named.name);
  }

  void _duplicate(KeptPlan plan) {
    final copy = _store.duplicate(plan, t('mealPlans.copyName', {'name': plan.name}));
    unawaited(context.push(_pathOf(copy)));
    toast(t('mealPlans.duplicated'), icon: LucideIcons.check);
  }

  Future<void> _remove(KeptPlan plan) async {
    final sure = await confirm(context, title: t('mealPlans.removeTitle', {'name': plan.name}), body: t('mealPlans.removeLead'), yes: t('mealPlans.remove'));
    if (!sure || !mounted) return;
    _removed = plan;
    context.canPop() ? context.pop() : context.go('/nutrition/plans');
    await _store.remove(plan.id);
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(mealPlansProvider);
    final plan = store.find(widget.id) ?? _removed;
    if (plan == null) {
      if (store.knows == false) return const _NotHere();
      return PageBody(
        onRefresh: load,
        children: [
          if (_answered && store.errorKey == null) Text(t('mealPlans.gone'), style: context.smallMuted) else Waiting(errorKey: store.errorKey, onRetry: load),
        ],
      );
    }

    final days = plan.days;
    final average = averageDay(days);

    /// Something is still missing from a day.
    final hasRoom = days.any((day) => mealsOfDay(day).values.any((items) => items.isEmpty));
    return PageBody(
      title: plan.name,
      description: _daysText(plan),
      onRefresh: load,
      actions: [
        MoreMenu([
          (label: t('mealPlans.rename'), icon: LucideIcons.pencil, onTap: () => _rename(plan)),
          (label: t('mealPlans.duplicate'), icon: LucideIcons.copy, onTap: () => _duplicate(plan)),
          (label: t('mealPlans.remove'), icon: LucideIcons.trash2, onTap: () => _remove(plan)),
        ], label: t('mealPlans.more')),
      ],
      children: [
        const SyncNotice(),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (hasRoom)
              Btn(
                t('mealPlans.propose.open'),
                icon: LucideIcons.wandSparkles,
                look: average == null ? Look.solid : Look.outline,
                tone: average == null ? Tone.primary : Tone.neutral,
                onPressed: () => _propose(plan),
              ),
            if (average != null)
              Btn(
                t('recipes.toShopping'),
                icon: LucideIcons.shoppingBasket,
                look: Look.outline,
                tone: Tone.neutral,
                onPressed: () => buyForPlan(context, days),
              ),
          ],
        ),
        if (average == null)
          Text(t('mealPlans.emptyPlan'), style: context.smallMuted)
        else ...[
          PlanScoreCard(_rating, failed: _ratingFailed),
          PlanAverageCard(
            average,
            rating: _rating,
            onSetTargets: () async {
              await context.push('/nutrition/targets');
              if (mounted) _rateIn(Duration.zero);
            },
          ),
        ],
        for (final (index, day) in days.indexed)
          PlanDayCard(
            day,
            key: ValueKey(day.id),
            n: index + 1,
            score: _rating?.days.where((rated) => rated.id == day.id).firstOrNull?.score,
            targets: _rating?.targets,
            onAdd: (meal) => _add(day, meal),
            onOpen: _open,
            onLog: () => logPlannedDay(context, day),
            // Right after the day it is a copy of.
            onCopy: days.length < maxPlanDays
                ? () => _change(
                    (days) => [
                      for (final other in days) ...[other, if (other.id == day.id) copyOfDay(other)],
                    ],
                  )
                : null,
            onRemove: days.length > 1 ? () => _change((days) => [...days.where((other) => other.id != day.id)]) : null,
          ),
        if (days.length < maxPlanDays)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(
              t('mealPlans.addDay'),
              icon: LucideIcons.plus,
              look: Look.outline,
              tone: Tone.neutral,
              onPressed: () => _change((days) => [...days, emptyDay()]),
            ),
          ),
      ],
    );
  }
}
