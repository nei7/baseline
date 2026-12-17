import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import 'nutrition_store.dart';

/// How full something is, in the colour of eating. The empty part is a lighter step of the same
/// hue, so the whole bar reads as one thing.
class FoodBar extends StatelessWidget {
  const FoodBar(this.value, {super.key, required this.label, this.height = 6});
  final double value;
  final String label;
  final double height;

  @override
  Widget build(BuildContext context) {
    final color = context.colors.nutrition;
    return Bar(value, label: label, height: height, color: color, track: color.withValues(alpha: 0.22));
  }
}

/// What a day adds up to, against the day's targets when there are any. One big number for energy,
/// three meters under it. They show how full, not good or bad: going over a target fills the bar
/// and changes nothing else; the numbers say the rest.
class MacroMeters extends StatelessWidget {
  const MacroMeters({super.key, required this.totals, required this.targets});
  final Macros totals;
  final NutritionTargets? targets;

  @override
  Widget build(BuildContext context) {
    final targets = this.targets;
    return Gaps(12, [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(t('nutrition.energy'), style: context.smallMuted),
          Text.rich(
            TextSpan(
              text: formatDecimal(totals.kcal, 0),
              style: context.title.copyWith(fontSize: 34, height: 1.2, fontFeatures: tabular),
              children: [
                TextSpan(
                  text: ' ${targets == null ? 'kcal' : t('nutrition.ofKcal', {'target': targets.kcal})}',
                  style: context.body.copyWith(color: context.colors.muted),
                ),
              ],
            ),
          ),
        ],
      ),
      if (targets != null) FoodBar(totals.kcal / targets.kcal, label: t('nutrition.energy'), height: 8),
      for (final (key, value, target) in [
        ('protein', totals.proteinG, targets?.proteinG),
        ('fat', totals.fatG, targets?.fatG),
        ('carbs', totals.carbsG, targets?.carbsG),
      ])
        Gaps(6, [
          Row(
            children: [
              Expanded(child: Text(t('nutrition.macros.$key'), style: context.small)),
              Text(
                target == null ? '${formatDecimal(value, 0)} g' : t('nutrition.ofGrams', {'value': formatDecimal(value, 0), 'target': target}),
                style: context.smallMuted.copyWith(fontFeatures: tabular),
              ),
            ],
          ),
          if (target != null && target > 0) FoodBar(value / target, label: t('nutrition.macros.$key')),
        ]),
    ]);
  }
}

/// Eating on the first screen: what today adds up to so far and a way to the next meal. Nothing
/// until the person has logged something or set targets: the first screen does not nag about a part
/// of the app they have not started using.
class NutritionTodayCard extends ConsumerStatefulWidget {
  const NutritionTodayCard({super.key});

  @override
  ConsumerState<NutritionTodayCard> createState() => _NutritionTodayCardState();
}

class _NutritionTodayCardState extends ConsumerState<NutritionTodayCard> with Reloading {
  @override
  Future<void> load() async {
    final store = ref.read(nutritionProvider);
    await (store.load(store.currentDate), store.loadRecent()).wait;
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(nutritionProvider);
    final day = store.day;
    if (day == null || day.date != store.currentDate || (day.targets == null && day.entries.isEmpty && store.recent.isEmpty)) return const SizedBox.shrink();
    final (kcal, protein) = (formatDecimal(day.totals.kcal, 0), formatDecimal(day.totals.proteinG, 0));
    return AppCard(
      child: Heading(
        t('nutrition.title'),
        hint: switch (day.targets) {
          final targets? => t('nutrition.todayCard.withTargets', {'kcal': kcal, 'target': targets.kcal, 'protein': protein, 'proteinTarget': targets.proteinG}),
          _ when day.entries.isNotEmpty => t('nutrition.todayCard.plain', {'kcal': kcal, 'protein': protein}),
          _ => t('nutrition.todayCard.nothing'),
        },
        trailing: Btn(t('nutrition.todayCard.open'), look: Look.outline, tone: Tone.neutral, onPressed: () => context.go('/nutrition')),
      ),
    );
  }
}
