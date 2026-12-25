import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../kitchen/kitchen_text.dart';
import 'nutrients_inside.dart';
import 'nutrition_store.dart';
import 'scan.dart';

String per100Text(Food food) => t('nutrition.add.per100', {'kcal': formatDecimal(food.kcal, 0), 'protein': formatDecimal(food.proteinG, 1)});

/// Adding something to a meal: find a food and say how much, type the numbers in directly, or make
/// a product of one's own from its label. Each of these is a window over the search, so the back
/// gesture leads to it.
Future<void> addToMeal(BuildContext context, LocalDate date, MealSlot meal) =>
    showSheet<void>(context, title: t('nutrition.addTo.${meal.wire}'), description: t('nutrition.add.lead'), builder: (_) => _Search(date, meal));

/// A search for foods that follows the typing: it waits for a pause, and an answer to an earlier
/// letter never replaces a later one.
mixin FoodSearch<W extends ConsumerStatefulWidget> on ConsumerState<W> {
  String query = '';
  List<Food> found = const [];
  bool searchedOffline = false;

  /// The list is an answer to what is typed now.
  bool answered = false;
  Timer? _pause;
  int _asked = 0;

  void type(String text) {
    setState(() {
      query = text;
      answered = false;
    });
    _pause?.cancel();
    _pause = Timer(const Duration(milliseconds: 250), search);
  }

  Future<void> search() async {
    final mine = ++_asked;
    final result = await ref.read(nutritionProvider).search(query);
    if (mine != _asked || !mounted) return;
    setState(() {
      found = result.items;
      searchedOffline = result.offline;
      answered = true;
    });
  }

  @override
  void dispose() {
    _pause?.cancel();
    super.dispose();
  }
}

class _Search extends StatelessWidget {
  const _Search(this.date, this.meal);
  final LocalDate date;
  final MealSlot meal;

  @override
  Widget build(BuildContext context) {
    /// Opens a window over this one; when something was logged there, both are done.
    Future<void> then(Future<bool?> window) async {
      if ((await window ?? false) && context.mounted) Navigator.pop(context);
    }

    return FoodPicker(
      onPick: (food) => then(
        showSheet<bool>(context, title: t('nutrition.add.amountTitle'), description: t('nutrition.add.amountLead'), builder: (_) => _Amount(date, meal, food)),
      ),
      actions: [
        Btn(
          t('nutrition.quick.title'),
          icon: LucideIcons.zap,
          look: Look.outline,
          tone: Tone.neutral,
          onPressed: () =>
              then(showSheet<bool>(context, title: t('nutrition.quick.title'), description: t('nutrition.quick.lead'), builder: (_) => _Quick(date, meal))),
        ),
      ],
    );
  }
}

/// Finding a food: by its name, by its barcode, or made from its label. What is done with it then is
/// up to [onPick].
class FoodPicker extends ConsumerStatefulWidget {
  const FoodPicker({super.key, required this.onPick, this.start, this.actions = const []});
  final ValueChanged<Food> onPick;

  /// Offered above the foods until something is typed.
  final Widget? start;

  /// Other ways, next to making a food of one's own.
  final List<Widget> actions;

  @override
  ConsumerState<FoodPicker> createState() => _FoodPickerState();
}

class _FoodPickerState extends ConsumerState<FoodPicker> with FoodSearch {
  @override
  void initState() {
    super.initState();
    unawaited(search());
  }

  Future<void> _custom() async {
    final made = await makeFood(context, suggestedName: query.trim());
    if (made != null && mounted) widget.onPick(made);
  }

  Future<void> _scan() async {
    final food = await scanFood(context);
    if (food != null && mounted) widget.onPick(food);
  }

  @override
  Widget build(BuildContext context) {
    final short = query.trim().length < 2;
    return Gaps(12, [
      TextBox(value: query, onChanged: type, prefixIcon: LucideIcons.search, placeholder: t('nutrition.add.search'), semanticLabel: t('nutrition.add.search')),
      Btn(t('scan.open'), icon: LucideIcons.scanBarcode, look: Look.soft, block: true, onPressed: _scan),
      if (searchedOffline) Text(t('nutrition.add.offline'), style: context.smallMuted),
      if (query.trim().isEmpty) ?widget.start,
      if (!searchedOffline && short && found.isNotEmpty) Text(t('nutrition.add.recent'), style: context.smallMuted),
      if (found.isNotEmpty)
        Rows([for (final food in found) _row(food)], gap: 6)
      else if (answered)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Text(t(short ? 'nutrition.add.empty' : 'nutrition.add.none'), style: context.smallMuted),
        ),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          ...widget.actions,
          Btn(t('nutrition.custom.title'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, onPressed: _custom),
        ],
      ),
    ]);
  }

  Widget _row(Food food) => LinkRow(
    key: ValueKey(food.id),
    title: foodName(food),
    subtitle: [
      ?food.brand,
      per100Text(food),
      if (food.lastGrams case final grams? when grams > 0) t('nutrition.add.lastTime', {'grams': formatDecimal(grams, 0)}),
    ].join(' · '),
    trailing: food.custom
        ? Pill(t('nutrition.custom.badge'))
        : food.source == FoodSource.recipe
        ? Pill(t('recipes.badge'))
        : null,
    onTap: () => widget.onPick(food),
  );
}

/// The way back and the way on, at the end of a window.
class WindowEnds extends StatelessWidget {
  const WindowEnds(this.label, {super.key, required this.onPressed, this.loading = false});
  final String label;
  final VoidCallback? onPressed;
  final bool loading;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: MainAxisAlignment.end,
    spacing: 8,
    children: [
      Btn(t('nutrition.add.back'), look: Look.ghost, tone: Tone.neutral, onPressed: () => Navigator.pop(context)),
      Btn(label, onPressed: onPressed, loading: loading),
    ],
  );
}

/// How much of a food.
class _Amount extends ConsumerStatefulWidget {
  const _Amount(this.date, this.meal, this.food);
  final LocalDate date;
  final MealSlot meal;
  final Food food;

  @override
  ConsumerState<_Amount> createState() => _AmountState();
}

class _AmountState extends ConsumerState<_Amount> {
  late double? _grams = widget.food.lastGrams ?? widget.food.servingG ?? 100;

  void _add(double grams) {
    unawaited(ref.read(nutritionProvider).logFood(widget.date, widget.meal, widget.food, grams));
    Navigator.pop(context, true);
  }

  @override
  Widget build(BuildContext context) {
    final (food, grams) = (widget.food, _grams ?? 0);
    return Gaps(16, [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(foodName(food), style: context.strong),
          Text(per100Text(food), style: context.smallMuted),
        ],
      ),
      Field(
        t('nutrition.add.grams'),
        child: NumberBox(value: _grams, max: 5000, label: t('nutrition.add.grams'), onChanged: (value) => setState(() => _grams = value)),
      ),
      if ((food.servingG, food.servingLabel) case (final servingG?, final label?))
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            t('nutrition.add.serving', {'label': label, 'grams': formatDecimal(servingG, 0)}),
            look: Look.outline,
            tone: Tone.neutral,
            small: true,
            onPressed: () => setState(() => _grams = servingG),
          ),
        ),
      if (grams > 0) Text(portionText(portionOf(food, grams), 1), style: context.body.copyWith(fontFeatures: tabular)),
      WindowEnds(t('nutrition.add.confirm'), onPressed: grams > 0 ? () => _add(grams) : null),
      const Divider(),
      FoodInside(food, grams: grams),
    ]);
  }
}

/// Numbers typed in directly.
class _Quick extends ConsumerStatefulWidget {
  const _Quick(this.date, this.meal);
  final LocalDate date;
  final MealSlot meal;

  @override
  ConsumerState<_Quick> createState() => _QuickState();
}

class _QuickState extends ConsumerState<_Quick> {
  String _name = '';
  double? _kcal;
  double? _protein;
  double? _fat;
  double? _carbs;
  bool _missing = false;

  void _add() {
    final kcal = _kcal;
    if (kcal == null) return setState(() => _missing = true);
    final name = _name.trim();
    unawaited(
      ref
          .read(nutritionProvider)
          .logQuick(
            widget.date,
            widget.meal,
            name: name.isEmpty ? t('nutrition.quick.defaultName') : name,
            kcal: kcal,
            proteinG: _protein,
            fatG: _fat,
            carbsG: _carbs,
          ),
    );
    Navigator.pop(context, true);
  }

  Widget _number(String key, double? value, ValueChanged<double?> onChanged, {double max = 1000, String? error}) => Field(
    t(key),
    error: error,
    child: NumberBox(value: value, max: max, label: t(key), onChanged: onChanged),
  );

  @override
  Widget build(BuildContext context) => Gaps(16, [
    Field(
      t('nutrition.quick.name'),
      hint: t('common.optional'),
      child: TextBox(value: _name, onChanged: (value) => _name = value, placeholder: t('nutrition.quick.defaultName'), maxLength: 120),
    ),
    Pair(
      _number(
        'nutrition.quick.kcal',
        _kcal,
        (value) => setState(() {
          _kcal = value;
          _missing = false;
        }),
        max: 10000,
        error: _missing ? t('nutrition.quick.kcalRequired') : null,
      ),
      _number('nutrition.macros.protein', _protein, (value) => _protein = value),
    ),
    Pair(_number('nutrition.macros.fat', _fat, (value) => _fat = value), _number('nutrition.macros.carbs', _carbs, (value) => _carbs = value)),
    WindowEnds(t('nutrition.add.confirm'), onPressed: _add),
  ]);
}

/// A product of one's own, typed in from its label. Resolves to the food as it was saved. When it
/// was [scanned], the form starts with what is known about its barcode, which is kept with it.
Future<Food?> makeFood(BuildContext context, {String suggestedName = '', BarcodeLookup? scanned}) => showSheet<Food>(
  context,
  title: t(scanned?.product == null ? 'nutrition.custom.title' : 'scan.check'),
  description: t(scanned?.product == null ? 'nutrition.custom.lead' : 'scan.checkLead'),
  builder: (_) => _FoodForm(suggestedName, scanned),
);

const _required = ['kcal', 'proteinG', 'fatG', 'carbsG'];
const _optional = ['satFatG', 'sugarsG', 'fiberG', 'saltG'];

class _FoodForm extends ConsumerStatefulWidget {
  const _FoodForm(this.suggestedName, this.scanned);
  final String suggestedName;
  final BarcodeLookup? scanned;

  @override
  ConsumerState<_FoodForm> createState() => _FoodFormState();
}

class _FoodFormState extends ConsumerState<_FoodForm> {
  /// One id for this form, so a request that is repeated makes no second product.
  final _id = newId();
  late final BarcodeProduct? _known = widget.scanned?.product;
  late String _name = _known?.name ?? widget.suggestedName;
  late String _brand = _known?.brand ?? '';
  late final Map<String, double?> _values = {
    'kcal': _known?.kcal,
    'proteinG': _known?.proteinG,
    'fatG': _known?.fatG,
    'carbsG': _known?.carbsG,
    'satFatG': _known?.satFatG,
    'sugarsG': _known?.sugarsG,
    'fiberG': _known?.fiberG,
    'saltG': _known?.saltG,
  };
  late String _servingLabel = _known?.servingG == null ? '' : t('scan.serving');
  late double? _servingG = _known?.servingG;
  String? _problem;
  bool _saving = false;

  String? _whatIsWrong() => _name.trim().isEmpty
      ? 'nameRequired'
      : _required.any((key) => _values[key] == null)
      ? 'valuesRequired'
      : _values['proteinG']! + _values['fatG']! + _values['carbsG']! > 101
      ? 'tooMuch'
      : _servingLabel.trim().isEmpty != (_servingG == null)
      ? 'servingBoth'
      : null;

  Future<void> _save() async {
    await leaveField();
    if (!mounted) return;
    setState(() => _problem = _whatIsWrong());
    if (_problem != null) return;
    setState(() => _saving = true);
    String? text(String value) => value.trim().isEmpty ? null : value.trim();
    try {
      final saved = await ref
          .read(nutritionProvider)
          .saveFood(
            _id,
            FoodInput(
              name: _name.trim(),
              brand: text(_brand),
              kcal: _values['kcal']!,
              proteinG: _values['proteinG']!,
              fatG: _values['fatG']!,
              carbsG: _values['carbsG']!,
              fiberG: _values['fiberG'],
              sugarsG: _values['sugarsG'],
              satFatG: _values['satFatG'],
              saltG: _values['saltG'],
              servingLabel: text(_servingLabel),
              servingG: _servingG,
              barcode: widget.scanned?.barcode,
            ),
          );
      if (mounted) Navigator.pop(context, saved);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _value(String key) => Field(
    t('nutrition.custom.fields.$key'),
    child: NumberBox(value: _values[key], max: key == 'kcal' ? 900 : 100, label: t('nutrition.custom.fields.$key'), onChanged: (value) => _values[key] = value),
  );

  @override
  Widget build(BuildContext context) => Gaps(16, [
    Field(
      t('nutrition.custom.name'),
      child: TextBox(value: _name, onChanged: (value) => _name = value, maxLength: 120),
    ),
    Field(
      t('nutrition.custom.brand'),
      hint: t('common.optional'),
      child: TextBox(value: _brand, onChanged: (value) => _brand = value, maxLength: 80),
    ),
    Text(t('nutrition.custom.per100'), style: context.strong),
    for (final keys in [_required, _optional])
      for (var at = 0; at < keys.length; at += 2) Pair(_value(keys[at]), _value(keys[at + 1])),
    Pair(
      flex: const (3, 2),
      Field(
        t('nutrition.custom.servingLabel'),
        hint: t('common.optional'),
        child: TextBox(
          value: _servingLabel,
          onChanged: (value) => _servingLabel = value,
          placeholder: t('nutrition.custom.servingPlaceholder'),
          maxLength: 40,
          capitalise: TextCapitalization.none,
        ),
      ),
      Field(
        t('nutrition.custom.servingG'),
        child: NumberBox(value: _servingG, live: false, min: 1, max: 5000, label: t('nutrition.custom.servingG'), onChanged: (value) => _servingG = value),
      ),
    ),
    if (widget.scanned case final scanned?) Text(t('scan.kept', {'barcode': scanned.barcode}), style: context.tiny),
    if (_known != null) Sources([ref.watch(contentProvider).source('openFoodFacts')]),
    if (_problem case final problem?) Notice(t('nutrition.custom.$problem'), icon: LucideIcons.circleAlert, tone: Tone.warning),
    WindowEnds(t('nutrition.custom.save'), onPressed: _save, loading: _saving),
  ]);
}
