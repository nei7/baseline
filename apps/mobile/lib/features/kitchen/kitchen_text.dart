/// Amounts and times as a person says them in a kitchen: "220 g · 4 sztuki", "15 g · 1½ łyżki".
library;

import '../../api/schema.g.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';

final _parts = {0.25: '¼', 0.5: '½', 0.75: '¾'};

String _count(double count) {
  final whole = count.floor();
  final part = _parts[count - whole];
  if (part == null) return formatDecimal(count);
  return whole == 0 ? part : '$whole$part';
}

String measureText(KitchenMeasure measure) => '${_count(measure.count)} ${t('recipes.units.${measure.unit.wire}', const {}, measure.count)}';

String gramsText(double grams) => grams >= 1000 ? '${formatDecimal(grams / 1000)} kg' : '${formatDecimal(grams, 1)} g';

String amountText(double? grams, KitchenMeasure? measure) => [if (grams != null) gramsText(grams), if (measure != null) measureText(measure)].join(' · ');

/// How long something takes; half a minute is written as one.
String timeText(double minutes) => minutes == minutes.truncate() ? formatMinutes(minutes.toInt()) : '${formatDecimal(minutes)} min';

String portionText(Macros portion, [int digits = 0]) => t('nutrition.add.portion', {
  'kcal': formatDecimal(portion.kcal, 0),
  'protein': formatDecimal(portion.proteinG, digits),
  'fat': formatDecimal(portion.fatG, digits),
  'carbs': formatDecimal(portion.carbsG, digits),
});
