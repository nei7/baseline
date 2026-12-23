/// The numbers of a person's own aims that the form needs. Whether an aim is met, how far it is and
/// what it earns says only the server (packages/shared/src/domain/aims.ts): none of that has a
/// version here, on purpose.
library;

import '../api/schema.g.dart';
import 'basics.dart';

/// What the number of an aim may be, the step it is set in, and what the form begins with.
typedef AimAmount = ({double min, double max, double step, double start});

/// An aim of a day or of a week, the area its points go to, and its number. Without a number the
/// aim goes by the target of the food diary on that day.
typedef AimRule = ({SummaryKind period, Area area, AimAmount? amount});

const aimRules = <AimKind, AimRule>{
  // Hours asleep.
  AimKind.sleepHours: (period: SummaryKind.day, area: Area.mind, amount: (min: 4, max: 12, step: 0.25, start: 8)),
  // The hour to be asleep by, in minutes since midnight on the clock of the person.
  AimKind.bedtime: (period: SummaryKind.day, area: Area.mind, amount: (min: 0, max: 24 * 60 - 5, step: 5, start: 23 * 60)),
  AimKind.steps: (period: SummaryKind.day, area: Area.strength, amount: (min: 1000, max: 50000, step: 500, start: 8000)),
  AimKind.workouts: (period: SummaryKind.week, area: Area.strength, amount: (min: 1, max: 7, step: 1, start: 3)),
  AimKind.protein: (period: SummaryKind.day, area: Area.nutrition, amount: null),
  AimKind.energy: (period: SummaryKind.day, area: Area.nutrition, amount: null),
  // Days with something in the food diary.
  AimKind.foodDays: (period: SummaryKind.week, area: Area.nutrition, amount: (min: 1, max: 7, step: 1, start: 5)),
};

/// The number one step up or down from another, for the buttons of the form: always one the server
/// takes. An hour goes round midnight, everything else stops at its ends. Nothing for an aim
/// without a number of its own.
double? steppedAim(AimKind kind, double? amount, int steps) {
  final rule = aimRules[kind]!.amount;
  if (rule == null) return null;
  final from = amount ?? rule.start;
  final count = jsRound((from - rule.min) / rule.step).toInt() + steps;
  final most = jsRound((rule.max - rule.min) / rule.step).toInt();
  final place = kind == AimKind.bedtime ? (count % (most + 1) + most + 1) % (most + 1) : count.clamp(0, most);
  return rule.min + place * rule.step;
}
