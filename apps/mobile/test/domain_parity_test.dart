/// The rules written in Dart have to answer every question the way the TypeScript ones did. The
/// questions and the answers come from apps/web/scripts/export-mobile.ts.
library;

import 'dart:convert';
import 'dart:io';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/aims.dart';
import 'package:baseline/domain/assistant.dart';
import 'package:baseline/domain/barcode.dart';
import 'package:baseline/domain/body.dart';
import 'package:baseline/domain/chart.dart';
import 'package:baseline/domain/coding_view.dart';
import 'package:baseline/domain/content.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/food_score.dart';
import 'package:baseline/domain/habit_rule_form.dart';
import 'package:baseline/domain/habit_rule_text.dart';
import 'package:baseline/domain/habit_rules.dart';
import 'package:baseline/domain/habits.dart';
import 'package:baseline/domain/ids.dart';
import 'package:baseline/domain/kitchen.dart';
import 'package:baseline/domain/load.dart';
import 'package:baseline/domain/meal_plans.dart';
import 'package:baseline/domain/muscles.dart';
import 'package:baseline/domain/night_charts.dart';
import 'package:baseline/domain/night_detail.dart';
import 'package:baseline/domain/nights.dart';
import 'package:baseline/domain/notices.dart';
import 'package:baseline/domain/nutrition.dart';
import 'package:baseline/domain/pictures.dart';
import 'package:baseline/domain/planner.dart';
import 'package:baseline/domain/progress.dart';
import 'package:baseline/domain/scores.dart';
import 'package:baseline/domain/signals.dart';
import 'package:baseline/domain/time_view.dart';
import 'package:baseline/domain/training.dart';
import 'package:baseline/domain/weeks.dart';
import 'package:baseline/domain/words.dart';
import 'package:baseline/domain/youtube.dart';
import 'package:baseline/features/assistant/week_text.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:timezone/data/latest_all.dart' as zones;

List<T> list<T>(Object? value, T Function(Json json) make) => [for (final item in value! as List) make(item as Json)];
double? number(Object? value) => (value as num?)?.toDouble();
List<double> numbers(Object? value) => (value! as List).map((item) => (item as num).toDouble()).toList();
KitchenMeasure? measure(Object? value) => value == null ? null : KitchenMeasure.fromJson(value as Json);
PlanAmount planAmount(Object? value) => (portions: number((value! as Json)['portions']), grams: number((value as Json)['grams']));
PerformedSet performed(Json json) => PerformedSet(
  type: SetType.of(json['type']),
  weightKg: number(json['weightKg']),
  reps: json['reps'] as int?,
  rir: json['rir'] as int?,
  durationSec: json['durationSec'] as int?,
  completed: json['completed'] as bool,
);
DoneSession session(Json json) => DoneSession(workoutId: json['workoutId'] as String, date: json['date'] as String, sets: list(json['sets'], performed));
DayValue dayValue(Json json) => (date: json['date'] as String, value: number(json['value'])!);
List<Json> dayValues(List<DayValue> points) => [
  for (final (:date, :value) in points) {'date': date, 'value': value},
];
NightValue nightNumber(Json json) => (date: json['date'] as String, tracker: json['tracker'] as String, value: number(json['value']));
UsualRange usual(Object? value) => (low: number((value! as Json)['low'])!, high: number((value as Json)['high'])!);
Json axisOf(Axis axis) => {
  'domain': [axis.low, axis.high],
  'ticks': axis.ticks,
};
Json meanOf(NightsMean mean) => {'mean': mean.mean, 'nights': mean.nights};
Json least((double, double) range) => {'min': range.$1, 'max': range.$2};
Json suggestion(Suggestion value) => {'weightKg': value.weightKg, 'reps': value.reps, 'reason': value.reason.wire};
List<String> itemIds(List<PlannerItem> items) => [for (final item in items) item.id];
// Habits kept by a rule.
HabitRule? ruleOf(Object? value) => value == null ? null : HabitRule.fromJson(value as Json);
Ruled ruled(Object? value) => (kind: HabitKind.of((value! as Json)['kind']), target: number((value as Json)['target']), rule: ruleOf(value['rule']));
ConditionDraft conditionDraft(Json json) => ConditionDraft(
  of: json['of'] as String,
  limit: RuleLimit.values.byName(json['limit'] as String),
  amount: json['amount'] as String,
  when: RuleWhen.values.byName(json['when'] as String),
  from: json['from'] as int,
  to: json['to'] as int,
  within: json['within'] as int,
  only: (json['only'] as List).cast<String>(),
);
RuleDraft ruleDraft(Object? value) =>
    RuleDraft(on: (value! as Json)['on'] as bool, weekly: (value as Json)['weekly'] as bool, all: list(value['all'], conditionDraft));
List<HabitCount>? countsOf(Object? value) => value == null ? null : list((value as Json)['parts'], HabitCount.fromJson);
Json problemOf(FieldProblem problem) => {'name': problem.name, 'key': problem.key, 'named': ?problem.named};

/// An answer for each kind of habit, by the kind: most questions about rules are asked of all four.
Json byKind(Object? Function(HabitKind kind) answer) => {for (final kind in HabitKind.values) kind.wire: answer(kind)};

String Function() countedIds() {
  var count = 0;
  return () => 'new${(++count).toString().padLeft(3, '0')}';
}

void main() {
  final cases = jsonDecode(File('test/fixtures/domain.json').readAsStringSync()) as Json;
  Object? answerOf(String name) => ((cases[name] as List).single as Json)['result'];
  final exercises = list(answerOf('exercises'), Exercise.fromJson);
  final byId = {for (final item in exercises) item.id: item};

  setUpAll(() async {
    zones.initializeTimeZones();
    await initializeDateFormatting('pl');
  });

  // What a rule of a habit is made of, and the texts it is said in: both as the app ships them.
  final table = Content.fromJson(jsonDecode(File('assets/content/content.json').readAsStringSync()) as Json).ruleTable;
  final words = Texts([jsonDecode(File('assets/i18n/pl.json').readAsStringSync()) as Json]);
  String say(String key, [Map<String, Object?> named = const {}, num? count]) => words.text(key, named, count);
  List<String> said(List<Words> lines) => [for (final line in lines) wordsText(line, say)];
  List<Json> keys(List<Words> lines) => [for (final line in lines) line.toJson()];

  final answers = <String, Object? Function(List<dynamic> args)>{
    'addDays': (a) => addDays(a[0] as String, a[1] as int),
    'isoWeekday': (a) => isoWeekday(a[0] as String),
    'startOfIsoWeek': (a) => startOfIsoWeek(a[0] as String),
    'diffDays': (a) => diffDays(a[0] as String, a[1] as String),
    'yearStart': (a) => yearStart(a[0] as String),
    'monthGrid': (a) => monthGrid(a[0] as String),
    'shiftMonth': (a) => shiftMonth(a[0] as String, a[1] as int),
    'ageOn': (a) => ageOn(a[0] as String, a[1] as String),
    'localDateAt': (a) => localDateAt(DateTime.parse(a[0] as String), a[1] as String, a[2] as int),
    'newId': (a) => newId(a[0] as int, (bytes) => bytes.fillRange(0, bytes.length, a[1] as int)),
    'weekdayShort': (a) => weekdayShort(a[0] as int),
    'weekdayLong': (a) => weekdayLong(a[0] as int),
    'parseDecimal': (a) => switch (parseDecimal(a[0] as String)) {
      final value? when value.isNaN => 'NaN',
      final value => value,
    },
    'formatDecimal': (a) => formatDecimal(a[0] as num?, a[1] as int),
    'polishPlural': (a) => polishPlural(a[0] as num, a[1] as int),
    'formatMinutes': (a) => formatMinutes(a[0] as int),
    'formatClock': (a) => formatClock(a[0] as num),
    'musclesAtWork': (a) => [
      for (final (:muscle, :share) in musclesAtWork(Exercise.fromJson(a[0] as Json))) {'muscle': muscle.wire, 'share': share},
    ],
    'exerciseFilmSearch': (a) => exerciseFilmSearch(a[0] as String),
    'youtubeLink': (a) => youtubeLink(a[0] as String),
    'timeRange': (a) => timeRange((a[0] as Json)['time'] as String?, (a[0] as Json)['durationMin'] as int?),
    'endTime': (a) => endTime(a[0] as String, a[1] as int),
    'niceAxis': (a) => axisOf(niceAxis(number(a[0])!, number(a[1])!, a[2] as int)),
    'linearScale': (a) {
      final (domain, range) = (numbers(a[0]), numbers(a[1]));
      return linearScale((domain[0], domain[1]), (range[0], range[1]))(number(a[2])!);
    },
    'nearestIndex': (a) => nearestIndex(numbers(a[0]), number(a[1])!),
    'mentionsSelfHarm': (a) => mentionsSelfHarm(a[0] as String),
    'withLocalLog': (a) => withLocalLog(
      TodayHabit.fromJson(a[0] as Json),
      a[1] as String,
      a[2] == null ? null : HabitLogInput.fromJson(a[2] as Json),
      DateTime.utc(2026, 12, 17, 10),
    ).toJson(),
    'habitTargetProblem': (a) => habitTargetProblem(
      kind: HabitKind.of((a[0] as Json)['kind']),
      target: number((a[0] as Json)['target']),
      minimalTarget: number((a[0] as Json)['minimalTarget']),
    )?.name,
    'isDueOn': (a) => isDueOn(HabitSchedule.fromJson(a[0] as Json), a[1] as String),
    'stepFor': (a) => stepFor(HabitKind.of(a[0]), number(a[1])),
    'inboxTasks': (a) => itemIds(inboxTasks(list(a[0], PlannerItem.fromJson))),
    'earlierTasks': (a) => itemIds(earlierTasks(list(a[0], PlannerItem.fromJson), a[1] as String)),
    'planBetween': (a) => planBetween(list(a[0], PlannerItem.fromJson), a[1] as String, a[2] as String).map(
      (date, found) => MapEntry(date, [
        for (final entry in found) [entry.item.id, entry.repeated],
      ]),
    ),
    'occurrencesBetween': (a) => occurrencesBetween(a[0] as String, a[1] == null ? null : Repeat.fromJson(a[1] as Json), a[2] as String, a[3] as String),
    'suggestNext': (a) => suggestion(suggestNext(Prescription.fromJson(a[0] as Json), list(a[1], session))),
    'findStall': (a) => switch (findStall(list(a[0], session), a[1] as String)) {
      null => null,
      final stall => {'since': stall.since, 'sessions': stall.sessions},
    },
    'lighterSession': (a) => switch (lighterSession(Prescription.fromJson(a[0] as Json), list(a[1], session))) {
      null => null,
      final lighter => {'weightKg': lighter.weightKg, 'reps': lighter.reps},
    },
    'sessionBests': (a) => sessionBests(list(a[0], performed), Tracking.of(a[1]), number(a[2])).toJson(),
    'newRecords': (a) => [
      for (final record in newRecords('', Bests.fromJson(a[0] as Json), Bests.fromJson(a[1] as Json))) record.toJson()..remove('exerciseId'),
    ],
    'effectiveLoad': (a) => effectiveLoad(Tracking.of(a[0]), number(a[1]), number(a[2])),
    'nextPlanDay': (a) => nextPlanDay(
      list(a[0], (json) => json),
      a[1] as int,
      a[2] as String?,
      idOf: (day) => day['id'] as String,
      weekdaysOf: (day) => (day['weekdays'] as List).cast<int>(),
    )?['id'],
    'searchExercises': (a) => [
      for (final found in searchExercises(
        exercises,
        query: a[1] as String,
        place: a[2] == null ? null : MusclePlace(a[2] as String),
        equipment: a[3] == null ? null : Equipment.of(a[3]),
        kind: a[4] == null ? null : ExerciseKind.values.byName(a[4] as String),
      ))
        found.id,
    ],
    'musclePlaces': (_) => [
      for (final (:place, :depth) in musclePlaces) {'place': place.wire, 'depth': depth},
    ],
    'mainPlaces': (a) => [for (final place in mainPlaces(Exercise.fromJson(a[0] as Json))) place.wire],
    'partsWithin': (a) => [
      for (final part in partsWithin((a[0] as List).map(MusclePart.of), [...(a[1] as List).map(Muscle.of)])) part.wire,
    ],
    'exerciseKind': (a) => kindOf(Exercise.fromJson(a[0] as Json)).name,
    'timedTarget': (a) => timedTarget(a[0] as int?, a[1] as int?, a[2] == null ? null : Prescription.fromJson(a[2] as Json), ExerciseCategory.of(a[3])),
    'finishedWorkout': (a) => finishedWorkout(Workout.fromJson(a[0] as Json), DateTime.parse(a[1] as String)).toJson(),
    'workoutTotals': (a) {
      final totals = workoutTotals(Workout.fromJson(a[0] as Json), byId);
      return {'sets': totals.sets, 'volumeKg': totals.volumeKg, 'minutes': totals.minutes};
    },
    'recordsOfWorkout': (a) => [
      for (final record in recordsOfWorkout(Workout.fromJson(a[0] as Json), TrainingPack.fromJson(a[1] as Json), byId)) record.toJson(),
    ],
    'withFinishedWorkout': (a) => withFinishedWorkout(TrainingPack.fromJson(a[0] as Json), Workout.fromJson(a[1] as Json), byId).toJson(),
    'exerciseGuide': (a) {
      final guide = exerciseGuide(
        a[0] == null ? null : Prescription.fromJson(a[0] as Json),
        Tracking.of(a[1]),
        ExerciseHistory.fromJson(a[2] as Json),
        a[3] as String,
      );
      return {
        'last': guide.last == null ? null : {'date': guide.last!.date, 'text': guide.last!.text},
        'suggestion': guide.suggestion == null ? null : suggestion(guide.suggestion!),
        'lighter': switch (guide.lighter) {
          null => null,
          final lighter => {'since': lighter.since, 'sessions': lighter.sessions, 'weightKg': lighter.weightKg, 'reps': lighter.reps},
        },
      };
    },
    'newWorkout': (a) {
      final args = a[0] as Json;
      return newWorkout(
        id: args['id'] as String,
        date: args['date'] as String,
        now: DateTime.parse(args['now'] as String),
        name: args['name'] as String,
        programId: (args['program'] as Json?)?['id'] as String?,
        day: args['day'] == null ? null : ProgramDay.fromJson(args['day'] as Json),
        bodyweightKg: number(args['bodyweightKg']),
        makeId: countedIds(),
      ).toJson();
    },
    'weightTrend': (a) => [
      for (final point in weightTrend(list(a[0], (json) => Weighing(json['date'] as String, number(json['value'])!))))
        {'date': point.date, 'value': point.value, 'trend': point.trend},
    ],
    'weeklyRate': (a) =>
        switch (weeklyRate(list(a[0], (json) => TrendPoint(json['date'] as String, number(json['value'])!, number(json['trend'])!)), a[1] as String)) {
          null => null,
          final rate => {'perWeek': rate.perWeek, 'days': rate.days},
        },
    'barcodeOf': (a) => barcodeOf(a[0] as String),
    'portionOf': (a) => portionOf(Macros.fromJson(a[0] as Json), number(a[1])!).toJson(),
    'sumMacros': (a) => sumMacros(list(a[0], Macros.fromJson)).toJson(),
    'dishPer100': (a) {
      final dish = dishPer100(
        list(a[0], (json) {
          final per100 = json['per100'] as Json;
          return (
            per100: Macros.fromJson(per100),
            nutrients: (per100['nutrients'] as Json).map((key, value) => MapEntry(key, number(value)!)),
            grams: number(json['grams'])!,
          );
        }),
        number(a[1])!,
      );
      return {...dish.macros.toJson(), 'nutrients': dish.nutrients};
    },
    'suggestTargets': (a) {
      final input = a[0] as Json;
      final targets = suggestTargets(
        sex: Sex.of(input['sex']),
        ageYears: input['ageYears'] as int,
        heightCm: number(input['heightCm'])!,
        weightKg: number(input['weightKg'])!,
        activity: ActivityLevel.of(input['activity']),
        goal: WeightAim.of(input['goal']),
        ratePercent: number(input['ratePercent'])!,
        protein: number(input['proteinPerKg'])!,
        measuredKcal: number(input['measuredKcal']),
      );
      return {
        'kcal': targets.kcal,
        'proteinG': targets.proteinG,
        'fatG': targets.fatG,
        'carbsG': targets.carbsG,
        'fiberG': targets.fiberG,
        'restingKcal': targets.restingKcal,
        'maintenanceKcal': targets.maintenanceKcal,
        'raisedToResting': targets.raisedToResting,
      };
    },
    'scaleAmount': (a) {
      final amount = scaleAmount((grams: number((a[0] as Json)['grams'])!, measure: measure((a[0] as Json)['measure'])), number(a[1])!);
      return {'grams': amount.grams, 'measure': amount.measure?.toJson()};
    },
    'kitchenName': (a) => kitchenName(a[0] as String),
    'scoreBand': (a) => scoreBand(a[0] as int).name,
    'formatNutrient': (a) => formatNutrient(number(a[0])!),
    'nutrientGroups': (a) {
      final asked = a[0] as Json;
      List<ReferenceKey> keys(String name) => [for (final key in asked[name] as List) ReferenceKey.of(key)];
      return [
        for (final group in nutrientGroups(
          nutrients: [for (final one in asked['nutrients'] as List) NutrientAmount.fromJson(one as Json)],
          added: keys('added'),
          unknown: keys('unknown'),
        ))
          {
            'key': group.key,
            'rows': [
              for (final row in group.rows) {'key': row.key.wire, 'amount': row.amount, 'share': row.share},
            ],
            'first': group.first,
            'traces': [for (final key in group.traces) key.wire],
            'added': [for (final key in group.added) key.wire],
            'unknown': [for (final key in group.unknown) key.wire],
          },
      ];
    },
    'aisleOf': (a) => aisleOf((a[0] as Json)['name'] as String, (a[0] as Json)['category'] == null ? null : FoodCategory.of((a[0] as Json)['category'])).name,
    'splitSteps': (a) => splitSteps(a[0] as String),
    'addToShopping': (a) => [
      for (final MapEntry(:key, :value) in addToShopping(
        list(a[0], (json) => ShoppingItem.fromJson({'updatedAt': json['createdAt'], ...json})),
        list(
          a[1],
          (json) => (
            foodId: json['foodId'] as String,
            name: json['name'] as String,
            category: json['category'] == null ? null : FoodCategory.of(json['category']),
            grams: number(json['grams'])!,
            measure: measure(json['measure']),
          ),
        ),
        countedIds(),
      ).entries)
        {'id': key, ...value.toJson()},
    ],
    'averageDay': (a) => averageDay(list(a[0], MealPlanDay.fromJson))?.toJson(),
    'withAmount': (a) => withAmount(MealPlanItem.fromJson(a[0] as Json), planAmount(a[1])).toJson(),
    'planItemOf': (a) => planItemOf(
      Food.fromJson({'source': 'custom', 'nutrients': <String, Object?>{}, 'custom': true, 'archived': false, ...a[0] as Json}),
      planAmount(a[1]),
      MealSlot.of(a[2]),
    ).copyWith(id: '').toJson(),
    'planDaysOf': (a) => [for (final day in planDaysOf(list(a[0], MealPlanDay.fromJson))) day.toJson()],
    'besideTarget': (a) {
      final (:key, :kcal) = besideTarget(number(a[0])!, a[1] as int);
      return {'key': key.name, 'kcal': kcal};
    },
    'toBuy': (a) => [
      for (final food in toBuy(list(a[0], PlanIngredient.fromJson)))
        {'foodId': food.foodId, 'name': food.name, 'category': food.category?.wire, 'grams': food.grams, 'measure': food.measure?.toJson()},
    ],
    'dayStep': (a) => dayStep(a[0] as int),
    'sleepHoursOf': (a) => sleepHoursOf(a[0] as int),
    'usualRange': (a) {
      final night = a[1] as Json;
      final range = usualRange(list(a[0], nightNumber), date: night['date'] as String, tracker: night['tracker'] as String);
      return range == null ? null : {'low': range.low, 'high': range.high};
    },
    'weeklyMeans': (a) => dayValues(weeklyMeans(list(a[0], dayValue))),
    'nightLines': (a) {
      final (:weekly, :lines) = nightLines(list(a[0], nightNumber));
      return {
        'weekly': weekly,
        'lines': [
          for (final (:tracker, :points) in lines) {'tracker': tracker, 'points': dayValues(points)},
        ],
      };
    },
    'nightText': (a) => nightText(NightNumber.values.byName(a[0] as String), number(a[1])!),
    'usualText': (a) => usualText(NightNumber.values.byName(a[0] as String), usual(a[1])),
    'minuteText': (a) => minuteText(a[0] as num),
    'amountText': (a) => amountText(a[0] as num),
    'zoneParts': (a) => [
      for (final (:zone, :minutes, :share) in zoneParts(ZoneMinutes.fromJson(a[0] as Json))) {'zone': zone.name, 'minutes': minutes, 'share': share},
    ],
    'loadFrom': (a) => loadFrom(a[0] as String),
    'loadBars': (a) => [
      for (final (:date, :index, :load, :measuredMin, :whole) in loadBars(list(a[0], LoadDay.fromJson), a[1] as String, a[2] as String))
        {'date': date, 'index': index, 'load': load, 'measuredMin': measuredMin, 'whole': whole},
    ],
    'scoresFrom': (a) => scoresFrom(a[0] as String),
    'ringShare': (a) => ringShare(a[0] as num?, a[1] as num),
    'dayClockText': (a) => dayClockText(a[0] as num),
    'stressBand': (a) => stressBand(a[0] as num).wire,
    'stressParts': (a) {
      final day = a[0] as Json;
      return [
        for (final (:band, :minutes, :share) in stressParts(lowMin: day['lowMin'] as int, midMin: day['midMin'] as int, highMin: day['highMin'] as int))
          {'band': band.wire, 'minutes': minutes, 'share': share},
      ];
    },
    'levelBars': (a) => [
      for (final (:piece, :level, :band) in levelBars([for (final level in a[0] as List) number(level)])) {'piece': piece, 'level': level, 'band': band.wire},
    ],
    'scoreBars': (a) => [
      for (final (:date, :index, :value, :band) in scoreBars(
        list(a[0], ScoreDay.fromJson),
        ScoreKind.values.byName(a[1] as String),
        a[2] as String,
        a[3] as String,
      ))
        {'date': date, 'index': index, 'value': value, 'band': band},
    ],
    'aimShare': (a) {
      final aim = a[0] as Json;
      return aimShare(kind: AimKind.of(aim['kind']), value: number(aim['value']), target: number(aim['target']));
    },
    'choicesFor': (a) => [for (final tracker in choicesFor(list(a[0], Tracker.fromJson), Signal.of(a[1]))) tracker.id],
    'stepLines': (a) => [
      for (final (:tracker, :points) in stepLines(list(a[0], StepDay.fromJson), list(a[1], Tracker.fromJson)))
        {'tracker': tracker, 'points': dayValues(points)},
    ],
    'stageRuns': (a) => [
      for (final (:stage, :from, :to) in stageRuns(a[0] as String)) {'stage': stage.letter, 'from': from, 'to': to},
    ],
    'awakenings': (a) => awakenings(a[0] as String),
    'awakeMinOf': (a) => awakeMinOf(Night.fromJson(a[0] as Json)),
    'asleepShareOf': (a) => asleepShareOf(Night.fromJson(a[0] as Json)),
    'clockMinutes': (a) => clockMinutes(DateTime.parse(a[0] as String), a[1] as String),
    'missingMinOf': (a) => missingMinOf(a[0] as String),
    'latelyAndBefore': (a) {
      final night = a[1] as Json;
      final found = latelyAndBefore(list(a[0], nightNumber), date: night['date'] as String, tracker: night['tracker'] as String);
      return found == null ? null : {'lately': meanOf(found.lately), 'before': meanOf(found.before)};
    },
    'clockText': (a) => clockText(a[0] as num),
    'nightValue': (a) => nightValue(Night.fromJson(a[0] as Json), NightNumber.values.byName(a[1] as String), a[2] as String),
    'stageMinutes': (a) => stageMinutes(Night.fromJson(a[0] as Json))?.map((stage, minutes) => MapEntry(stage.name, minutes)),
    // The web names the colours of the rows; here a row says which step of the hue it has, or that it is grey.
    'stageRows': (a) => [
      for (final (:stage, :hue) in stageRows(a[0] as String))
        [stage.letter, stage.name, hue == null ? 'var(--ui-border-accented)' : 'var(--stage-${hue.name})'],
    ],
    'meanPulse': (a) => meanPulse((a[0] as List).cast<int?>()),
    'hourMarks': (a) =>
        hourMarks(DateTime.parse(a[0] as String).millisecondsSinceEpoch, DateTime.parse(a[1] as String).millisecondsSinceEpoch, a[2] as String, a[3] as int),
    'stageColumns': (a) {
      final (:weekly, :columns) = stageColumns(list(a[0], Night.fromJson), a[1] as String);
      return {
        'weekly': weekly,
        'columns': [
          for (final (:date, :minutes) in columns) {'date': date, 'minutes': minutes.map((stage, value) => MapEntry(stage.name, value))},
        ],
      };
    },
    'hoursBars': (a) => [
      for (final (:date, :from, :to) in hoursBars(list(a[0], Night.fromJson), a[1] as String, a[2] as String)) {'date': date, 'from': from, 'to': to},
    ],
    'clockAxis': (a) => axisOf(clockAxis(number(a[0])!, number(a[1])!)),
    'hoursAxis': (a) => axisOf(hoursAxis(number(a[0])!)),
    'noticeActions': (a) => [for (final action in noticeActions(NoticeKind.values.byName(a[0] as String), minimal: a[1] as bool)) action.name],
    'hasMinimal': (a) => hasMinimal(Habit.fromJson(a[0] as Json)),
    'habitWaits': (a) => habitWaits(TodayHabit.fromJson(a[0] as Json)),
    'laterAt': (a) => laterAt(a[0] as String, a[1] as int),
    'intoDay': (a) => intoDay(a[0] as String, a[1] as int),
    'buttonLog': (a) => buttonLog(TodayHabit.fromJson(a[0] as Json), NoticeAction.values.byName(a[1] as String))?.toJson(),
    'buttonsNow': (a) => [
      for (final action in buttonsNow(
        NoticeKind.values.byName(a[0] as String),
        item: a[1] == null ? null : TodayHabit.fromJson(a[1] as Json),
        comesBack: a[2] as bool,
      ))
        action.name,
    ],
    'weekAt': (a) => weekAt(a[0] as String?, a[1] as String),
    'countedTo': (a) => countedTo(a[0] as String, a[1] as String),
    'areasOf': (a) => [for (final area in areasOf(WeekFacts.fromJson(a[0] as Json))) area.name],
    'weekDue': (a) => weekDue(DateTime.parse(a[0] as String), timeZone: a[1] as String, dayStartHour: a[2] as int, time: a[3] as String),
    'ruleProblem': (a) =>
        byKind((kind) => ruleProblem(table, kind: kind, rule: ruleOf(a[0]), schedule: HabitSchedule.fromJson(a[1] as Json), minimalTarget: number(a[2]))),
    'mostOf': (a) => mostOf(table.sources[a[0]]!, weekly: a[1] as bool),
    'normalRule': (a) => normalRule(ruleOf(a[0])!).toJson(),
    'ruleOfAuto': (a) => ruleOfAuto(a[0] == null ? null : HabitAuto.fromJson(a[0] as Json))?.toJson(),
    'autoOfRule': (a) => byKind((kind) => autoOfRule(kind, ruleOf(a[0]))?.toJson()),
    'isAtMost': (a) => isAtMost(kind: HabitKind.of((a[0] as Json)['kind']), rule: ruleOf((a[0] as Json)['rule'])),
    'ruleNotes': (a) => ruleNotes(kind: HabitKind.of((a[0] as Json)['kind']), rule: ruleOf((a[0] as Json)['rule'])),
    'overMidnight': (a) => overMidnight(HabitCondition.fromJson(a[0] as Json)),
    'ruleSourcesFor': (a) => sourcesFor(table, HabitKind.of(a[0]), weekly: a[1] as bool),
    'ruleLimitsFor': (a) => [for (final limit in limitsFor(table.sources[a[0]]!)) limit.name],
    'ruleUnitOf': (a) => ruleUnitOf(a[0] as String, table.sources[a[0]]!),
    'ruleWhensFor': (a) => [for (final when in whensFor(table.sources[a[0]]!, weekly: a[1] as bool)) when.name],
    'newCondition': (a) => newCondition(table, a[0] as String, weekly: a[1] as bool).toJson(),
    'withSource': (a) => withSource(table, conditionDraft(a[0] as Json), a[1] as String, weekly: a[2] as bool).toJson(),
    'canBeWeekly': (a) => canBeWeekly(table, list(a[0], conditionDraft)),
    'draftOf': (a) => byKind((kind) => draftOf(table, ruleOf(a[0]), kind).toJson()),
    'fittedDraft': (a) => byKind((kind) => fittedDraft(table, ruleDraft(a[0]), kind).toJson()),
    'readDraft': (a) => byKind((kind) {
      final (:rule, :problems) = readDraft(table, ruleDraft(a[0]), kind);
      return {
        'rule': rule?.toJson(),
        'problems': [for (final problem in problems) problemOf(problem)],
      };
    }),
    'fieldProblem': (a) => problemOf(fieldProblem(table, a[0] as String, ruleOf(a[1])!)),
    'tryChart': (a) {
      final (:bars, :line) = tryChart(list(a[0], HabitTryDay.fromJson), number(a[1]));
      return {
        'bars': [
          for (final bar in bars) {'date': bar.date, 'known': bar.known, 'kept': bar.kept, 'share': bar.share},
        ],
        'line': line,
      };
    },
    'ruleWords': (a) {
      final (habit, apps) = (ruled(a[0]), (a[1] as Json).cast<String, String>());
      return {
        'words': keys(ruleWords(table, habit, apps)),
        'said': said(ruleWords(table, habit, apps)),
        'threshold': switch (ruleThreshold(table, habit)) {
          null => null,
          (:final limit, :final amount, :final unit) => {'limit': limit.name, 'amount': amount, 'unit': unit.name},
        },
        'reads': habit.rule == null || readsRule(table, habit.rule!),
      };
    },
    'countedWords': (a) {
      final lines = countedWords(table, ruled(a[0]), countsOf(a[1]), past: a[2] as bool);
      return {'words': keys(lines), 'said': said(lines)};
    },
    'todayWords': (a) => keys(todayWords(table, ruled(a[0]), a[1] == null ? null : HabitCounted(value: null, final_: false, parts: countsOf(a[1])!))),
    'stillCounting': (a) => stillCounting(
      counted: (a[0] as Json)['counted'] == null ? null : HabitCounted.fromJson((a[0] as Json)['counted'] as Json),
      log: (a[0] as Json)['log'] == null ? null : HabitLog.fromJson((a[0] as Json)['log'] as Json),
    ),
    'ruleNeeds': (a) => ruleNeeds(table, ruleOf(a[0])!, list(a[1], HabitTryDay.fromJson)),
    'ruleAmountText': (a) => ruleAmountText(RuleUnit.values.byName(a[0] as String), number(a[1])!),
    'ruleUsualText': (a) => ruleUsualText(RuleUnit.values.byName(a[0] as String), number(a[1])!),
    'habitRuleConstants': (_) => {
      'NEAR': nearSides,
      'TRY_DAYS': tryDays,
      'UNITS': [for (final unit in RuleUnit.values) unit.name],
    },
    // The card that links WakaTime, and the part of a week about the phone and coding.
    'problemKey': (a) => problemKey(a[0] as String?),
    'refusalKey': (a) => refusalKey(a[0] as String?),
    'codingToken': (a) => codingToken(a[0] as String),
    'minutesRange': (a) => minutesRange(WeekTimeRange.fromJson(a[0] as Json)),
    'weekTimeNumbers': (a) => [
      for (final number in weekTimeNumbers(WeekFacts.fromJson(a[0] as Json)))
        {
          'key': number.key,
          'value': number.value,
          'aside': switch (number.aside) {
            null => null,
            (:final kind, :final value) => {'kind': kind.name, 'value': value},
          },
          'before': number.before,
        },
    ],
    'constants': (_) => {
      'PASSWORD_MIN_LENGTH': passwordMinLength,
      'BAND_FROM': {for (final band in ScoreBand.values) band.name: bandFrom[band]},
      'LOW_SHARE': lowShare,
      'FAIR_COVERAGE': fairCoverage,
      'MAX_RATE_PERCENT': maxRatePercent.map((key, value) => MapEntry(key.wire, value)),
      'PROTEIN_PER_KG': {'min': proteinPerKg.min, 'max': proteinPerKg.max, 'default': proteinPerKg.start},
      'MAX_STEPS': maxSteps,
      'MAX_STEP_LENGTH': maxStepLength,
      'DEFAULT_TARGET_RIR': defaultTargetRir,
      'MAX_EXERCISE_STEPS': maxExerciseSteps,
      'MAX_PICTURE_LENGTH': maxPictureLength,
      'PICTURE_EDGE': pictureEdge,
      'STALL_DAYS': stallDays,
      'STALL_SESSIONS': stallSessions,
      'SESSIONS_AT_HAND': sessionsAtHand,
      'TAP_WATER': tapWater,
      'MAX_PLAN_DAYS': maxPlanDays,
      'AISLES': [for (final aisle in Aisle.values) aisle.name],
      'DEFAULT_REST_SEC': defaultRestSec,
      'DEFAULT_ALLOW': defaultAllow.toJson(),
      'NIGHT_RANGES': {'restingHr': least(restingHrRange), 'hrvMs': least(hrvRange), 'breathsPerMin': least(breathsRange)},
      'MAX_NIGHT_MINUTES': maxNightMinutes,
      'USUAL_WINDOW_DAYS': usualWindowDays,
      'USUAL_MIN_NIGHTS': usualMinNights,
      'COUNTED_HERE': countedHerePrefix,
      'SHORTEST_NIGHT_MIN': shortestNightMin,
      'WEEKS_FROM_DAYS': weeksFromDays,
      'WEEK_MIN_NIGHTS': weekMinNights,
      'WHOOP_EXPORT': whoopExport,
      'LOAD_DAYS': loadDays,
      'WHOLE_DAY_MIN': wholeDayMin,
      'RESTING_MIN_NIGHTS': restingMinNights,
      'RECENT_MIN_DAYS': recentMinDays,
      'BEFORE_MIN_DAYS': beforeMinDays,
      'OWN_HIGHEST_RANGE': {'min': ownHighestRange.$1, 'max': ownHighestRange.$2},
      'EFFORT_ZONES': [for (final zone in EffortZone.values) zone.name],
      'MOST_ACTIONS': mostActions,
      'LATER_MINUTES': laterMinutes,
      'NOTICE_KINDS': [for (final kind in NoticeKind.values) kind.name],
      'NOTICE_ACTIONS': [for (final action in NoticeAction.values) action.name],
      'REMINDER_ANSWERS': [for (final answer in reminderAnswers) answer.name],
      'HABIT_ANSWERS': [for (final answer in habitAnswers) answer.name],
      'HOURS': hoursInDay,
      'PIECE_MIN': pieceMin,
      'WORKOUT_PIECE_SEC': workoutPieceSec,
      'PULSE_RANGE': {'min': pulseRange.$1, 'max': pulseRange.$2},
      'CALM_HRV_RANGE': {'min': calmHrvRange.$1, 'max': calmHrvRange.$2},
      'MOST_STEPS_AN_HOUR': mostStepsAnHour,
      'PHONE_STEPS': phoneStepsPrefix,
      'STAGE_SEC': stageSec,
      'STAGES': {for (final stage in Stage.values) stage.name: stage.letter},
      'MAX_STAGES': maxStages,
      'AWAKENING_MIN': awakeningMin,
      'LATELY_DAYS': latelyDays,
      'LATELY_MIN_NIGHTS': latelyMinNights,
      'BARS_DAYS': barsDays,
      'SCORE_DAYS': scoreDays,
      'STRAIN_MOST': strainMost,
      'STRESS_MOST': stressMost,
      'REGULAR_MIN_NIGHTS': regularMinNights,
      'LEVEL_BANDS': [for (final band in LevelBand.values) band.wire],
      'STRAIN_BANDS': [for (final band in StrainBand.values) band.wire],
      'AIM_KINDS': [for (final kind in AimKind.values) kind.wire],
      'AIM_RULES': {
        for (final MapEntry(key: kind, value: rule) in aimRules.entries)
          kind.wire: {
            'period': rule.period.wire,
            'area': rule.area.wire,
            'amount': switch (rule.amount) {
              null => null,
              (:final min, :final max, :final step, :final start) => {'min': min, 'max': max, 'step': step, 'start': start},
            },
          },
      },
    },
    'exercises': (_) => [for (final item in exercises) item.toJson()],
    // Where a day went: the page „Czas”.
    'clockOf': (a) => clockOf(a[0] as num),
    'secondsText': (a) => secondsText(a[0] as num),
    'timeRows': (a) => [for (final row in timeRows(_timeDay(a[0])!, _timeDay(a[1]))) _timeRow(row)],
    'stretchTable': (a) => [
      for (final (:row, :label, :done, :span, :length) in stretchTable(timeRows(_timeDay(a[0])!, _timeDay(a[1]))))
        {'row': row, 'label': label, 'done': done, 'span': span, 'length': length},
    ],
    'hourTable': (a) => [
      for (final (:span, :screen, :unlocks, :steps) in hourTable(_timeDay(a[0])!)) {'span': span, 'screen': screen, 'unlocks': unlocks, 'steps': steps},
    ],
    'todayLines': (a) => [
      for (final (:kind, :text, :asOf) in todayLines(_timeDay(a[0]))) {'kind': kind.name, 'text': text, 'asOf': asOf},
    ],
    'rowName': (a) => _timeWords(rowName(TimeRowKind.values.byName((a[0] as Json)['kind'] as String), (a[0] as Json)['project'] as String?)),
    'dayTicks': (a) => dayTicks(a[0] as int),
    'timeAt': (a) {
      final day = _timeDay(a[0])!;
      return [
        for (final (:row, :label, :done, :span, :amount, :unlocks) in timeAt(timeRows(day, _timeDay(a[1])), day, a[2] as num, a[3] as num))
          {'row': row, 'label': label, 'done': done, 'span': span, 'amount': amount, 'unlocks': unlocks},
      ];
    },
    'dayFigures': (a) => [
      for (final (:kind, :text, :usual) in dayFigures(_timeDay(a[0])!, a[1] == null ? null : TimeUsual.fromJson(a[1] as Json)))
        {'kind': kind.name, 'text': text, 'usual': usual},
    ],
    'untilWords': (a) => switch (untilWords(a[0] as int, today: a[1] as bool)) {
      null => null,
      final words => _timeWords(words),
    },
    'aroundSleepWords': (a) => [for (final words in aroundSleepWords(a[0] == null ? null : AroundSleep.fromJson(a[0] as Json))) _timeWords(words)],
    'rankedBars': (a) => [
      for (final (:name, :seconds, :text, :share) in rankedBars([
        for (final item in (a[0] as List).cast<Json>()) (name: item['name'] as String, seconds: item['seconds'] as int),
      ]))
        {'name': name, 'seconds': seconds, 'text': text, 'share': share},
    ],
    'periodFrom': (a) => periodFrom(a[0] as String, TimePeriod.values.byName(a[1] as String)),
    'trendKinds': (a) => [for (final kind in trendKinds(list(a[0], TimeTotals.fromJson))) kind.name],
    'trendLine': (a) {
      final (:weekly, :points) = trendLine(list(a[0], TimeTotals.fromJson), TrendKind.values.byName(a[1] as String), a[2] as String, weeks: a[3] as bool);
      return {'weekly': weekly, 'points': dayValues(points)};
    },
    'trendBand': (a) => switch (trendBand(TimeUsual.fromJson(a[0] as Json), TrendKind.values.byName(a[1] as String))) {
      null => null,
      (:final low, :final high) => {'low': low, 'high': high},
    },
    'hourMeans': (a) => hourMeans(TimeReport.fromJson(a[0] as Json), TrendKind.values.byName(a[1] as String)),
    'weekdayMeans': (a) => weekdayMeans(TimeReport.fromJson(a[0] as Json), TrendKind.values.byName(a[1] as String)),
    'sideRows': (a) => [
      for (final (:kind, :trained, :rest) in sideRows(TimeTraining.fromJson(a[0] as Json)))
        {
          'kind': kind.name,
          'trained': {'text': trained.text, 'days': trained.days},
          'rest': {'text': rest.text, 'days': rest.days},
        },
    ],
    'knownSources': (a) {
      final (:screen, :coding) = knownSources(list(a[0], TimeTotals.fromJson), _timeDay(a[1]));
      return {'screen': screen, 'coding': coding};
    },
    'sourceHints': (a) {
      final known = a[0] as Json;
      final (:screen, :coding) = sourceHints((
        screen: known['screen'] as bool,
        coding: known['coding'] as bool,
      ), a[1] == null ? null : CodingLink.fromJson(a[1] as Json));
      return {'screen': screen, 'coding': coding};
    },
    'timeConstants': (_) => {
      'DAY_S': daySec,
      'HOUR_S': hourSec,
      'SAME_STRETCH_S': sameStretchSec,
      'FOCUS_MIN': focusMin,
      'GLANCE_S': glanceSec,
      'BEFORE_SLEEP_MIN': beforeSleepMin,
      'AFTER_WAKING_MIN': afterWakingMin,
      'USUAL_TIME_MIN_DAYS': usualTimeMinDays,
      'CODING_PROBLEMS': codingProblems,
      'PROJECT_ROWS': projectRows,
      'TIME_ROWS': [for (final kind in TimeRowKind.values) kind.name],
      'ROW_TONES': {for (final MapEntry(key: kind, value: tone) in rowTones.entries) kind.name: tone.name},
      'ROW_MARKS': {for (final MapEntry(key: kind, value: mark) in rowMarks.entries) kind.name: mark.name},
      'TIME_FIGURES': [for (final kind in TimeFigureKind.values) kind.name],
      'TODAY_KINDS': [for (final kind in TodayKind.values) kind.name],
      'TIME_PERIODS': {for (final period in TimePeriod.values) period.name: period.days},
      'TREND_KINDS': [for (final kind in TrendKind.values) kind.name],
      'SIDE_KINDS': [for (final kind in SideKind.values) kind.name],
    },
  };

  test('every rule with questions has an answer here, and the other way round', () {
    expect(answers.keys.toSet(), cases.keys.toSet());
  });

  for (final MapEntry(key: name, value: questions) in cases.entries) {
    test(name, () {
      for (final question in (questions as List).cast<Json>()) {
        final args = question['args'] as List;
        expect(answers[name]!(args), _same(question['result']), reason: '$name(${_short(args)})');
      }
    });
  }
}

String _short(Object? value) {
  final text = jsonEncode(value);
  return text.length > 1500 ? '${text.substring(0, 1500)}…' : text;
}

/// Equal all the way down. Numbers may differ in the last bits: some of them went through pow and log.
Matcher _same(Object? expected) => switch (expected) {
  final num value => value is int ? equals(value) : closeTo(value, value.abs() * 1e-12 + 1e-12),
  final List<dynamic> items => predicate<Object?>((actual) => _matches(actual, items), 'matches ${_short(items)}'),
  final Map<dynamic, dynamic> map => predicate<Object?>((actual) => _matches(actual, map), 'matches ${_short(map)}'),
  _ => equals(expected),
};

bool _matches(Object? actual, Object? expected) {
  if (expected is num) return actual is num && (actual - expected).abs() <= expected.abs() * 1e-12 + 1e-12;
  if (expected is List) {
    return actual is List &&
        actual.length == expected.length &&
        [for (var i = 0; i < expected.length; i++) _matches(actual[i], expected[i])].every((same) => same);
  }
  if (expected is Map) {
    return actual is Map &&
        actual.keys.toSet().containsAll(expected.keys) &&
        expected.keys.toSet().containsAll(actual.keys) &&
        expected.keys.every((key) => _matches(actual[key], expected[key]));
  }
  return actual == expected;
}

TimeDay? _timeDay(Object? value) => value == null ? null : TimeDay.fromJson(value as Json);
Json _timeWords(TimeWords words) => {'key': words.key, 'named': words.named, 'count': words.count};
Json _timeRow(TimeRow row) => {
  'kind': row.kind.name,
  'project': row.project,
  'stretches': [
    for (final (:from, :to, :label, :done) in row.stretches) {'from': from, 'to': to, 'label': label, 'done': done},
  ],
  'points': [
    for (final (:at, :label, :done) in row.points) {'at': at, 'label': label, 'done': done},
  ],
  'hours': row.hours,
  'total': row.total,
  'unreadFrom': row.unreadFrom,
};
