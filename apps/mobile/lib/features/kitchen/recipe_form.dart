import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../app/unsaved.dart';
import '../../domain/kitchen.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../nutrition/food_add.dart';
import '../nutrition/nutrition_store.dart';
import '../nutrition/scan.dart';
import '../pictures/pictures.dart';
import 'kitchen_text.dart';

class _Ingredient {
  _Ingredient(this.foodId, this.name, {required this.grams, this.count, this.unit, this.food});
  final String foodId;
  final String name;
  double? grams;
  double? count;
  MeasureUnit? unit;

  /// Known for what was chosen here; a saved ingredient comes by its name alone.
  final Food? food;

  /// A measure without a number says nothing and is left out.
  KitchenMeasure? get measure => unit == null || (count ?? 0) <= 0 ? null : KitchenMeasure(count: count!, unit: unit!);
}

class _Step {
  _Step(this.text, [this.timerMin, this.pictureId]);
  String text;
  double? timerMin;
  String? pictureId;

  /// Whether its photograph is on its way.
  bool sending = false;
}

/// What was put into [before] to make it [after].
String _inserted(String before, String after) {
  var start = 0;
  while (start < before.length && start < after.length && before[start] == after[start]) {
    start++;
  }
  var end = 0;
  while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] == after[after.length - 1 - end]) {
    end++;
  }
  return after.substring(start, after.length - end);
}

/// A recipe: what goes in, what to do with it, how many portions it makes, and what the finished
/// dish weighs if somebody weighed it.
class RecipeForm extends ConsumerStatefulWidget {
  const RecipeForm({super.key, this.recipe, required this.onSubmit});
  final Recipe? recipe;

  /// Resolves to whether it was saved.
  final Future<bool> Function(RecipeInput recipe) onSubmit;

  @override
  ConsumerState<RecipeForm> createState() => _RecipeFormState();
}

class _RecipeFormState extends ConsumerState<RecipeForm> with FoodSearch, Unsaved {
  late String _name = widget.recipe?.name ?? '';
  late double? _servings = widget.recipe?.servings.toDouble() ?? 2;
  late double? _minutes = widget.recipe?.minutes?.toDouble();
  late double? _cookedG = widget.recipe?.cookedG;
  late final List<_Ingredient> _rows = [
    for (final item in widget.recipe?.ingredients ?? const <RecipeIngredient>[])
      _Ingredient(item.foodId, item.name, grams: item.grams, count: item.measure?.count, unit: item.measure?.unit),
  ];
  late final List<_Step> _steps = [for (final step in widget.recipe?.steps ?? const <RecipeStep>[]) _Step(step.text, step.timerMin, step.pictureId)];
  late String? _pictureId = widget.recipe?.pictureId;
  bool _sendingDish = false;

  /// Saved now, the recipe would be saved without the photograph that is on its way.
  bool get _sending => _sendingDish || _steps.any((step) => step.sending);

  /// The step just added gets the cursor.
  _Step? _fresh;
  String? _problem;
  bool _saving = false;

  void _edit(void Function() change) {
    touched();
    setState(change);
  }

  // ---- ingredients ----

  void _add(Food food) => _edit(() {
    _rows.add(_Ingredient(food.id, foodName(food), grams: food.lastGrams ?? food.servingG ?? 100, food: food));
    _problem = null;
    type('');
  });

  Future<void> _make() async {
    final made = await makeFood(context, suggestedName: query.trim());
    if (made != null && mounted) _add(made);
  }

  Future<void> _scan() async {
    final food = await scanFood(context);
    if (food != null && mounted) _add(food);
  }

  // ---- steps ----

  /// Several lines pasted into a step become as many steps.
  void _write(_Step step, String text) {
    final before = step.text;
    final pasted = _inserted(before, text);
    final lines = pasted.length > 1 ? splitSteps(pasted) : const <String>[];
    if (lines.length < 2) {
      step.text = text.length > maxStepLength ? text.substring(0, maxStepLength) : text;
      touched();
      // Only a text that was cut has to be shown again.
      if (text.length > maxStepLength) setState(() {});
      return;
    }
    _edit(() {
      final at = _steps.indexOf(step);
      final room = maxSteps - _steps.length;
      if (before.trim().isEmpty) {
        step.text = lines.first;
        _steps.insertAll(at + 1, lines.skip(1).take(room).map(_Step.new));
      } else {
        // What was already written in the step stays, and the pasted ones follow it.
        _steps.insertAll(at + 1, lines.take(room).map(_Step.new));
      }
    });
  }

  void _move(int index, int by) => _edit(() => _steps.insert(index + by, _steps.removeAt(index)));

  // ---- what it adds up to ----

  double get _weight => _rows.fold(0, (sum, row) => sum + (row.grams ?? 0));

  /// A first look at a portion, once every ingredient was picked here; the server works out the saved one.
  Macros? get _portion {
    final weight = _cookedG ?? _weight;
    final servings = _servings ?? 0;
    if (servings <= 0 || weight <= 0 || _rows.isEmpty || _rows.any((row) => row.food == null || (row.grams ?? 0) <= 0)) return null;
    final dish = dishPer100([for (final row in _rows) (per100: row.food!, nutrients: row.food!.nutrients, grams: row.grams!)], weight);
    return portionOf(dish.macros, weight / servings);
  }

  Future<void> _submit() async {
    await leaveField();
    if (!mounted) return;
    final wordless = _steps.indexWhere((step) => step.pictureId != null && step.text.trim().isEmpty);
    setState(
      () => _problem = _name.trim().isEmpty
          ? t('recipes.nameRequired')
          : _rows.isEmpty || _rows.any((row) => (row.grams ?? 0) <= 0)
          ? t('recipes.ingredientsRequired')
          : wordless >= 0
          ? t('recipes.stepTextRequired', {'n': wordless + 1})
          : null,
    );
    if (_problem != null) return;
    setState(() => _saving = true);
    double? positive(double? value) => (value ?? 0) > 0 ? value : null;
    await leaveWith(
      () => widget.onSubmit(
        RecipeInput(
          name: _name.trim(),
          ingredients: [for (final row in _rows) RecipeIngredientInput(foodId: row.foodId, grams: row.grams!, measure: row.measure)],
          steps: [
            for (final step in _steps)
              if (step.text.trim().isNotEmpty)
                RecipeStep(text: step.text.trim(), timerMin: positive(step.timerMin)?.clamp(0.25, 1440), pictureId: step.pictureId),
          ],
          minutes: positive(_minutes)?.toInt(),
          cookedG: positive(_cookedG),
          servings: _servings?.toInt() ?? 1,
          pictureId: _pictureId,
        ),
      ),
    );
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) => Gaps(16, [
    Field(
      t('recipes.name'),
      child: TextBox(
        value: _name,
        onChanged: (value) {
          _name = value;
          touched();
        },
        maxLength: 120,
      ),
    ),
    Field(
      t('recipes.photo'),
      hint: t('common.optional'),
      child: PicturePicker(
        id: _pictureId,
        what: t('recipes.dish'),
        onChanged: (id) => _edit(() => _pictureId = id),
        onSending: (on) => _edit(() => _sendingDish = on),
      ),
    ),
    AppCard(
      child: Gaps(12, [
        Heading(t('recipes.ingredients')),
        if (_rows.isNotEmpty) Rows([for (final row in _rows) _ingredient(row)], gap: 8),
        TextBox(
          value: query,
          onChanged: type,
          prefixIcon: LucideIcons.search,
          placeholder: t('recipes.addIngredient'),
          semanticLabel: t('recipes.addIngredient'),
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(t('scan.open'), icon: LucideIcons.scanBarcode, look: Look.outline, tone: Tone.neutral, small: true, onPressed: _scan),
        ),
        if (query.trim().length >= 2) ...[
          if (found.isNotEmpty)
            Rows([
              for (final food in found.take(8)) LinkRow(key: ValueKey(food.id), title: foodName(food), subtitle: per100Text(food), onTap: () => _add(food)),
            ], gap: 6)
          else if (answered)
            Text(t('recipes.noIngredient'), style: context.smallMuted),
          if (answered)
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(t('recipes.ownIngredient'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, small: true, onPressed: _make),
            ),
        ],
      ]),
    ),
    AppCard(
      child: Gaps(12, [
        Heading(t('recipes.steps')),
        if (_steps.isNotEmpty) Rows([for (final (index, step) in _steps.indexed) _step(index, step)]),
        if (_steps.length < maxSteps)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(
              t('recipes.addStep'),
              icon: LucideIcons.plus,
              look: Look.outline,
              tone: Tone.neutral,
              onPressed: () {
                // A new field takes the cursor only when no other one holds it.
                FocusManager.instance.primaryFocus?.unfocus();
                _edit(() => _steps.add(_fresh = _Step('')));
              },
            ),
          ),
        Text(t('recipes.stepsHelp'), style: context.smallMuted),
      ]),
    ),
    Pair(
      _number('servings', _servings, (value) => _servings = value, min: 1, max: 50),
      _number('minutes', _minutes, (value) => _minutes = value, max: 2880, optional: true),
    ),
    _number(
      'cooked',
      _cookedG,
      (value) => _cookedG = value,
      max: 50000,
      integer: false,
      optional: true,
      placeholder: _weight > 0 ? formatDecimal(_weight, 0) : null,
      help: t('recipes.cookedHelp'),
    ),
    if (_portion case final portion?) Text('${t('recipes.portion')} ${portionText(portion, 1)}', style: context.body.copyWith(fontFeatures: tabular)),
    if (_problem case final problem?) Notice(problem, icon: LucideIcons.circleAlert, tone: Tone.warning),
    Btn(t('recipes.save'), onPressed: _sending ? null : _submit, loading: _saving, block: true),
  ]);

  Widget _number(
    String key,
    double? value,
    ValueChanged<double?> onChanged, {
    double min = 0,
    required double max,
    bool integer = true,
    bool optional = false,
    String? placeholder,
    String? help,
  }) => Field(
    t('recipes.$key'),
    hint: optional ? t('common.optional') : null,
    help: help,
    child: NumberBox(
      value: value,
      integer: integer,
      min: min,
      max: max,
      placeholder: placeholder,
      label: t('recipes.$key'),
      onChanged: (value) => _edit(() => onChanged(value)),
    ),
  );

  Widget _ingredient(_Ingredient row) => Gaps(4, key: ObjectKey(row), [
    Row(
      children: [
        Expanded(child: Text(row.name, style: context.body)),
        IconBtn(LucideIcons.x, size: 18, label: t('recipes.removeIngredient', {'name': row.name}), onPressed: () => _edit(() => _rows.remove(row))),
      ],
    ),
    Row(
      spacing: 8,
      children: [
        SizedBox(
          width: 104,
          child: NumberBox(
            value: row.grams,
            max: 20000,
            suffix: 'g',
            label: t('recipes.gramsOf', {'name': row.name}),
            onChanged: (value) => _edit(() => row.grams = value),
          ),
        ),
        if (row.unit != null) ...[
          SizedBox(
            width: 64,
            child: NumberBox(
              value: row.count,
              max: 1000,
              dense: true,
              align: TextAlign.center,
              label: t('recipes.measure.count', {'name': row.name}),
              onChanged: (value) => _edit(() => row.count = value),
            ),
          ),
          Expanded(
            child: Choice<MeasureUnit?>(
              label: t('recipes.measure.unit', {'name': row.name}),
              value: row.unit,
              options: {null: t('recipes.measure.none'), for (final unit in MeasureUnit.values) unit: t('recipes.units.${unit.wire}', const {}, 1)},
              onChanged: (unit) => _edit(() => row.unit = unit),
            ),
          ),
        ] else
          Btn(
            t('recipes.measure.add'),
            look: Look.link,
            tone: Tone.neutral,
            small: true,
            onPressed: () => _edit(() {
              row
                ..unit = MeasureUnit.piece
                ..count ??= 1;
            }),
          ),
      ],
    ),
  ]);

  Widget _step(int index, _Step step) {
    final n = {'n': index + 1};
    return Gaps(8, key: ObjectKey(step), [
      Row(
        children: [
          Expanded(child: Text(t('recipes.step', n), style: context.strong)),
          IconBtn(LucideIcons.arrowUp, size: 18, label: t('recipes.stepUp', n), onPressed: index == 0 ? null : () => _move(index, -1)),
          IconBtn(LucideIcons.arrowDown, size: 18, label: t('recipes.stepDown', n), onPressed: index == _steps.length - 1 ? null : () => _move(index, 1)),
          IconBtn(LucideIcons.x, size: 18, label: t('recipes.removeStep', n), onPressed: () => _edit(() => _steps.remove(step))),
        ],
      ),
      TextBox(
        value: step.text,
        onChanged: (text) => _write(step, text),
        lines: 2,
        maxLines: 12,
        autofocus: identical(step, _fresh),
        placeholder: t('recipes.stepPlaceholder'),
        semanticLabel: t('recipes.step', n),
      ),
      Row(
        spacing: 8,
        children: [
          Icon(LucideIcons.timer, size: 16, color: context.colors.muted),
          ExcludeSemantics(child: Text(t('recipes.timer'), style: context.smallMuted)),
          SizedBox(
            width: 80,
            child: NumberBox(
              value: step.timerMin,
              max: 1440,
              dense: true,
              align: TextAlign.center,
              label: t('recipes.timerOf', n),
              onChanged: (value) => _edit(() => step.timerMin = value),
            ),
          ),
        ],
      ),
      PicturePicker(
        id: step.pictureId,
        what: t('recipes.stepPhoto', n),
        small: true,
        onChanged: (id) => _edit(() => step.pictureId = id),
        onSending: (on) => _edit(() => step.sending = on),
      ),
    ]);
  }
}
