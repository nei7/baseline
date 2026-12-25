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
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../kitchen/meal_plans_store.dart';
import '../today/sync_notice.dart';
import 'food_add.dart';
import 'macro_meters.dart';
import 'nutrition_store.dart';

const _plansPath = '/nutrition/plans';

String _macrosText(DiaryEntry entry) =>
    t('nutrition.entry.macros', {'protein': formatDecimal(entry.proteinG, 0), 'fat': formatDecimal(entry.fatG, 0), 'carbs': formatDecimal(entry.carbsG, 0)});

/// A day of eating: the meals, what they add up to, and how that sits against the day's targets.
class NutritionPage extends ConsumerStatefulWidget {
  const NutritionPage({super.key});

  @override
  ConsumerState<NutritionPage> createState() => _NutritionPageState();
}

class _NutritionPageState extends ConsumerState<NutritionPage> with Reloading {
  late LocalDate _date = ref.read(nutritionProvider).currentDate;
  MealSlot? _copying;

  @override
  Future<void> load() async {
    final store = ref.read(nutritionProvider);
    final plans = ref.read(mealPlansProvider);
    // Only to know whether the server has them, so once.
    if (plans.knows == null) unawaited(plans.load());
    await (store.load(_date), store.loadRecent()).wait;
  }

  void _show(LocalDate date) {
    setState(() => _date = date);
    ref.read(nutritionProvider).load(date);
  }

  Future<void> _copy(MealSlot meal) async {
    setState(() => _copying = meal);
    try {
      if (await ref.read(nutritionProvider).copyFromDayBefore(_date, meal) == 0) toast(t('nutrition.copyNothing'), icon: LucideIcons.info);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _copying = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(nutritionProvider);
    final day = store.day?.date == _date ? store.day : null;
    final isToday = _date == store.currentDate;
    final source = ref.watch(contentProvider).source('foodData');
    final knowsPlans = ref.watch(mealPlansProvider.select((plans) => plans.knows)) ?? true;
    return PageBody(
      onRefresh: load,
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Semantics(header: true, child: Text(t('nutrition.title'), style: context.title)),
                  Text(capitalised(weekdayDayMonth(_date)), style: context.smallMuted),
                ],
              ),
            ),
            IconBtn(LucideIcons.chevronLeft, label: t('nutrition.previousDay'), onPressed: () => _show(addDays(_date, -1))),
            if (!isToday) Btn(t('nutrition.today'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => _show(store.currentDate)),
            IconBtn(LucideIcons.chevronRight, label: t('nutrition.nextDay'), onPressed: isToday ? null : () => _show(addDays(_date, 1))),
          ],
        ),
        const SyncNotice(),
        if (day == null)
          Waiting(errorKey: store.errorKey, onRetry: load)
        else ...[
          AppCard(
            child: Gaps(12, [
              MacroMeters(totals: day.totals, targets: day.targets),
              Text(
                t(
                  day.targets != null
                      ? 'nutrition.targetsNote'
                      : isToday
                      ? 'nutrition.noTargets'
                      : 'nutrition.noTargetsThen',
                ),
                style: context.smallMuted,
              ),
              // Targets count from the day they are set, so an earlier day has nothing to set.
              if (day.targets != null || isToday)
                Align(
                  alignment: Alignment.centerLeft,
                  child: Btn(
                    t(day.targets != null ? 'nutrition.changeTargets' : 'nutrition.setTargets'),
                    look: day.targets != null ? Look.link : Look.outline,
                    tone: Tone.neutral,
                    small: true,
                    onPressed: () => context.push('/nutrition/targets'),
                  ),
                ),
            ]),
          ),
          for (final meal in MealSlot.values) _meal(meal, [...day.entries.where((entry) => entry.meal == meal)]),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (label, icon, path) in const [
                ('nutrients.title', LucideIcons.citrus, '/nutrition/nutrients'),
                ('recipes.title', LucideIcons.cookingPot, '/nutrition/recipes'),
                ('mealPlans.title', LucideIcons.calendarRange, _plansPath),
                ('shopping.title', LucideIcons.shoppingBasket, '/nutrition/shopping'),
              ])
                // An older server has no meal plans.
                if (path != _plansPath || knowsPlans) Btn(t(label), icon: icon, look: Look.outline, tone: Tone.neutral, onPressed: () => context.push(path)),
            ],
          ),
          Gaps(4, [
            Text(t('nutrition.dataSource'), style: context.tiny),
            Sources([source]),
          ]),
        ],
      ],
    );
  }

  Widget _meal(MealSlot meal, List<DiaryEntry> entries) {
    final name = t('meals.${meal.wire}');
    return AppCard(
      key: ValueKey(meal),
      label: name,
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
      child: Gaps(8, [
        Heading(
          name,
          trailing: entries.isEmpty
              ? null
              : Text('${formatDecimal(sumMacros(entries).kcal, 0)} kcal', style: context.smallMuted.copyWith(fontFeatures: tabular)),
        ),
        if (entries.isNotEmpty) Rows([for (final entry in entries) _EntryRow(entry, key: ValueKey(entry.id))], gap: 2),
        Wrap(
          spacing: 4,
          children: [
            Btn(
              t('nutrition.addTo.${meal.wire}'),
              icon: LucideIcons.plus,
              look: Look.ghost,
              tone: Tone.neutral,
              small: true,
              onPressed: () => addToMeal(context, _date, meal),
            ),
            if (entries.isEmpty)
              Btn(
                t('nutrition.copyDayBefore'),
                semanticLabel: t('nutrition.copyNamed', {'meal': name}),
                icon: LucideIcons.copy,
                look: Look.ghost,
                tone: Tone.neutral,
                small: true,
                loading: _copying == meal,
                onPressed: () => _copy(meal),
              ),
          ],
        ),
      ]),
    );
  }
}

class _EntryRow extends StatelessWidget {
  const _EntryRow(this.entry, {super.key});
  final DiaryEntry entry;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    button: true,
    hint: t('nutrition.entry.open', {'name': entry.name}),
    child: InkWell(
      onTap: () => showSheet<void>(context, title: entry.name, description: t('nutrition.entry.lead'), builder: (_) => _EditEntry(entry)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 48),
        child: Row(
          spacing: 12,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(entry.name, style: context.body, maxLines: 1, overflow: TextOverflow.ellipsis),
                  Text(
                    [if (entry.grams case final grams?) '${formatDecimal(grams, 0)} g', _macrosText(entry)].join(' · '),
                    style: context.smallMuted.copyWith(fontFeatures: tabular),
                  ),
                ],
              ),
            ),
            Text('${formatDecimal(entry.kcal, 0)} kcal', style: context.strong.copyWith(fontFeatures: tabular)),
          ],
        ),
      ),
    ),
  );
}

class _EditEntry extends ConsumerStatefulWidget {
  const _EditEntry(this.entry);
  final DiaryEntry entry;

  @override
  ConsumerState<_EditEntry> createState() => _EditEntryState();
}

class _EditEntryState extends ConsumerState<_EditEntry> {
  late double? _grams = widget.entry.grams;

  @override
  Widget build(BuildContext context) {
    final (entry, grams) = (widget.entry, _grams ?? 0);
    final weighed = entry.kind == DiaryEntryKind.food && entry.grams != null && entry.foodId != null;
    void leave(Future<void> Function(NutritionStore store) change) {
      change(ref.read(nutritionProvider));
      Navigator.pop(context);
    }

    return Gaps(16, [
      if (weighed)
        Field(
          t('nutrition.add.grams'),
          child: NumberBox(value: _grams, max: 5000, label: t('nutrition.add.grams'), onChanged: (value) => setState(() => _grams = value)),
        )
      else
        Text('${formatDecimal(entry.kcal, 0)} kcal · ${_macrosText(entry)}', style: context.body.copyWith(fontFeatures: tabular)),
      Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Btn(
            t('nutrition.entry.remove'),
            icon: LucideIcons.trash2,
            look: Look.ghost,
            tone: Tone.error,
            onPressed: () => leave((store) => store.removeEntry(entry)),
          ),
          if (weighed) Btn(t('common.save'), onPressed: grams > 0 ? () => leave((store) => store.changeGrams(entry, grams)) : null),
        ],
      ),
    ]);
  }
}
