/// What is in a food or a dish: the values of a label, and the vitamins and minerals no label has.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/kitchen.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../kitchen/kitchen_text.dart';
import 'macro_meters.dart';

/// Energy, fat, carbohydrate, fibre, protein and salt in the order of a label, in one or two amounts of a thing.
class ValuesTable extends StatelessWidget {
  const ValuesTable(this.columns, {super.key, this.atLeast = const {}});

  /// What each column is of, and the values. What is unknown is unknown in all of them.
  final List<(String, Macros)> columns;

  /// Values that were summed up without some of the ingredients.
  final Set<OptionalMacro> atLeast;

  static final _rows = <(String, int, double? Function(Macros))>[
    ('kcal', 0, (values) => values.kcal),
    ('fatG', 1, (values) => values.fatG),
    ('satFatG', 1, (values) => values.satFatG),
    ('carbsG', 1, (values) => values.carbsG),
    ('sugarsG', 1, (values) => values.sugarsG),
    ('fiberG', 1, (values) => values.fiberG),
    ('proteinG', 1, (values) => values.proteinG),
    ('saltG', 2, (values) => values.saltG),
  ];

  @override
  Widget build(BuildContext context) {
    String shown(String row, int digits, double value) {
      final text = t(row == 'kcal' ? 'productInside.kcal' : 'productInside.grams', {'n': formatDecimal(value, digits)});
      return atLeast.any((macro) => macro.wire == row) ? t('productInside.atLeast', {'value': text}) : text;
    }

    Widget line(String label, List<String> cells, {bool part = false, bool muted = false}) => MergeSemantics(
      child: Row(
        spacing: 12,
        children: [
          Expanded(
            flex: 4,
            child: Padding(
              padding: EdgeInsets.only(left: part ? 16 : 0),
              child: Text(label, style: part ? context.smallMuted : context.small),
            ),
          ),
          for (final cell in cells)
            Expanded(
              flex: 3 * columns.length ~/ cells.length,
              child: Text(
                cell,
                textAlign: TextAlign.end,
                style: (muted ? context.smallMuted : context.small).copyWith(fontFeatures: tabular),
              ),
            ),
        ],
      ),
    );

    return Rows([
      line('', [for (final (label, _) in columns) label], muted: true),
      for (final (row, digits, of) in _rows)
        if ([for (final (_, values) in columns) ?of(values)] case final values)
          line(
            t('productInside.rows.$row'),
            values.length < columns.length ? [t('productInside.unknown')] : [for (final value in values) shown(row, digits, value)],
            part: row == 'satFatG' || row == 'sugarsG',
            muted: values.length < columns.length,
          ),
    ], gap: 6);
  }
}

/// null from a server that does not count them yet.
final dishNutrientsProvider = FutureProvider.autoDispose.family<NutrientsInside?, String>((ref, id) async {
  ref.watch(userIdProvider);
  try {
    return await ref.watch(apiProvider).getRecipeNutrients(id: id, date: ref.read(sessionProvider).today());
  } on ApiProblem catch (error) {
    if (error.status == 404) return null;
    rethrow;
  }
});

/// In 100 g of a food. Nothing inside where too little is known, and from a server that does not count them yet.
final _foodNutrientsProvider = FutureProvider.autoDispose.family<ProductNutrients, String>((ref, id) async {
  ref.watch(userIdProvider);
  try {
    return await ref.watch(apiProvider).getFoodNutrients(id: id, date: ref.read(sessionProvider).today());
  } on ApiProblem catch (error) {
    if (error.status == 404) return const ProductNutrients(nutrients: null);
    rethrow;
  }
});

/// The vitamins and minerals in some of a food or a dish, next to what is enough for a day. The
/// server works them out. It says how much there is, never whether that is good or bad.
class NutrientsTold extends ConsumerStatefulWidget {
  const NutrientsTold(this.inside, {super.key, required this.size, this.grams, this.dish = false, this.made = false});

  /// null where too little is known.
  final NutrientsInside? inside;

  /// How much of it they are in, in words, and in grams where that is not what the server speaks of.
  final String size;
  final double? grams;

  /// A portion of a dish, and whatever is made of ingredients.
  final bool dish;
  final bool made;

  @override
  ConsumerState<NutrientsTold> createState() => _NutrientsToldState();
}

class _NutrientsToldState extends ConsumerState<NutrientsTold> {
  bool _all = false;

  String _names(List<ReferenceKey> keys) => keys.map((key) => t('nutrientsInside.brief.${key.wire}')).join(', ');

  List<NutrientGroup> _groups(NutrientsInside inside) {
    final by = (widget.grams ?? inside.grams) / inside.grams;
    return nutrientGroups(
      nutrients: [for (final one in inside.nutrients) one.copyWith(amount: one.amount * by)],
      added: inside.added,
      unknown: inside.unknown,
    );
  }

  @override
  Widget build(BuildContext context) {
    final inside = widget.inside;
    final groups = inside == null ? const <NutrientGroup>[] : _groups(inside);
    final known = groups.any((group) => group.rows.isNotEmpty || group.traces.isNotEmpty || group.added.isNotEmpty);
    final long = groups.any((group) => group.first < group.rows.length);
    final total = groups.fold(0, (sum, group) => sum + group.rows.length);
    final leftOut = {for (final name in inside?.leftOut ?? const <String>[]) kitchenName(name)}.join('; ');
    final kind = widget.dish ? 'dish' : 'product';
    return Gaps(14, [
      if (inside != null && known) ...[
        Text(t('nutrientsInside.lead.$kind', {'size': widget.size}), style: context.smallMuted),
        for (final group in groups)
          Gaps(10, [
            Semantics(
              header: true,
              child: Text(t('nutrientsInside.groups.${group.key}'), style: context.small.copyWith(fontWeight: FontWeight.w500)),
            ),
            for (final row in _all ? group.rows : group.rows.take(group.first)) _row(row),
            if (group.added.isNotEmpty) Text(t('nutrientsInside.added', {'names': _names(group.added)}), style: context.smallMuted),
            if (group.traces.isNotEmpty) Text(t('nutrientsInside.traces', {'names': _names(group.traces)}), style: context.smallMuted),
            if (group.unknown.isNotEmpty) Text(t('nutrientsInside.unknown', {'names': _names(group.unknown)}), style: context.smallMuted),
          ]),
        if (long)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(
              _all ? t('common.showLess') : t('common.showAll', {'n': total}),
              look: Look.link,
              tone: Tone.neutral,
              small: true,
              onPressed: () => setState(() => _all = !_all),
            ),
          ),
        Text(t('nutrientsInside.from.${widget.made ? 'dish' : inside.from.wire}'), style: context.smallMuted),
      ] else
        Text(t('nutrientsInside.none.$kind'), style: context.smallMuted),
      if (leftOut.isNotEmpty) Text(t('nutrientsInside.leftOut', {'names': leftOut}), style: context.smallMuted),
      Fold(
        t('nutrientsInside.how'),
        child: Gaps(8, [
          for (final key in [
            if (widget.made) ...const ['howDish', 'howSureDish'] else ...const ['howProduct', 'howSure'],
            'howCooking',
            'howDay',
            'howMissing',
          ])
            Text(t('nutrientsInside.$key'), style: context.smallMuted),
          Sources(ref.read(contentProvider).nutrientsInsideSources),
        ]),
      ),
    ]);
  }

  Widget _row(NutrientRow row) {
    final amount = t('nutrientsInside.amount', {'value': formatNutrient(row.amount), 'unit': ref.read(contentProvider).nutrientUnits[row.key.wire]});
    final percent = t('nutrientsInside.percent', {'n': (row.share * 100).round()});
    return Gaps(4, [
      MergeSemantics(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          spacing: 8,
          children: [
            Expanded(child: Text(t('nutrients.names.${row.key.wire}'), style: context.small)),
            Text(amount, style: context.smallMuted.copyWith(fontFeatures: tabular)),
            ConstrainedBox(
              constraints: const BoxConstraints(minWidth: 44),
              child: Text(
                percent,
                textAlign: TextAlign.end,
                style: context.small.copyWith(fontFeatures: tabular),
              ),
            ),
          ],
        ),
      ),
      // What it shows is said above it.
      ExcludeSemantics(child: FoodBar(row.share, label: percent, height: 4)),
    ]);
  }
}

/// What is in a food about to be logged: the values of a label in the amount chosen and in 100 g,
/// and its vitamins and minerals for whoever asks.
class FoodInside extends StatelessWidget {
  const FoodInside(this.food, {super.key, required this.grams});
  final Food food;
  final double grams;

  @override
  Widget build(BuildContext context) {
    final amount = grams > 0 ? grams : 100.0;
    return Gaps(12, [
      Heading(t('productInside.values')),
      ValuesTable([if (amount != 100) (gramsText(amount), portionOf(food, amount)), (t('claims.per100g'), portionOf(food, 100))]),
      // Asked for only when somebody looks: a meal is logged more often than read about.
      Fold(t('nutrientsInside.title'), child: _FoodNutrients(food, amount)),
    ]);
  }
}

class _FoodNutrients extends ConsumerWidget {
  const _FoodNutrients(this.food, this.grams);
  final Food food;
  final double grams;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final provider = _foodNutrientsProvider(food.id);
    return Answer(
      ref.watch(provider),
      onRetry: () => ref.invalidate(provider),
      builder: (answer) => NutrientsTold(answer.nutrients, size: gramsText(grams), grams: grams, made: food.source == FoodSource.recipe),
    );
  }
}
