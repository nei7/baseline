/// The windows of a meal plan: its name, a food for a meal, an item, a proposal, what to buy and the diary.
library;

import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/router.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/kitchen.dart';
import '../../domain/meal_plans.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../nutrition/food_add.dart';
import '../nutrition/nutrition_store.dart';
import 'kitchen_text.dart';
import 'meal_plan_parts.dart';
import 'meal_plans_store.dart';
import 'recipe_parts.dart';
import 'recipes_store.dart';

// ---- its name -----------------------------------------------------------------------------------

/// The name of a plan: of a new one, with how many days it has, or a new name for one that is there.
Future<({String name, int days})?> namePlan(BuildContext context, {String? now}) =>
    showSheet(context, title: t(now == null ? 'mealPlans.new' : 'mealPlans.rename'), description: t('mealPlans.nameLead'), builder: (_) => _NameForm(now));

class _NameForm extends StatefulWidget {
  const _NameForm(this.now);
  final String? now;

  @override
  State<_NameForm> createState() => _NameFormState();
}

class _NameFormState extends State<_NameForm> {
  late String _name = widget.now ?? '';
  double? _days = 7;
  String? _problem;

  void _save() {
    final (name, days) = (_name.trim(), _days);
    if (name.isEmpty) return setState(() => _problem = t('mealPlans.nameRequired'));
    if (days == null) return;
    Navigator.pop(context, (name: name, days: days.toInt()));
  }

  @override
  Widget build(BuildContext context) => Gaps(16, [
    Field(
      t('mealPlans.name'),
      error: _problem,
      child: TextBox(
        value: _name,
        onChanged: (value) => _name = value,
        onSubmitted: (_) => _save(),
        action: TextInputAction.done,
        maxLength: maxPlanName,
        autofocus: true,
      ),
    ),
    if (widget.now == null)
      Field(
        t('mealPlans.howMany'),
        help: t('mealPlans.howManyHelp', {'n': maxPlanDays}),
        child: NumberBox(
          value: _days,
          integer: true,
          min: 1,
          max: maxPlanDays.toDouble(),
          label: t('mealPlans.howMany'),
          onChanged: (value) => setState(() => _days = value),
        ),
      ),
    Btn(t(widget.now == null ? 'mealPlans.begin' : 'common.save'), block: true, onPressed: _days == null ? null : _save),
  ]);
}

// ---- how much of something ----------------------------------------------------------------------

/// An amount is of a dish in portions, or of anything else in grams. null when there is too little of it.
PlanAmount? _amountOf(double? typed, {required bool dish}) {
  if (typed == null || typed < (dish ? 0.25 : 0.1)) return null;
  return dish ? (portions: typed, grams: null) : (portions: null, grams: typed);
}

class _AmountField extends StatelessWidget {
  const _AmountField(this.value, {required this.dish, required this.onChanged});
  final double? value;
  final bool dish;
  final ValueChanged<double?> onChanged;

  @override
  Widget build(BuildContext context) {
    final label = t(dish ? 'recipes.log.portions' : 'nutrition.add.grams');
    return Field(
      label,
      child: NumberBox(value: value, max: dish ? maxPlanPortions : 5000, label: label, onChanged: onChanged),
    );
  }
}

// ---- something for a meal -----------------------------------------------------------------------

/// Something for a meal of a plan: a recipe for that meal or anything the search of food finds, and how much of it.
Future<MealPlanItem?> pickForPlan(BuildContext context, MealSlot meal) =>
    showSheet(context, title: t('nutrition.addTo.${meal.wire}'), description: t('mealPlans.add.lead'), builder: (_) => _Pick(meal));

class _Pick extends StatelessWidget {
  const _Pick(this.meal);
  final MealSlot meal;

  @override
  Widget build(BuildContext context) {
    /// How much is asked in a window over this one, so the back gesture leads here.
    Future<void> pick(Food food) async {
      final isDish = food.source == FoodSource.recipe;
      final item = await showSheet<MealPlanItem>(
        context,
        title: kitchenName(foodName(food)),
        description: t(isDish ? 'mealPlans.add.portionsLead' : 'nutrition.add.amountLead'),
        builder: (_) => _PickAmount(food, meal),
      );
      if (item != null && context.mounted) Navigator.pop(context, item);
    }

    return FoodPicker(
      onPick: pick,
      start: _Dishes(meal, onPick: pick),
    );
  }
}

/// How many recipes are shown at first.
const _firstDishes = 6;

/// Recipes for a meal. One's own do not say what meal they are for, so all of them are here, first.
class _Dishes extends ConsumerStatefulWidget {
  const _Dishes(this.meal, {required this.onPick});
  final MealSlot meal;
  final ValueChanged<Food> onPick;

  @override
  ConsumerState<_Dishes> createState() => _DishesState();
}

class _DishesState extends ConsumerState<_Dishes> with Reloading {
  int _most = _firstDishes;

  @override
  Future<void> load() => ref.read(recipesProvider).load();

  /// What the list of ready recipes says is enough to plan one, also without a connection. The rest
  /// of its numbers the server fills in.
  static Food _foodOf(ReadyRecipe recipe) {
    final per = 100 / recipe.portionG;
    return Food(
      id: recipe.id,
      source: FoodSource.recipe,
      name: recipe.name,
      namePl: null,
      brand: null,
      category: null,
      kcal: recipe.kcal * per,
      proteinG: recipe.proteinG * per,
      fatG: recipe.fatG * per,
      carbsG: recipe.carbsG * per,
      fiberG: null,
      sugarsG: null,
      satFatG: null,
      saltG: null,
      nutrients: const {},
      servingLabel: null,
      servingG: recipe.portionG,
      barcode: null,
      custom: false,
      archived: false,
      lastGrams: null,
    );
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(recipesProvider);
    final dishes = [
      for (final recipe in store.own ?? const <Recipe>[]) recipe.food,
      for (final recipe in store.ready ?? const <ReadyRecipe>[])
        if (recipe.meals.contains(widget.meal)) _foodOf(recipe),
    ];
    if (dishes.isEmpty) return const SizedBox.shrink();
    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: t('recipes.title'),
      child: Gaps(6, [
        ExcludeSemantics(child: Text(t('recipes.title'), style: context.smallMuted)),
        Rows([
          for (final dish in dishes.take(_most))
            LinkRow(
              key: ValueKey(dish.id),
              title: foodName(dish),
              trailing: Text('${formatDecimal(portionOf(dish, dish.servingG ?? 100).kcal, 0)} kcal', style: context.smallMuted.copyWith(fontFeatures: tabular)),
              onTap: () => widget.onPick(dish),
            ),
        ], gap: 0),
        if (dishes.length > _most)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(t('mealPlans.add.moreRecipes'), look: Look.ghost, tone: Tone.neutral, small: true, onPressed: () => setState(() => _most += 12)),
          ),
      ]),
    );
  }
}

class _PickAmount extends StatefulWidget {
  const _PickAmount(this.food, this.meal);
  final Food food;
  final MealSlot meal;

  @override
  State<_PickAmount> createState() => _PickAmountState();
}

class _PickAmountState extends State<_PickAmount> {
  late final bool _isDish = widget.food.source == FoodSource.recipe;
  late double? _typed = _isDish ? 1 : widget.food.lastGrams ?? widget.food.servingG ?? 100;

  @override
  Widget build(BuildContext context) {
    final food = widget.food;
    final amount = _amountOf(_typed, dish: _isDish);
    final item = amount == null ? null : planItemOf(food, amount, widget.meal);
    return Gaps(16, [
      _AmountField(_typed, dish: _isDish, onChanged: (value) => setState(() => _typed = value)),
      if ((food.servingG, food.servingLabel) case (final servingG?, final label?) when !_isDish)
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            t('nutrition.add.serving', {'label': label, 'grams': formatDecimal(servingG, 0)}),
            look: Look.outline,
            tone: Tone.neutral,
            small: true,
            onPressed: () => setState(() => _typed = servingG),
          ),
        ),
      if (item != null) Text(portionText(item.macros), style: context.body.copyWith(fontFeatures: tabular)),
      WindowEnds(t('nutrition.add.confirm'), onPressed: item == null ? null : () => Navigator.pop(context, item)),
    ]);
  }
}

// ---- something that is there --------------------------------------------------------------------

/// Something in a plan: how much of it, its recipe, and taking it out.
Future<void> openPlanItem(BuildContext context, MealPlanItem item, {required ValueChanged<MealPlanItem> onChange, required VoidCallback onRemove}) =>
    showSheet<void>(
      context,
      title: kitchenName(item.name),
      description: t('mealPlans.item.lead'),
      builder: (_) => _Item(item, onChange: onChange, onRemove: onRemove),
    );

class _Item extends StatefulWidget {
  const _Item(this.item, {required this.onChange, required this.onRemove});
  final MealPlanItem item;
  final ValueChanged<MealPlanItem> onChange;
  final VoidCallback onRemove;

  @override
  State<_Item> createState() => _ItemState();
}

class _ItemState extends State<_Item> {
  late final bool _isDish = widget.item.portions != null;
  late double? _typed = widget.item.portions ?? widget.item.grams;

  @override
  Widget build(BuildContext context) {
    final amount = _amountOf(_typed, dish: _isDish);
    final changed = amount == null ? null : withAmount(widget.item, amount);
    void leave(VoidCallback then) {
      Navigator.pop(context);
      then();
    }

    return Gaps(16, [
      _AmountField(_typed, dish: _isDish, onChanged: (value) => setState(() => _typed = value)),
      if (changed != null) Text(portionText(changed.macros), style: context.body.copyWith(fontFeatures: tabular)),
      if (_isDish)
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            t('mealPlans.item.recipe'),
            icon: LucideIcons.cookingPot,
            look: Look.outline,
            tone: Tone.neutral,
            onPressed: () => leave(() => openPath('/nutrition/recipes/${widget.item.foodId}')),
          ),
        ),
      Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Btn(t('mealPlans.item.remove'), icon: LucideIcons.trash2, look: Look.ghost, tone: Tone.error, onPressed: () => leave(widget.onRemove)),
          Btn(t('common.save'), onPressed: changed == null ? null : () => leave(() => widget.onChange(changed))),
        ],
      ),
    ]);
  }
}

// ---- a proposal ---------------------------------------------------------------------------------

/// Dishes for the empty meals, to look at first. Resolves to them when the person takes them.
Future<List<MealPlanDay>?> proposeForPlan(BuildContext context, List<MealPlanDay> days) =>
    showSheet(context, title: t('mealPlans.propose.title'), description: t('mealPlans.propose.lead'), builder: (_) => _Proposal(days));

class _Proposal extends ConsumerStatefulWidget {
  const _Proposal(this.days);
  final List<MealPlanDay> days;

  @override
  ConsumerState<_Proposal> createState() => _ProposalState();
}

class _ProposalState extends ConsumerState<_Proposal> {
  static final _random = Random();

  bool _meatless = false;
  MealPlanProposal? _proposal;
  String? _errorKey;
  bool _asking = false;
  int _asked = 0;

  @override
  void initState() {
    super.initState();
    unawaited(_ask());
  }

  Future<void> _ask() async {
    final mine = ++_asked;
    _asking = true;
    _errorKey = null;
    MealPlanProposal? answer;
    String? problem;
    try {
      answer = await ref.read(mealPlansProvider).propose(widget.days, meatless: _meatless, seed: _random.nextInt(1000000));
    } on Object catch (error) {
      problem = problemMessageKey(error);
    }
    if (mine != _asked || !mounted) return;
    setState(() {
      _asking = false;
      _proposal = answer;
      _errorKey = problem;
    });
  }

  @override
  Widget build(BuildContext context) {
    final proposal = _proposal;

    /// Each day with what would be new in it, and what the whole day would then have.
    final shown = [
      for (final added in proposal?.days ?? const <MealPlanDay>[])
        for (final (index, day) in widget.days.indexed)
          if (day.id == added.id) (n: index + 1, added: added, totals: totalsOf([...day.items, ...added.items])),
    ];
    return Gaps(16, [
      CheckRow(
        t('mealPlans.propose.meatless'),
        description: _meatless ? t('mealPlans.propose.meatlessNote') : null,
        value: _meatless,
        onChanged: (value) => setState(() {
          _meatless = value;
          unawaited(_ask());
        }),
      ),
      if (_errorKey != null)
        Waiting(errorKey: _errorKey, onRetry: () => setState(() => unawaited(_ask())))
      else if (proposal == null)
        const Waiting()
      else if (shown.isEmpty)
        Text(t('mealPlans.propose.none'), style: context.smallMuted)
      else ...[
        Text(
          t(proposal.ownTargets ? 'mealPlans.propose.aim' : 'mealPlans.propose.aimUsual', {'kcal': formatDecimal(proposal.kcal.toDouble(), 0)}),
          style: context.smallMuted.copyWith(fontFeatures: tabular),
        ),
        for (final (:n, :added, :totals) in shown)
          Semantics(
            container: true,
            explicitChildNodes: true,
            child: Gaps(4, [
              Semantics(header: true, child: Text(t('mealPlans.day', {'n': n}), style: context.strong)),
              Text(dayLine(totals), style: context.smallMuted.copyWith(fontFeatures: tabular)),
              for (final MapEntry(key: meal, value: items) in mealsOfDay(added).entries)
                if (items.isNotEmpty)
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: 8,
                    children: [
                      SizedBox(width: 88, child: Text(t('meals.${meal.wire}'), style: context.smallMuted)),
                      Expanded(
                        child: Text(
                          [for (final item in items) '${item.name} · ${portionsText(item.portions ?? 1)}'].join('\n'),
                          style: context.small.copyWith(fontFeatures: tabular),
                        ),
                      ),
                    ],
                  ),
            ]),
          ),
        Btn(
          t('mealPlans.propose.another'),
          icon: LucideIcons.shuffle,
          look: Look.outline,
          tone: Tone.neutral,
          block: true,
          loading: _asking,
          onPressed: () => setState(() => unawaited(_ask())),
        ),
        Btn(t('mealPlans.propose.confirm'), block: true, onPressed: _asking ? null : () => Navigator.pop(context, proposal.days)),
      ],
    ]);
  }
}

// ---- what to buy --------------------------------------------------------------------------------

/// What has to be bought for a plan: for which of its days and for how many people.
Future<void> buyForPlan(BuildContext context, List<MealPlanDay> days) =>
    showSheet<void>(context, title: t('recipes.buy.title'), description: t('recipes.buy.lead'), builder: (_) => _Buy(days));

class _Buy extends ConsumerStatefulWidget {
  const _Buy(this.days);
  final List<MealPlanDay> days;

  @override
  ConsumerState<_Buy> createState() => _BuyState();
}

class _BuyState extends ConsumerState<_Buy> {
  List<PlanDayIngredients>? _ingredients;
  String? _errorKey;

  /// The days that are left out.
  final Set<String> _without = {};
  double? _people = 1;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load() async {
    _errorKey = null;
    try {
      final answer = await ref.read(mealPlansProvider).ingredients(widget.days);
      if (mounted) setState(() => _ingredients = answer.days);
    } on Object catch (error) {
      if (mounted) setState(() => _errorKey = problemMessageKey(error));
    }
  }

  @override
  Widget build(BuildContext context) {
    // An empty day needs nothing, so there is nothing to choose about it.
    final filled = [
      for (final (index, day) in widget.days.indexed)
        if (day.items.isNotEmpty) (id: day.id, n: index + 1),
    ];
    final ingredients = _ingredients;
    return Gaps(16, [
      if (filled.length > 1)
        Semantics(
          container: true,
          explicitChildNodes: true,
          label: t('mealPlans.buy.days'),
          child: Gaps(6, [
            ExcludeSemantics(
              child: Text(
                t('mealPlans.buy.days'),
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
              ),
            ),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final (:id, :n) in filled)
                  Chip2(
                    t('mealPlans.day', {'n': n}),
                    selected: !_without.contains(id),
                    onTap: () => setState(() => _without.contains(id) ? _without.remove(id) : _without.add(id)),
                  ),
              ],
            ),
          ]),
        ),
      Field(
        t('mealPlans.buy.people'),
        child: NumberBox(
          value: _people,
          integer: true,
          min: 1,
          max: 20,
          label: t('mealPlans.buy.people'),
          onChanged: (value) => setState(() => _people = value),
        ),
      ),
      if (ingredients == null)
        Waiting(errorKey: _errorKey, onRetry: () => setState(() => unawaited(_load())))
      else
        BuyList(
          toBuy([
            for (final day in ingredients)
              if (!_without.contains(day.id))
                for (final line in day.lines) line.copyWith(factor: line.factor * (_people ?? 1)),
          ]),
        ),
    ]);
  }
}

// ---- the diary ----------------------------------------------------------------------------------

/// A planned day, or some of its meals, put into the diary of a day as ordinary entries.
Future<void> logPlannedDay(BuildContext context, MealPlanDay day) =>
    showSheet<void>(context, title: t('mealPlans.diary.title'), description: t('mealPlans.diary.lead'), builder: (_) => _Diary(day));

class _Diary extends ConsumerStatefulWidget {
  const _Diary(this.day);
  final MealPlanDay day;

  @override
  ConsumerState<_Diary> createState() => _DiaryState();
}

class _DiaryState extends ConsumerState<_Diary> {
  late LocalDate _date = ref.read(nutritionProvider).currentDate;
  final Set<MealSlot> _without = {};

  @override
  Widget build(BuildContext context) {
    final store = ref.read(nutritionProvider);
    final chosen = [...widget.day.items.where((item) => !_without.contains(item.meal))];
    return Gaps(16, [
      Field(
        t('mealPlans.diary.date'),
        child: DateBox(
          value: _date,
          // The diary is of what was eaten: it has no days to come.
          last: store.currentDate,
          label: t('mealPlans.diary.date'),
          onChanged: (date) => setState(() => _date = date ?? _date),
        ),
      ),
      Rows([
        for (final MapEntry(key: meal, value: items) in mealsOfDay(widget.day).entries)
          if (items.isNotEmpty)
            CheckRow(
              t('meals.${meal.wire}'),
              description: items.map((item) => item.name).join('; '),
              value: !_without.contains(meal),
              onChanged: (on) => setState(() => on ? _without.remove(meal) : _without.add(meal)),
            ),
      ], gap: 2),
      Btn(
        t('mealPlans.diary.confirm'),
        block: true,
        onPressed: chosen.isEmpty
            ? null
            : () {
                // Shown at once: sending it may take as long as the connection does.
                unawaited(store.logPlanned(_date, chosen));
                Navigator.pop(context);
                toast(t('recipes.log.saved'), icon: LucideIcons.check);
              },
      ),
    ]);
  }
}
