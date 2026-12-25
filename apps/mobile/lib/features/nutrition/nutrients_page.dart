import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import 'macro_meters.dart';

final _reportProvider = FutureProvider.autoDispose.family<NutrientReport, String>((ref, days) {
  ref.watch(userIdProvider);
  return ref.watch(apiProvider).getNutrientReport(date: ref.read(sessionProvider).today(), days: days);
});

/// Vitamins and minerals: what the last days brought on average, next to values that are enough for
/// healthy adults. The lowest come first, with where to find more. The page says what it does not
/// know, and that none of it is a finding about the body.
class NutrientsPage extends ConsumerStatefulWidget {
  const NutrientsPage({super.key});

  @override
  ConsumerState<NutrientsPage> createState() => _NutrientsPageState();
}

class _NutrientsPageState extends ConsumerState<NutrientsPage> {
  String _days = '7';

  @override
  Widget build(BuildContext context) => PageBody(
    title: t('nutrients.title'),
    description: t('nutrients.lead'),
    onRefresh: () => ref.refresh(_reportProvider(_days).future),
    children: [
      Segments(value: _days, options: {'7': t('nutrients.week'), '28': t('nutrients.month')}, onChanged: (days) => setState(() => _days = days)),
      Answer(ref.watch(_reportProvider(_days)), onRetry: () => ref.invalidate(_reportProvider(_days)), builder: _report),
    ],
  );

  Widget _report(NutrientReport report) {
    if (report.days == 0) return Text(t('nutrients.empty'), style: context.smallMuted);
    double share(NutrientLine line) => line.average / line.reference;
    final lines = [...report.nutrients]..sort((a, b) => share(a).compareTo(share(b)));
    return Gaps(16, [
      Text(t('nutrients.basis', {'percent': (report.coverage * 100).round()}, report.days), style: context.small),
      if (report.coverage < fairCoverage) Notice(t('nutrients.partial.title'), body: t('nutrients.partial.body'), icon: LucideIcons.info),
      for (final (group, items) in [('low', lines.where((line) => share(line) < lowShare)), ('enough', lines.where((line) => share(line) >= lowShare))])
        if (items.isNotEmpty) AppCard(child: Gaps(18, [Heading(t('nutrients.groups.$group')), for (final line in items) _line(line, low: group == 'low')])),
      Gaps(8, [
        Text(t('nutrients.honest'), style: context.smallMuted),
        Text(t('nutrients.notes'), style: context.smallMuted),
        Sources([ref.read(contentProvider).source('reference')]),
      ]),
    ]);
  }

  Widget _line(NutrientLine line, {required bool low}) => NutrientMeter(
    line.key,
    amount: line.average,
    reference: line.reference,
    below: low && line.richIn.isNotEmpty
        ? t('nutrients.richIn', {'foods': line.richIn.map((food) => food.name).join('; ')})
        : line.from.isNotEmpty
        ? t('nutrients.from', {'foods': line.from.map((food) => food.name).join('; ')})
        : null,
  );
}

/// How much of a vitamin or a mineral there is, next to what is enough for a day.
class NutrientMeter extends ConsumerWidget {
  const NutrientMeter(this.nutrient, {super.key, required this.amount, required this.reference, this.below});
  final ReferenceKey nutrient;
  final double amount;
  final double reference;

  /// Said under the bar.
  final String? below;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final name = t('nutrients.names.${nutrient.wire}');
    return Gaps(6, [
      Row(
        crossAxisAlignment: CrossAxisAlignment.baseline,
        textBaseline: TextBaseline.alphabetic,
        spacing: 12,
        children: [
          Expanded(child: Text(name, style: context.body)),
          Text(
            t('nutrients.ofReference', {
              'value': formatNutrient(amount),
              'reference': formatNutrient(reference),
              'unit': ref.watch(contentProvider).nutrientUnits[nutrient.wire],
            }),
            style: context.smallMuted.copyWith(fontFeatures: tabular),
          ),
        ],
      ),
      FoodBar(amount / reference, label: name),
      if (below case final below?) Text(below, style: context.smallMuted),
    ]);
  }
}
