import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../app/unsaved.dart';
import '../../domain/basics.dart';
import '../../domain/food_score.dart';
import '../../domain/ids.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../nutrition/nutrients_inside.dart';
import '../pictures/pictures.dart';
import 'kitchen_text.dart';
import 'recipe_form.dart';
import 'recipe_parts.dart';
import 'recipes_store.dart';

/// What "quick" means, in minutes.
const _quickMinutes = 30;

/// Recipes: the person's own, and the ready-made ones to choose from by meal, time and what is in
/// the fridge.
class RecipesPage extends ConsumerStatefulWidget {
  const RecipesPage({super.key});

  @override
  ConsumerState<RecipesPage> createState() => _RecipesPageState();
}

class _RecipesPageState extends ConsumerState<RecipesPage> with Reloading {
  @override
  Future<void> load() => ref.read(recipesProvider).load();

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(recipesProvider);
    final (own, ready) = (store.own, store.ready);
    final words = plainText(store.query).split(RegExp(r'\s+')).where((word) => word.isNotEmpty).toList();

    /// Every word typed has to be somewhere in the name or among the ingredients.
    bool matches(String name, Iterable<String> ingredients) {
      final text = plainText('$name ${ingredients.join(' ')}');
      return words.every(text.contains);
    }

    /// Both lists as the same rows.
    final rows = store.showReady
        ? [
            for (final recipe in ready ?? const <ReadyRecipe>[])
              if (matches(recipe.name, recipe.ingredients) &&
                  (store.meal == null || recipe.meals.contains(store.meal)) &&
                  (!store.quick || recipe.minutes <= _quickMinutes) &&
                  (!store.meatless || recipe.meatless) &&
                  (!store.rated || (recipe.score?.value ?? 0) >= bandFrom[ScoreBand.often]!))
                (
                  id: recipe.id,
                  name: recipe.name,
                  score: recipe.score,
                  line: t('recipes.readyLine', {
                    'time': timeText(recipe.minutes.toDouble()),
                    'kcal': formatDecimal(recipe.kcal, 0),
                    'protein': formatDecimal(recipe.proteinG, 0),
                  }),
                ),
          ]
        : [
            for (final recipe in own ?? const <Recipe>[])
              if (matches(recipe.name, recipe.ingredients.map((ingredient) => ingredient.name)))
                (id: recipe.id, name: recipe.name, score: recipe.score, line: _perPortion(recipe.food)),
          ];

    return PageBody(
      title: t('recipes.title'),
      description: t('recipes.lead'),
      onRefresh: load,
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(t('recipes.new'), icon: LucideIcons.plus, onPressed: () => context.push('/nutrition/recipes/new')),
        ),
        if (own == null && ready == null)
          Waiting(errorKey: store.errorKey, onRetry: load)
        else ...[
          Segments(
            value: store.showReady,
            options: {false: t('recipes.tabs.own'), true: t('recipes.tabs.ready')},
            onChanged: (value) => store.showReady = value,
          ),
          if (store.showReady || (own?.isNotEmpty ?? false))
            TextBox(
              value: store.query,
              onChanged: (value) => store.narrow(() => store.query = value),
              prefixIcon: LucideIcons.search,
              placeholder: t('recipes.search'),
              semanticLabel: t('recipes.search'),
            ),
          if (store.showReady) _filters(store),
          if (rows.isNotEmpty)
            Rows([
              for (final row in rows)
                LinkRow(
                  key: ValueKey(row.id),
                  title: row.name,
                  subtitle: row.line,
                  // An older server says no score, and neither does a list kept before dishes had one: then there is no bar.
                  below: row.score == null ? null : ScoreLine(row.score!),
                  onTap: () => context.push('/nutrition/recipes/${row.id}'),
                ),
            ], gap: 8)
          else if (!store.showReady && (own?.isEmpty ?? true)) ...[
            Text(t('recipes.empty'), style: context.smallMuted),
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(t('recipes.browseReady'), look: Look.outline, tone: Tone.neutral, onPressed: () => store.showReady = true),
            ),
          ] else
            Text(t('recipes.none'), style: context.smallMuted),
        ],
      ],
    );
  }

  String _perPortion(Food food) {
    final portion = portionOf(food, food.servingG ?? 100);
    return t('recipes.line', {
      'kcal': formatDecimal(portion.kcal, 0),
      'protein': formatDecimal(portion.proteinG, 0),
      'grams': formatDecimal(food.servingG ?? 100, 0),
    });
  }

  Widget _filters(RecipesStore store) => Semantics(
    container: true,
    explicitChildNodes: true,
    label: t('recipes.filters'),
    child: Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final meal in MealSlot.values)
          Chip2(t('meals.${meal.wire}'), selected: store.meal == meal, onTap: () => store.narrow(() => store.meal = store.meal == meal ? null : meal)),
        Chip2(t('recipes.filter.quick'), selected: store.quick, onTap: () => store.narrow(() => store.quick = !store.quick)),
        Chip2(t('recipes.filter.meatless'), selected: store.meatless, onTap: () => store.narrow(() => store.meatless = !store.meatless)),
        // Without any scores, as from an older server, it would only empty the list.
        if (store.rated || (store.ready ?? const <ReadyRecipe>[]).any((recipe) => recipe.score != null))
          Chip2(t('foodScore.filter', {'n': bandFrom[ScoreBand.often]}), selected: store.rated, onTap: () => store.narrow(() => store.rated = !store.rated)),
      ],
    ),
  );
}

/// A screen about one recipe: what the phone has of it at once, then what the server says.
mixin OneRecipe<W extends ConsumerStatefulWidget> on ConsumerState<W> {
  Recipe? recipe;
  String? errorKey;

  Future<void> openRecipe(String id) async {
    final store = ref.read(recipesProvider);
    setState(() => errorKey = null);
    final copy = recipe == null ? await store.keptCopy(id) : null;
    if (copy != null && mounted) setState(() => recipe ??= copy);
    try {
      final fresh = await store.open(id);
      if (mounted) setState(() => recipe = fresh);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        errorKey = problemMessageKey(error);
        if (error is ApiProblem && error.code == 'not_found') recipe = null;
      });
    }
  }
}

/// A recipe to read: for how many, what goes in, what to do, and where to go from here.
class RecipePage extends ConsumerStatefulWidget {
  const RecipePage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<RecipePage> createState() => _RecipePageState();
}

class _RecipePageState extends ConsumerState<RecipePage> with OneRecipe, Reloading {
  int? _portions;

  @override
  Future<void> load() {
    // It may have been changed since: what is known stays on the screen until the answer.
    ref.invalidate(dishNutrientsProvider(widget.id));
    return openRecipe(widget.id);
  }

  Future<void> _change(Recipe recipe) async {
    if (recipe.ready) {
      await context.push('/nutrition/recipes/new?from=${recipe.id}');
      return;
    }
    final removed = await context.push<bool>('/nutrition/recipes/${recipe.id}/edit') ?? false;
    // The form is still in the navigator until the next frame, and a step back now would be its own.
    if (removed) await WidgetsBinding.instance.endOfFrame;
    if (!mounted) return;
    if (removed) return context.pop();
    setState(() => _portions = null);
    await load();
  }

  @override
  Widget build(BuildContext context) {
    final recipe = this.recipe;
    if (recipe == null) {
      return PageBody(
        children: [Waiting(errorKey: errorKey, onRetry: errorKey == 'errors.notFound' ? null : load)],
      );
    }
    final portions = _portions ?? recipe.servings;
    final factor = portions / recipe.servings;
    final path = '/nutrition/recipes/${recipe.id}';
    final minutes = recipe.minutes;
    return PageBody(
      title: recipe.name,
      description: [
        if (minutes != null) timeText(minutes.toDouble()),
        '${t('recipes.portion')} ${portionText(portionOf(recipe.food, recipe.food.servingG ?? 100))}',
      ].join(' · '),
      children: [
        if (recipe.pictureId case final id?) OwnPicture.across(id, key: ValueKey(id), label: t('recipes.photoOf', {'name': recipe.name})),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (recipe.steps.isNotEmpty) Btn(t('recipes.start'), icon: LucideIcons.chefHat, onPressed: () => context.push('$path/cook?portions=$portions')),
            Btn(
              t('recipes.toShopping'),
              icon: LucideIcons.shoppingBasket,
              look: Look.outline,
              tone: Tone.neutral,
              onPressed: () => buyFor(context, recipe, factor),
            ),
            Btn(t('recipes.toDiary'), icon: LucideIcons.notebookPen, look: Look.outline, tone: Tone.neutral, onPressed: () => logDish(context, recipe)),
            Btn(
              t(recipe.ready ? 'recipes.copy' : 'recipes.edit'),
              icon: LucideIcons.pencil,
              look: Look.ghost,
              tone: Tone.neutral,
              onPressed: () => _change(recipe),
            ),
          ],
        ),
        if (recipe.score case final score?) DishScoreCard(score),
        DishValuesCard(recipe),
        DishNutrientsCard(recipe),
        AppCard(
          child: Gaps(14, [
            Heading(t('recipes.ingredients'), trailing: PortionStepper(portions, onChanged: (value) => setState(() => _portions = value))),
            RecipeIngredients(recipe.ingredients, factor: factor),
          ]),
        ),
        AppCard(
          child: Gaps(16, [
            Heading(t('recipes.steps')),
            for (final (index, step) in recipe.steps.indexed) _step(index, step),
            if (recipe.steps.isEmpty) ...[
              Text(t('recipes.noSteps'), style: context.smallMuted),
              if (!recipe.ready)
                Align(
                  alignment: Alignment.centerLeft,
                  child: Btn(t('recipes.addSteps'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, onPressed: () => _change(recipe)),
                ),
            ],
          ]),
        ),
      ],
    );
  }

  Widget _step(int index, RecipeStep step) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 12,
    children: [
      Container(
        width: 28,
        height: 28,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: context.colors.elevated, shape: BoxShape.circle),
        child: Text(
          '${index + 1}',
          style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
        ),
      ),
      Expanded(
        child: Padding(
          padding: const EdgeInsets.only(top: 2),
          child: Gaps(4, [
            Text(step.text, style: context.body),
            if (step.timerMin case final minutes?)
              Row(
                spacing: 4,
                children: [
                  Icon(LucideIcons.timer, size: 15, color: context.colors.muted),
                  Text(timeText(minutes), style: context.smallMuted),
                ],
              ),
            if (step.pictureId case final id?)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: OwnPicture(id, key: ValueKey(id), height: 220, label: t('recipes.stepPhotoOf', {'n': index + 1})),
              ),
          ]),
        ),
      ),
    ],
  );
}

/// Writing a recipe down, from nothing or from a ready-made one, which then becomes one's own.
class NewRecipePage extends ConsumerStatefulWidget {
  const NewRecipePage({super.key, this.from});
  final String? from;

  @override
  ConsumerState<NewRecipePage> createState() => _NewRecipePageState();
}

class _NewRecipePageState extends ConsumerState<NewRecipePage> with OneRecipe {
  /// One id for this screen, so a request that is repeated makes no second recipe.
  final _id = newId();

  @override
  void initState() {
    super.initState();
    if (widget.from case final from?) Future.microtask(() => openRecipe(from));
  }

  Future<bool> _save(RecipeInput input) async {
    try {
      await ref.read(recipesProvider).save(_id, input);
      toast(t('recipes.saved'), icon: LucideIcons.check);
      if (mounted) context.pushReplacement('/nutrition/recipes/$_id');
      return true;
    } on Object catch (error) {
      toastProblem(error);
      return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final from = widget.from;
    return PageBody(
      title: t('recipes.new'),
      description: recipe == null ? null : t('recipes.copyLead'),
      children: [
        if (from == null || recipe != null)
          RecipeForm(key: ValueKey(recipe?.id), recipe: recipe, onSubmit: _save)
        else
          Waiting(errorKey: errorKey, onRetry: () => openRecipe(from)),
      ],
    );
  }
}

/// Changing one's own recipe, or removing it. Leaves with true when it was removed.
class EditRecipePage extends ConsumerStatefulWidget {
  const EditRecipePage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<EditRecipePage> createState() => _EditRecipePageState();
}

class _EditRecipePageState extends ConsumerState<EditRecipePage> {
  Recipe? _recipe;
  String? _errorKey;

  @override
  void initState() {
    super.initState();
    Future.microtask(_open);
  }

  Future<void> _open() async {
    setState(() => _errorKey = null);
    try {
      final recipe = await ref.read(recipesProvider).fresh(widget.id);
      if (mounted) setState(() => _recipe = recipe);
    } on Object catch (error) {
      if (mounted) setState(() => _errorKey = problemMessageKey(error));
    }
  }

  Future<bool> _save(RecipeInput input) async {
    try {
      await ref.read(recipesProvider).save(widget.id, input);
      toast(t('recipes.saved'), icon: LucideIcons.check);
      if (mounted) context.pop(false);
      return true;
    } on Object catch (error) {
      toastProblem(error);
      return false;
    }
  }

  Future<void> _remove(Recipe recipe) async {
    if (!await confirm(context, title: recipe.name, yes: t('recipes.remove'))) return;
    try {
      await ref.read(recipesProvider).remove(widget.id);
      forgetUnsaved();
      if (mounted) context.pop(true);
    } on Object catch (error) {
      toastProblem(error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final recipe = _recipe;
    return PageBody(
      title: t('recipes.edit'),
      actions: [if (recipe != null) IconBtn(LucideIcons.trash2, label: t('recipes.remove'), onPressed: () => _remove(recipe))],
      children: [if (recipe != null) RecipeForm(recipe: recipe, onSubmit: _save) else Waiting(errorKey: _errorKey, onRetry: _open)],
    );
  }
}
