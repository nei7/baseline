// GENERATED from apps/api/openapi/openapi.json by packages/api-client/scripts/generate-dart.ts.
// Do not edit. After a change of the contract run `pnpm contract`.
// dart format off
// ignore_for_file: type=lint, unused_element, unnecessary_cast

typedef Json = Map<String, dynamic>;

/// A value that is sent under a name of its own.
abstract interface class Wire {
  String get wire;
}

/// The server sent something this version of the app does not know: the app is older than the server.
class ContractMismatch implements Exception {
  const ContractMismatch(this.type, this.value);
  final String type;
  final Object? value;
  @override
  String toString() => 'ContractMismatch: $type has no $value';
}

T _enumOf<T extends Wire>(List<T> values, Object? value, String type) {
  for (final item in values) {
    if (item.wire == value) return item;
  }
  throw ContractMismatch(type, value);
}

/// Marks a field that copyWith leaves as it is, so that null can mean null.
const Object _keep = Object();

/// A whole number is sent without a fraction, the way the web app sends it.
num _number(double value) => value == value.truncateToDouble() && value.abs() < 9007199254740992 ? value.toInt() : value;

String _segment(String value) => Uri.encodeComponent(value);
String _withQuery(String path, Map<String, String> query) => query.isEmpty ? path : '$path?${Uri(queryParameters: query).query}';

// ---- values ------------------------------------------------------------------------------------

enum HealthStatus implements Wire {
  ok('ok'),
  degraded('degraded');

  const HealthStatus(this.wire);
  @override
  final String wire;
  static HealthStatus of(Object? value) => _enumOf(values, value, 'HealthStatus');
}

enum DatabaseStatus implements Wire {
  ok('ok'),
  down('down');

  const DatabaseStatus(this.wire);
  @override
  final String wire;
  static DatabaseStatus of(Object? value) => _enumOf(values, value, 'DatabaseStatus');
}

enum ErrorCode implements Wire {
  validationError('validation_error'),
  unauthorized('unauthorized'),
  forbidden('forbidden'),
  notFound('not_found'),
  conflict('conflict'),
  rateLimited('rate_limited'),
  budgetExceeded('budget_exceeded'),
  unavailable('unavailable'),
  internalError('internal_error');

  const ErrorCode(this.wire);
  @override
  final String wire;
  static ErrorCode of(Object? value) => _enumOf(values, value, 'ErrorCode');
}

enum AppLocale implements Wire {
  pl('pl'),
  en('en');

  const AppLocale(this.wire);
  @override
  final String wire;
  static AppLocale of(Object? value) => _enumOf(values, value, 'AppLocale');
}

enum Sex implements Wire {
  female('female'),
  male('male');

  const Sex(this.wire);
  @override
  final String wire;
  static Sex of(Object? value) => _enumOf(values, value, 'Sex');
}

enum InviteState implements Wire {
  open('open'),
  used('used'),
  expired('expired');

  const InviteState(this.wire);
  @override
  final String wire;
  static InviteState of(Object? value) => _enumOf(values, value, 'InviteState');
}

enum AchievementKey implements Wire {
  activeDays('active_days'),
  comeback('comeback'),
  workouts('workouts'),
  foodDays('food_days'),
  checkins('checkins'),
  journalDays('journal_days'),
  habitDays('habit_days'),
  tasks('tasks');

  const AchievementKey(this.wire);
  @override
  final String wire;
  static AchievementKey of(Object? value) => _enumOf(values, value, 'AchievementKey');
}

enum Area implements Wire {
  strength('strength'),
  nutrition('nutrition'),
  mind('mind'),
  organisation('organisation');

  const Area(this.wire);
  @override
  final String wire;
  static Area of(Object? value) => _enumOf(values, value, 'Area');
}

enum ChallengeKey implements Wire {
  workouts('workouts'),
  foodDays('food_days'),
  checkins('checkins'),
  journalDays('journal_days'),
  habits('habits'),
  tasks('tasks');

  const ChallengeKey(this.wire);
  @override
  final String wire;
  static ChallengeKey of(Object? value) => _enumOf(values, value, 'ChallengeKey');
}

enum GoalKind implements Wire {
  weight('weight'),
  lift('lift');

  const GoalKind(this.wire);
  @override
  final String wire;
  static GoalKind of(Object? value) => _enumOf(values, value, 'GoalKind');
}

enum ReminderAnswerKind implements Wire {
  plan('plan'),
  workout('workout'),
  checkin('checkin'),
  habit('habit');

  const ReminderAnswerKind(this.wire);
  @override
  final String wire;
  static ReminderAnswerKind of(Object? value) => _enumOf(values, value, 'ReminderAnswerKind');
}

enum ReminderAnswer implements Wire {
  done('done'),
  minimal('minimal'),
  skip('skip'),
  later('later'),
  quiet('quiet');

  const ReminderAnswer(this.wire);
  @override
  final String wire;
  static ReminderAnswer of(Object? value) => _enumOf(values, value, 'ReminderAnswer');
}

enum DayMode implements Wire {
  normal('normal'),
  hard('hard');

  const DayMode(this.wire);
  @override
  final String wire;
  static DayMode of(Object? value) => _enumOf(values, value, 'DayMode');
}

enum HabitKind implements Wire {
  boolean('boolean'),
  quantity('quantity'),
  duration('duration'),
  limit('limit');

  const HabitKind(this.wire);
  @override
  final String wire;
  static HabitKind of(Object? value) => _enumOf(values, value, 'HabitKind');
}

enum JournalKind implements Wire {
  free('free'),
  morning('morning'),
  evening('evening'),
  threeGoodThings('three_good_things'),
  thoughtRecord('thought_record'),
  weeklyReview('weekly_review'),
  woop('woop');

  const JournalKind(this.wire);
  @override
  final String wire;
  static JournalKind of(Object? value) => _enumOf(values, value, 'JournalKind');
}

enum HabitLogStatus implements Wire {
  done('done'),
  minimal('minimal'),
  partial('partial'),
  missed('missed'),
  skipped('skipped');

  const HabitLogStatus(this.wire);
  @override
  final String wire;
  static HabitLogStatus of(Object? value) => _enumOf(values, value, 'HabitLogStatus');
}

enum StreakUnit implements Wire {
  days('days'),
  weeks('weeks');

  const StreakUnit(this.wire);
  @override
  final String wire;
  static StreakUnit of(Object? value) => _enumOf(values, value, 'StreakUnit');
}

enum HabitLogAction implements Wire {
  done('done'),
  minimal('minimal'),
  skipped('skipped');

  const HabitLogAction(this.wire);
  @override
  final String wire;
  static HabitLogAction of(Object? value) => _enumOf(values, value, 'HabitLogAction');
}

enum ExerciseCategory implements Wire {
  strength('strength'),
  powerlifting('powerlifting'),
  olympic('olympic'),
  strongman('strongman'),
  plyometrics('plyometrics'),
  stretching('stretching'),
  cardio('cardio');

  const ExerciseCategory(this.wire);
  @override
  final String wire;
  static ExerciseCategory of(Object? value) => _enumOf(values, value, 'ExerciseCategory');
}

enum Equipment implements Wire {
  barbell('barbell'),
  dumbbell('dumbbell'),
  machine('machine'),
  cable('cable'),
  bodyweight('bodyweight'),
  kettlebell('kettlebell'),
  ezBar('ez_bar'),
  bands('bands'),
  medicineBall('medicine_ball'),
  exerciseBall('exercise_ball'),
  foamRoll('foam_roll'),
  other('other');

  const Equipment(this.wire);
  @override
  final String wire;
  static Equipment of(Object? value) => _enumOf(values, value, 'Equipment');
}

enum Mechanic implements Wire {
  compound('compound'),
  isolation('isolation');

  const Mechanic(this.wire);
  @override
  final String wire;
  static Mechanic of(Object? value) => _enumOf(values, value, 'Mechanic');
}

enum Tracking implements Wire {
  weightReps('weight_reps'),
  bodyweightReps('bodyweight_reps'),
  duration('duration');

  const Tracking(this.wire);
  @override
  final String wire;
  static Tracking of(Object? value) => _enumOf(values, value, 'Tracking');
}

enum Muscle implements Wire {
  chest('chest'),
  shoulders('shoulders'),
  triceps('triceps'),
  lats('lats'),
  middleBack('middle_back'),
  traps('traps'),
  biceps('biceps'),
  forearms('forearms'),
  lowerBack('lower_back'),
  abdominals('abdominals'),
  glutes('glutes'),
  quadriceps('quadriceps'),
  hamstrings('hamstrings'),
  adductors('adductors'),
  abductors('abductors'),
  calves('calves'),
  neck('neck');

  const Muscle(this.wire);
  @override
  final String wire;
  static Muscle of(Object? value) => _enumOf(values, value, 'Muscle');
}

enum MusclePart implements Wire {
  upperChest('upper_chest'),
  midChest('mid_chest'),
  lowerChest('lower_chest'),
  frontDelts('front_delts'),
  sideDelts('side_delts'),
  rearDelts('rear_delts'),
  upperTraps('upper_traps'),
  lowerTraps('lower_traps'),
  upperAbs('upper_abs'),
  lowerAbs('lower_abs'),
  obliques('obliques');

  const MusclePart(this.wire);
  @override
  final String wire;
  static MusclePart of(Object? value) => _enumOf(values, value, 'MusclePart');
}

enum SetType implements Wire {
  warmup('warmup'),
  working('working'),
  drop('drop'),
  amrap('amrap');

  const SetType(this.wire);
  @override
  final String wire;
  static SetType of(Object? value) => _enumOf(values, value, 'SetType');
}

enum ProgressionType implements Wire {
  double_('double'),
  linear('linear'),
  none('none');

  const ProgressionType(this.wire);
  @override
  final String wire;
  static ProgressionType of(Object? value) => _enumOf(values, value, 'ProgressionType');
}

enum RecordKind implements Wire {
  weight('weight'),
  e1rm('e1rm'),
  volume('volume'),
  reps('reps');

  const RecordKind(this.wire);
  @override
  final String wire;
  static RecordKind of(Object? value) => _enumOf(values, value, 'RecordKind');
}

enum MeasurementMetric implements Wire {
  weight('weight'),
  waist('waist'),
  hips('hips'),
  chest('chest'),
  thigh('thigh'),
  arm('arm');

  const MeasurementMetric(this.wire);
  @override
  final String wire;
  static MeasurementMetric of(Object? value) => _enumOf(values, value, 'MeasurementMetric');
}

enum Signal implements Wire {
  sleep('sleep'),
  steps('steps'),
  heart('heart');

  const Signal(this.wire);
  @override
  final String wire;
  static Signal of(Object? value) => _enumOf(values, value, 'Signal');
}

enum LevelBand implements Wire {
  low('low'),
  mid('mid'),
  high('high');

  const LevelBand(this.wire);
  @override
  final String wire;
  static LevelBand of(Object? value) => _enumOf(values, value, 'LevelBand');
}

enum LoadMissing implements Wire {
  resting('resting'),
  highest('highest');

  const LoadMissing(this.wire);
  @override
  final String wire;
  static LoadMissing of(Object? value) => _enumOf(values, value, 'LoadMissing');
}

enum StrainBand implements Wire {
  light('light'),
  moderate('moderate'),
  high('high'),
  veryHigh('veryHigh');

  const StrainBand(this.wire);
  @override
  final String wire;
  static StrainBand of(Object? value) => _enumOf(values, value, 'StrainBand');
}

enum HighestPulseFrom implements Wire {
  own('own'),
  age('age');

  const HighestPulseFrom(this.wire);
  @override
  final String wire;
  static HighestPulseFrom of(Object? value) => _enumOf(values, value, 'HighestPulseFrom');
}

enum RecoveryMissing implements Wire {
  hrv('hrv'),
  resting('resting'),
  nights('nights');

  const RecoveryMissing(this.wire);
  @override
  final String wire;
  static RecoveryMissing of(Object? value) => _enumOf(values, value, 'RecoveryMissing');
}

enum SleepNeedFrom implements Wire {
  aim('aim'),
  default_('default');

  const SleepNeedFrom(this.wire);
  @override
  final String wire;
  static SleepNeedFrom of(Object? value) => _enumOf(values, value, 'SleepNeedFrom');
}

enum AimKind implements Wire {
  sleepHours('sleep_hours'),
  bedtime('bedtime'),
  steps('steps'),
  workouts('workouts'),
  protein('protein'),
  energy('energy'),
  foodDays('food_days');

  const AimKind(this.wire);
  @override
  final String wire;
  static AimKind of(Object? value) => _enumOf(values, value, 'AimKind');
}

enum SummaryKind implements Wire {
  day('day'),
  week('week');

  const SummaryKind(this.wire);
  @override
  final String wire;
  static SummaryKind of(Object? value) => _enumOf(values, value, 'SummaryKind');
}

enum FoodSource implements Wire {
  usdaFoundation('usda_foundation'),
  usdaSr('usda_sr'),
  custom('custom'),
  recipe('recipe');

  const FoodSource(this.wire);
  @override
  final String wire;
  static FoodSource of(Object? value) => _enumOf(values, value, 'FoodSource');
}

enum FoodCategory implements Wire {
  vegetables('vegetables'),
  fruits('fruits'),
  dairyEggs('dairy_eggs'),
  poultry('poultry'),
  beef('beef'),
  pork('pork'),
  lambGame('lamb_game'),
  sausages('sausages'),
  fish('fish'),
  legumes('legumes'),
  nutsSeeds('nuts_seeds'),
  grains('grains'),
  baked('baked'),
  fatsOils('fats_oils'),
  sweets('sweets'),
  snacks('snacks'),
  beverages('beverages'),
  soupsSauces('soups_sauces'),
  spices('spices'),
  meals('meals');

  const FoodCategory(this.wire);
  @override
  final String wire;
  static FoodCategory of(Object? value) => _enumOf(values, value, 'FoodCategory');
}

enum BarcodeOutcome implements Wire {
  own('own'),
  found('found'),
  unknown('unknown'),
  unavailable('unavailable'),
  disabled('disabled');

  const BarcodeOutcome(this.wire);
  @override
  final String wire;
  static BarcodeOutcome of(Object? value) => _enumOf(values, value, 'BarcodeOutcome');
}

enum NutrientsFrom implements Wire {
  ingredients('ingredients'),
  table('table'),
  alike('alike');

  const NutrientsFrom(this.wire);
  @override
  final String wire;
  static NutrientsFrom of(Object? value) => _enumOf(values, value, 'NutrientsFrom');
}

enum ReferenceKey implements Wire {
  vitA('vit_a'),
  vitC('vit_c'),
  vitD('vit_d'),
  vitE('vit_e'),
  vitK('vit_k'),
  b1('b1'),
  b2('b2'),
  b5('b5'),
  b6('b6'),
  folate('folate'),
  b12('b12'),
  ca('ca'),
  fe('fe'),
  mg('mg'),
  p('p'),
  k('k'),
  zn('zn'),
  cu('cu'),
  mn('mn'),
  se('se');

  const ReferenceKey(this.wire);
  @override
  final String wire;
  static ReferenceKey of(Object? value) => _enumOf(values, value, 'ReferenceKey');
}

enum MealSlot implements Wire {
  breakfast('breakfast'),
  lunch('lunch'),
  dinner('dinner'),
  snack('snack');

  const MealSlot(this.wire);
  @override
  final String wire;
  static MealSlot of(Object? value) => _enumOf(values, value, 'MealSlot');
}

enum DiaryEntryKind implements Wire {
  food('food'),
  quick('quick');

  const DiaryEntryKind(this.wire);
  @override
  final String wire;
  static DiaryEntryKind of(Object? value) => _enumOf(values, value, 'DiaryEntryKind');
}

enum ActivityLevel implements Wire {
  sedentary('sedentary'),
  light('light'),
  moderate('moderate'),
  high('high'),
  veryHigh('very_high');

  const ActivityLevel(this.wire);
  @override
  final String wire;
  static ActivityLevel of(Object? value) => _enumOf(values, value, 'ActivityLevel');
}

enum WeightAim implements Wire {
  lose('lose'),
  maintain('maintain'),
  gain('gain');

  const WeightAim(this.wire);
  @override
  final String wire;
  static WeightAim of(Object? value) => _enumOf(values, value, 'WeightAim');
}

enum OptionalMacro implements Wire {
  fiberG('fiberG'),
  sugarsG('sugarsG'),
  satFatG('satFatG'),
  saltG('saltG');

  const OptionalMacro(this.wire);
  @override
  final String wire;
  static OptionalMacro of(Object? value) => _enumOf(values, value, 'OptionalMacro');
}

enum MeasureUnit implements Wire {
  piece('piece'),
  clove('clove'),
  slice('slice'),
  breadSlice('bread_slice'),
  tbsp('tbsp'),
  tsp('tsp'),
  cup('cup'),
  handful('handful'),
  pinch('pinch'),
  bunch('bunch'),
  can('can'),
  pack('pack');

  const MeasureUnit(this.wire);
  @override
  final String wire;
  static MeasureUnit of(Object? value) => _enumOf(values, value, 'MeasureUnit');
}

enum ScoreReason implements Wire {
  fibre('fibre'),
  protein('protein'),
  vitamins('vitamins'),
  minerals('minerals'),
  unsaturated('unsaturated'),
  omega3('omega3'),
  fermented('fermented'),
  simple('simple'),
  fruit('fruit'),
  vegetables('vegetables'),
  legumes('legumes'),
  wholeGrain('wholeGrain'),
  nuts('nuts'),
  seafood('seafood'),
  yoghurt('yoghurt'),
  plantOil('plantOil'),
  saturated('saturated'),
  fewFibre('fewFibre'),
  salt('salt'),
  sugar('sugar'),
  refined('refined'),
  meat('meat'),
  nitrites('nitrites'),
  additives('additives'),
  processed('processed'),
  fried('fried');

  const ScoreReason(this.wire);
  @override
  final String wire;
  static ScoreReason of(Object? value) => _enumOf(values, value, 'ScoreReason');
}

enum ScoreBasis implements Wire {
  counted('counted'),
  estimated('estimated'),
  alike('alike');

  const ScoreBasis(this.wire);
  @override
  final String wire;
  static ScoreBasis of(Object? value) => _enumOf(values, value, 'ScoreBasis');
}

enum ShopKind implements Wire {
  supermarket('supermarket'),
  convenience('convenience');

  const ShopKind(this.wire);
  @override
  final String wire;
  static ShopKind of(Object? value) => _enumOf(values, value, 'ShopKind');
}

enum OfferUnit implements Wire {
  g('g'),
  ml('ml'),
  piece('piece');

  const OfferUnit(this.wire);
  @override
  final String wire;
  static OfferUnit of(Object? value) => _enumOf(values, value, 'OfferUnit');
}

enum PriceSource implements Wire {
  paid('paid'),
  site('site'),
  glovo('glovo'),
  wolt('wolt'),
  pyszne('pyszne'),
  bolt('bolt'),
  leaflet('leaflet'),
  openPrices('open_prices');

  const PriceSource(this.wire);
  @override
  final String wire;
  static PriceSource of(Object? value) => _enumOf(values, value, 'PriceSource');
}

enum PastPriceSource implements Wire {
  offer('offer'),
  paid('paid'),
  site('site'),
  glovo('glovo'),
  wolt('wolt'),
  pyszne('pyszne'),
  bolt('bolt'),
  leaflet('leaflet'),
  openPrices('open_prices');

  const PastPriceSource(this.wire);
  @override
  final String wire;
  static PastPriceSource of(Object? value) => _enumOf(values, value, 'PastPriceSource');
}

enum ListedBy implements Wire {
  site('site'),
  glovo('glovo'),
  wolt('wolt'),
  pyszne('pyszne'),
  bolt('bolt'),
  brand('brand');

  const ListedBy(this.wire);
  @override
  final String wire;
  static ListedBy of(Object? value) => _enumOf(values, value, 'ListedBy');
}

enum ShopAisle implements Wire {
  produce('produce'),
  bakery('bakery'),
  dairy('dairy'),
  meat('meat'),
  fish('fish'),
  dry('dry'),
  canned('canned'),
  seasoning('seasoning'),
  sweets('sweets'),
  drinks('drinks'),
  frozen('frozen'),
  other('other');

  const ShopAisle(this.wire);
  @override
  final String wire;
  static ShopAisle of(Object? value) => _enumOf(values, value, 'ShopAisle');
}

enum PricedBy implements Wire {
  site('site'),
  glovo('glovo'),
  wolt('wolt'),
  pyszne('pyszne'),
  bolt('bolt');

  const PricedBy(this.wire);
  @override
  final String wire;
  static PricedBy of(Object? value) => _enumOf(values, value, 'PricedBy');
}

enum PictureFrom implements Wire {
  shop('shop'),
  barcode('barcode'),
  same('same');

  const PictureFrom(this.wire);
  @override
  final String wire;
  static PictureFrom of(Object? value) => _enumOf(values, value, 'PictureFrom');
}

enum ValuesFrom implements Wire {
  label('label'),
  maker('maker'),
  elsewhere('elsewhere'),
  barcode('barcode'),
  same('same'),
  table('table'),
  alike('alike');

  const ValuesFrom(this.wire);
  @override
  final String wire;
  static ValuesFrom of(Object? value) => _enumOf(values, value, 'ValuesFrom');
}

enum IngredientsFrom implements Wire {
  label('label'),
  maker('maker'),
  elsewhere('elsewhere'),
  barcode('barcode'),
  same('same');

  const IngredientsFrom(this.wire);
  @override
  final String wire;
  static IngredientsFrom of(Object? value) => _enumOf(values, value, 'IngredientsFrom');
}

enum OfferProductSource implements Wire {
  chain('chain'),
  model('model'),
  person('person');

  const OfferProductSource(this.wire);
  @override
  final String wire;
  static OfferProductSource of(Object? value) => _enumOf(values, value, 'OfferProductSource');
}

enum LeafletProblem implements Wire {
  budget('budget'),
  model('model');

  const LeafletProblem(this.wire);
  @override
  final String wire;
  static LeafletProblem of(Object? value) => _enumOf(values, value, 'LeafletProblem');
}

enum LeafletChain implements Wire {
  biedronka('Biedronka'),
  dino('Dino'),
  netto('Netto'),
  stokrotka('Stokrotka'),
  aldi('Aldi'),
  pOLOmarket('POLOmarket'),
  lidl('Lidl');

  const LeafletChain(this.wire);
  @override
  final String wire;
  static LeafletChain of(Object? value) => _enumOf(values, value, 'LeafletChain');
}

enum PlannerKind implements Wire {
  task('task'),
  event('event');

  const PlannerKind(this.wire);
  @override
  final String wire;
  static PlannerKind of(Object? value) => _enumOf(values, value, 'PlannerKind');
}

enum Priority implements Wire {
  low('low'),
  normal('normal'),
  high('high');

  const Priority(this.wire);
  @override
  final String wire;
  static Priority of(Object? value) => _enumOf(values, value, 'Priority');
}

enum EnergyLevel implements Wire {
  low('low'),
  medium('medium'),
  high('high');

  const EnergyLevel(this.wire);
  @override
  final String wire;
  static EnergyLevel of(Object? value) => _enumOf(values, value, 'EnergyLevel');
}

enum RepeatUnit implements Wire {
  day('day'),
  week('week'),
  month('month');

  const RepeatUnit(this.wire);
  @override
  final String wire;
  static RepeatUnit of(Object? value) => _enumOf(values, value, 'RepeatUnit');
}

enum MessageRole implements Wire {
  user('user'),
  assistant('assistant');

  const MessageRole(this.wire);
  @override
  final String wire;
  static MessageRole of(Object? value) => _enumOf(values, value, 'MessageRole');
}

enum StoppedReason implements Wire {
  refusal('refusal'),
  length('length');

  const StoppedReason(this.wire);
  @override
  final String wire;
  static StoppedReason of(Object? value) => _enumOf(values, value, 'StoppedReason');
}

enum ActionStatus implements Wire {
  pending('pending'),
  accepted('accepted'),
  rejected('rejected');

  const ActionStatus(this.wire);
  @override
  final String wire;
  static ActionStatus of(Object? value) => _enumOf(values, value, 'ActionStatus');
}

enum WeekArea implements Wire {
  habits('habits'),
  plan('plan'),
  training('training'),
  nutrition('nutrition'),
  sleep('sleep'),
  movement('movement'),
  mood('mood');

  const WeekArea(this.wire);
  @override
  final String wire;
  static WeekArea of(Object? value) => _enumOf(values, value, 'WeekArea');
}

enum WeekDayMark implements Wire {
  done('done'),
  minimal('minimal'),
  partial('partial'),
  missed('missed'),
  skipped('skipped'),
  off('off'),
  open('open');

  const WeekDayMark(this.wire);
  @override
  final String wire;
  static WeekDayMark of(Object? value) => _enumOf(values, value, 'WeekDayMark');
}

enum ChangeKind implements Wire {
  add('add'),
  edit('edit');

  const ChangeKind(this.wire);
  @override
  final String wire;
  static ChangeKind of(Object? value) => _enumOf(values, value, 'ChangeKind');
}

// ---- what several types have in common ---------------------------------------------------------

abstract interface class SetValues {
  SetType get type;
  double? get weightKg;
  int? get reps;
  int? get rir;
  int? get durationSec;
}

abstract interface class MacroValues {
  double get kcal;
  double get proteinG;
  double get fatG;
  double get carbsG;
  double? get fiberG;
  double? get sugarsG;
  double? get satFatG;
  double? get saltG;
}

// ---- unions ------------------------------------------------------------------------------------

sealed class HabitAuto {
  const HabitAuto();
  factory HabitAuto.fromJson(Json json) => switch (json['type']) {
    'workout' => HabitAutoWorkout.fromJson(json),
    'sleep' => HabitAutoSleep.fromJson(json),
    'journal' => HabitAutoJournal.fromJson(json),
    final other => throw ContractMismatch('HabitAuto', other),
  };
  Json toJson();
}

sealed class HabitSchedule {
  const HabitSchedule();
  factory HabitSchedule.fromJson(Json json) => switch (json['type']) {
    'daily' => HabitScheduleDaily.fromJson(json),
    'weekdays' => HabitScheduleWeekdays.fromJson(json),
    'timesPerWeek' => HabitScheduleTimesPerWeek.fromJson(json),
    final other => throw ContractMismatch('HabitSchedule', other),
  };
  Json toJson();
}

sealed class DiaryEntryInput {
  const DiaryEntryInput();
  factory DiaryEntryInput.fromJson(Json json) => switch (json['kind']) {
    'food' => DiaryEntryInputFood.fromJson(json),
    'quick' => DiaryEntryInputQuick.fromJson(json),
    final other => throw ContractMismatch('DiaryEntryInput', other),
  };
  Json toJson();
}

sealed class AssistantProposal {
  const AssistantProposal();
  factory AssistantProposal.fromJson(Json json) => switch (json['kind']) {
    'plan' => AssistantProposalPlan.fromJson(json),
    'habit' => AssistantProposalHabit.fromJson(json),
    'meal' => AssistantProposalMeal.fromJson(json),
    'shopping' => AssistantProposalShopping.fromJson(json),
    'exercise' => AssistantProposalExercise.fromJson(json),
    'program' => AssistantProposalProgram.fromJson(json),
    'recipe' => AssistantProposalRecipe.fromJson(json),
    final other => throw ContractMismatch('AssistantProposal', other),
  };
  Json toJson();
}

sealed class AssistantEvent {
  const AssistantEvent();
  factory AssistantEvent.fromJson(Json json) => switch (json['type']) {
    'text' => AssistantEventText.fromJson(json),
    'tool' => AssistantEventTool.fromJson(json),
    'action' => AssistantEventAction.fromJson(json),
    'crisis' => AssistantEventCrisis.fromJson(json),
    'done' => AssistantEventDone.fromJson(json),
    'failed' => AssistantEventFailed.fromJson(json),
    final other => throw ContractMismatch('AssistantEvent', other),
  };
  Json toJson();
}

// ---- objects -----------------------------------------------------------------------------------

final class Health {
  const Health({required this.status, required this.version, required this.database});
  factory Health.fromJson(Json json) => Health(status: HealthStatus.of(json['status']), version: json['version'] as String, database: DatabaseStatus.of(json['database']));
  final HealthStatus status;
  final String version;
  final DatabaseStatus database;
  Json toJson() => {'status': status.wire, 'version': version, 'database': database.wire};
  Health copyWith({HealthStatus? status, String? version, DatabaseStatus? database}) => Health(status: status ?? this.status, version: version ?? this.version, database: database ?? this.database);
}

final class Problem {
  const Problem({required this.type, required this.title, required this.status, required this.code, required this.detail, required this.issues});
  factory Problem.fromJson(Json json) => Problem(type: json['type'] as String, title: json['title'] as String, status: (json['status'] as num).toInt(), code: ErrorCode.of(json['code']), detail: json['detail'] == null ? null : json['detail'] as String, issues: [for (final item in json['issues'] as List) ProblemIssue.fromJson(item as Json)]);
  final String type;
  final String title;
  final int status;
  final ErrorCode code;
  final String? detail;
  final List<ProblemIssue> issues;
  Json toJson() => {'type': type, 'title': title, 'status': status, 'code': code.wire, 'detail': detail, 'issues': [for (final item in issues) item.toJson()]};
  Problem copyWith({String? type, String? title, int? status, ErrorCode? code, Object? detail = _keep, List<ProblemIssue>? issues}) => Problem(type: type ?? this.type, title: title ?? this.title, status: status ?? this.status, code: code ?? this.code, detail: identical(detail, _keep) ? this.detail : detail as String?, issues: issues ?? this.issues);
}

final class ProblemIssue {
  const ProblemIssue({required this.path, required this.message});
  factory ProblemIssue.fromJson(Json json) => ProblemIssue(path: json['path'] as String, message: json['message'] as String);
  final String path;
  final String message;
  Json toJson() => {'path': path, 'message': message};
  ProblemIssue copyWith({String? path, String? message}) => ProblemIssue(path: path ?? this.path, message: message ?? this.message);
}

final class Me {
  const Me({required this.user, required this.profile});
  factory Me.fromJson(Json json) => Me(user: MeUser.fromJson(json['user'] as Json), profile: json['profile'] == null ? null : Profile.fromJson(json['profile'] as Json));
  final MeUser user;
  final Profile? profile;
  Json toJson() => {'user': user.toJson(), 'profile': profile == null ? null : profile!.toJson()};
  Me copyWith({MeUser? user, Object? profile = _keep}) => Me(user: user ?? this.user, profile: identical(profile, _keep) ? this.profile : profile as Profile?);
}

final class MeUser {
  const MeUser({required this.id, required this.email, required this.name});
  factory MeUser.fromJson(Json json) => MeUser(id: json['id'] as String, email: json['email'] as String, name: json['name'] as String);
  final String id;
  final String email;
  final String name;
  Json toJson() => {'id': id, 'email': email, 'name': name};
  MeUser copyWith({String? id, String? email, String? name}) => MeUser(id: id ?? this.id, email: email ?? this.email, name: name ?? this.name);
}

final class Profile {
  const Profile({required this.displayName, required this.locale, required this.timeZone, required this.dayStartHour, required this.sex, required this.birthDate, required this.heightCm, this.maxHeartRate});
  factory Profile.fromJson(Json json) => Profile(displayName: json['displayName'] as String, locale: AppLocale.of(json['locale']), timeZone: json['timeZone'] as String, dayStartHour: (json['dayStartHour'] as num).toInt(), sex: json['sex'] == null ? null : Sex.of(json['sex']), birthDate: json['birthDate'] == null ? null : json['birthDate'] as String, heightCm: json['heightCm'] == null ? null : (json['heightCm'] as num).toDouble(), maxHeartRate: json['maxHeartRate'] == null ? null : (json['maxHeartRate'] as num).toInt());
  final String displayName;
  final AppLocale locale;
  final String timeZone;
  final int dayStartHour;
  final Sex? sex;
  final String? birthDate;
  final double? heightCm;
  final int? maxHeartRate;
  Json toJson() => {'displayName': displayName, 'locale': locale.wire, 'timeZone': timeZone, 'dayStartHour': dayStartHour, 'sex': sex == null ? null : sex!.wire, 'birthDate': birthDate, 'heightCm': heightCm == null ? null : _number(heightCm!), if (maxHeartRate != null) 'maxHeartRate': maxHeartRate};
  Profile copyWith({String? displayName, AppLocale? locale, String? timeZone, int? dayStartHour, Object? sex = _keep, Object? birthDate = _keep, Object? heightCm = _keep, Object? maxHeartRate = _keep}) => Profile(displayName: displayName ?? this.displayName, locale: locale ?? this.locale, timeZone: timeZone ?? this.timeZone, dayStartHour: dayStartHour ?? this.dayStartHour, sex: identical(sex, _keep) ? this.sex : sex as Sex?, birthDate: identical(birthDate, _keep) ? this.birthDate : birthDate as String?, heightCm: identical(heightCm, _keep) ? this.heightCm : (heightCm as num?)?.toDouble(), maxHeartRate: identical(maxHeartRate, _keep) ? this.maxHeartRate : maxHeartRate as int?);
}

final class AccountExport {
  const AccountExport({required this.app, required this.version, required this.exportedAt, required this.account, required this.tables});
  factory AccountExport.fromJson(Json json) => AccountExport(app: json['app'] as String, version: json['version'] as String, exportedAt: json['exportedAt'] as String, account: ExportedAccount.fromJson(json['account'] as Json), tables: {for (final entry in (json['tables'] as Json).entries) entry.key: [for (final item in entry.value as List) {for (final entry in (item as Json).entries) entry.key: entry.value}]});
  final String app;
  final String version;
  final String exportedAt;
  final ExportedAccount account;
  final Map<String, List<Map<String, Object?>>> tables;
  Json toJson() => {'app': app, 'version': version, 'exportedAt': exportedAt, 'account': account.toJson(), 'tables': tables};
  AccountExport copyWith({String? app, String? version, String? exportedAt, ExportedAccount? account, Map<String, List<Map<String, Object?>>>? tables}) => AccountExport(app: app ?? this.app, version: version ?? this.version, exportedAt: exportedAt ?? this.exportedAt, account: account ?? this.account, tables: tables ?? this.tables);
}

final class ExportedAccount {
  const ExportedAccount({required this.name, required this.email});
  factory ExportedAccount.fromJson(Json json) => ExportedAccount(name: json['name'] as String, email: json['email'] as String);
  final String name;
  final String email;
  Json toJson() => {'name': name, 'email': email};
  ExportedAccount copyWith({String? name, String? email}) => ExportedAccount(name: name ?? this.name, email: email ?? this.email);
}

final class Removed {
  const Removed({required this.id});
  factory Removed.fromJson(Json json) => Removed(id: json['id'] as String);
  final String id;
  Json toJson() => {'id': id};
  Removed copyWith({String? id}) => Removed(id: id ?? this.id);
}

final class AccountDeletion {
  const AccountDeletion({required this.password});
  factory AccountDeletion.fromJson(Json json) => AccountDeletion(password: json['password'] as String);
  final String password;
  Json toJson() => {'password': password};
  AccountDeletion copyWith({String? password}) => AccountDeletion(password: password ?? this.password);
}

final class InviteCheck {
  const InviteCheck({required this.valid, required this.email});
  factory InviteCheck.fromJson(Json json) => InviteCheck(valid: json['valid'] as bool, email: json['email'] == null ? null : json['email'] as String);
  final bool valid;
  final String? email;
  Json toJson() => {'valid': valid, 'email': email};
  InviteCheck copyWith({bool? valid, Object? email = _keep}) => InviteCheck(valid: valid ?? this.valid, email: identical(email, _keep) ? this.email : email as String?);
}

final class InviteList {
  const InviteList({required this.items});
  factory InviteList.fromJson(Json json) => InviteList(items: [for (final item in json['items'] as List) Invite.fromJson(item as Json)]);
  final List<Invite> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  InviteList copyWith({List<Invite>? items}) => InviteList(items: items ?? this.items);
}

final class Invite {
  const Invite({required this.id, required this.email, required this.note, required this.state, required this.createdAt, required this.expiresAt, required this.usedAt});
  factory Invite.fromJson(Json json) => Invite(id: json['id'] as String, email: json['email'] == null ? null : json['email'] as String, note: json['note'] == null ? null : json['note'] as String, state: InviteState.of(json['state']), createdAt: json['createdAt'] as String, expiresAt: json['expiresAt'] as String, usedAt: json['usedAt'] == null ? null : json['usedAt'] as String);
  final String id;
  final String? email;
  final String? note;
  final InviteState state;
  final String createdAt;
  final String expiresAt;
  final String? usedAt;
  Json toJson() => {'id': id, 'email': email, 'note': note, 'state': state.wire, 'createdAt': createdAt, 'expiresAt': expiresAt, 'usedAt': usedAt};
  Invite copyWith({String? id, Object? email = _keep, Object? note = _keep, InviteState? state, String? createdAt, String? expiresAt, Object? usedAt = _keep}) => Invite(id: id ?? this.id, email: identical(email, _keep) ? this.email : email as String?, note: identical(note, _keep) ? this.note : note as String?, state: state ?? this.state, createdAt: createdAt ?? this.createdAt, expiresAt: expiresAt ?? this.expiresAt, usedAt: identical(usedAt, _keep) ? this.usedAt : usedAt as String?);
}

final class CreatedInvite {
  const CreatedInvite({required this.id, required this.email, required this.note, required this.state, required this.createdAt, required this.expiresAt, required this.usedAt, required this.token, required this.url});
  factory CreatedInvite.fromJson(Json json) => CreatedInvite(id: json['id'] as String, email: json['email'] == null ? null : json['email'] as String, note: json['note'] == null ? null : json['note'] as String, state: InviteState.of(json['state']), createdAt: json['createdAt'] as String, expiresAt: json['expiresAt'] as String, usedAt: json['usedAt'] == null ? null : json['usedAt'] as String, token: json['token'] as String, url: json['url'] as String);
  final String id;
  final String? email;
  final String? note;
  final InviteState state;
  final String createdAt;
  final String expiresAt;
  final String? usedAt;
  final String token;
  final String url;
  Json toJson() => {'id': id, 'email': email, 'note': note, 'state': state.wire, 'createdAt': createdAt, 'expiresAt': expiresAt, 'usedAt': usedAt, 'token': token, 'url': url};
  CreatedInvite copyWith({String? id, Object? email = _keep, Object? note = _keep, InviteState? state, String? createdAt, String? expiresAt, Object? usedAt = _keep, String? token, String? url}) => CreatedInvite(id: id ?? this.id, email: identical(email, _keep) ? this.email : email as String?, note: identical(note, _keep) ? this.note : note as String?, state: state ?? this.state, createdAt: createdAt ?? this.createdAt, expiresAt: expiresAt ?? this.expiresAt, usedAt: identical(usedAt, _keep) ? this.usedAt : usedAt as String?, token: token ?? this.token, url: url ?? this.url);
}

final class InviteInput {
  const InviteInput({required this.id, this.email, this.note, this.validDays});
  factory InviteInput.fromJson(Json json) => InviteInput(id: json['id'] as String, email: json['email'] == null ? null : json['email'] as String, note: json['note'] == null ? null : json['note'] as String, validDays: json['validDays'] == null ? null : (json['validDays'] as num).toInt());
  final String id;
  final String? email;
  final String? note;
  final int? validDays;
  Json toJson() => {'id': id, if (email != null) 'email': email, if (note != null) 'note': note, if (validDays != null) 'validDays': validDays};
  InviteInput copyWith({String? id, Object? email = _keep, Object? note = _keep, Object? validDays = _keep}) => InviteInput(id: id ?? this.id, email: identical(email, _keep) ? this.email : email as String?, note: identical(note, _keep) ? this.note : note as String?, validDays: identical(validDays, _keep) ? this.validDays : validDays as int?);
}

final class InviteRemoved {
  const InviteRemoved({required this.id});
  factory InviteRemoved.fromJson(Json json) => InviteRemoved(id: json['id'] as String);
  final String id;
  Json toJson() => {'id': id};
  InviteRemoved copyWith({String? id}) => InviteRemoved(id: id ?? this.id);
}

final class Progress {
  const Progress({required this.overall, required this.areas});
  factory Progress.fromJson(Json json) => Progress(overall: LevelProgress.fromJson(json['overall'] as Json), areas: AreaLevels.fromJson(json['areas'] as Json));
  final LevelProgress overall;
  final AreaLevels areas;
  Json toJson() => {'overall': overall.toJson(), 'areas': areas.toJson()};
  Progress copyWith({LevelProgress? overall, AreaLevels? areas}) => Progress(overall: overall ?? this.overall, areas: areas ?? this.areas);
}

final class AreaLevels {
  const AreaLevels({required this.strength, required this.nutrition, required this.mind, required this.organisation});
  factory AreaLevels.fromJson(Json json) => AreaLevels(strength: LevelProgress.fromJson(json['strength'] as Json), nutrition: LevelProgress.fromJson(json['nutrition'] as Json), mind: LevelProgress.fromJson(json['mind'] as Json), organisation: LevelProgress.fromJson(json['organisation'] as Json));
  final LevelProgress strength;
  final LevelProgress nutrition;
  final LevelProgress mind;
  final LevelProgress organisation;
  Json toJson() => {'strength': strength.toJson(), 'nutrition': nutrition.toJson(), 'mind': mind.toJson(), 'organisation': organisation.toJson()};
  AreaLevels copyWith({LevelProgress? strength, LevelProgress? nutrition, LevelProgress? mind, LevelProgress? organisation}) => AreaLevels(strength: strength ?? this.strength, nutrition: nutrition ?? this.nutrition, mind: mind ?? this.mind, organisation: organisation ?? this.organisation);
}

final class LevelProgress {
  const LevelProgress({required this.level, required this.xp, required this.intoLevel, required this.levelSpan, required this.fraction});
  factory LevelProgress.fromJson(Json json) => LevelProgress(level: (json['level'] as num).toInt(), xp: (json['xp'] as num).toInt(), intoLevel: (json['intoLevel'] as num).toInt(), levelSpan: (json['levelSpan'] as num).toInt(), fraction: (json['fraction'] as num).toDouble());
  final int level;
  final int xp;
  final int intoLevel;
  final int levelSpan;
  final double fraction;
  Json toJson() => {'level': level, 'xp': xp, 'intoLevel': intoLevel, 'levelSpan': levelSpan, 'fraction': _number(fraction)};
  LevelProgress copyWith({int? level, int? xp, int? intoLevel, int? levelSpan, double? fraction}) => LevelProgress(level: level ?? this.level, xp: xp ?? this.xp, intoLevel: intoLevel ?? this.intoLevel, levelSpan: levelSpan ?? this.levelSpan, fraction: fraction ?? this.fraction);
}

final class ProgressOverview {
  const ProgressOverview({required this.progress, required this.days, required this.achievements, required this.challenges, required this.goals});
  factory ProgressOverview.fromJson(Json json) => ProgressOverview(progress: Progress.fromJson(json['progress'] as Json), days: [for (final item in json['days'] as List) DayXp.fromJson(item as Json)], achievements: [for (final item in json['achievements'] as List) Achievement.fromJson(item as Json)], challenges: [for (final item in json['challenges'] as List) Challenge.fromJson(item as Json)], goals: [for (final item in json['goals'] as List) Goal.fromJson(item as Json)]);
  final Progress progress;
  final List<DayXp> days;
  final List<Achievement> achievements;
  final List<Challenge> challenges;
  final List<Goal> goals;
  Json toJson() => {'progress': progress.toJson(), 'days': [for (final item in days) item.toJson()], 'achievements': [for (final item in achievements) item.toJson()], 'challenges': [for (final item in challenges) item.toJson()], 'goals': [for (final item in goals) item.toJson()]};
  ProgressOverview copyWith({Progress? progress, List<DayXp>? days, List<Achievement>? achievements, List<Challenge>? challenges, List<Goal>? goals}) => ProgressOverview(progress: progress ?? this.progress, days: days ?? this.days, achievements: achievements ?? this.achievements, challenges: challenges ?? this.challenges, goals: goals ?? this.goals);
}

final class DayXp {
  const DayXp({required this.date, required this.xp});
  factory DayXp.fromJson(Json json) => DayXp(date: json['date'] as String, xp: (json['xp'] as num).toInt());
  final String date;
  final int xp;
  Json toJson() => {'date': date, 'xp': xp};
  DayXp copyWith({String? date, int? xp}) => DayXp(date: date ?? this.date, xp: xp ?? this.xp);
}

final class Achievement {
  const Achievement({required this.key, required this.area, required this.value, required this.tiers});
  factory Achievement.fromJson(Json json) => Achievement(key: AchievementKey.of(json['key']), area: json['area'] == null ? null : Area.of(json['area']), value: (json['value'] as num).toInt(), tiers: [for (final item in json['tiers'] as List) AchievementTier.fromJson(item as Json)]);
  final AchievementKey key;
  final Area? area;
  final int value;
  final List<AchievementTier> tiers;
  Json toJson() => {'key': key.wire, 'area': area == null ? null : area!.wire, 'value': value, 'tiers': [for (final item in tiers) item.toJson()]};
  Achievement copyWith({AchievementKey? key, Object? area = _keep, int? value, List<AchievementTier>? tiers}) => Achievement(key: key ?? this.key, area: identical(area, _keep) ? this.area : area as Area?, value: value ?? this.value, tiers: tiers ?? this.tiers);
}

final class AchievementTier {
  const AchievementTier({required this.count, required this.reachedOn});
  factory AchievementTier.fromJson(Json json) => AchievementTier(count: (json['count'] as num).toInt(), reachedOn: json['reachedOn'] == null ? null : json['reachedOn'] as String);
  final int count;
  final String? reachedOn;
  Json toJson() => {'count': count, 'reachedOn': reachedOn};
  AchievementTier copyWith({int? count, Object? reachedOn = _keep}) => AchievementTier(count: count ?? this.count, reachedOn: identical(reachedOn, _keep) ? this.reachedOn : reachedOn as String?);
}

final class Challenge {
  const Challenge({required this.key, required this.area, required this.target, required this.done});
  factory Challenge.fromJson(Json json) => Challenge(key: ChallengeKey.of(json['key']), area: Area.of(json['area']), target: (json['target'] as num).toInt(), done: (json['done'] as num).toInt());
  final ChallengeKey key;
  final Area area;
  final int target;
  final int done;
  Json toJson() => {'key': key.wire, 'area': area.wire, 'target': target, 'done': done};
  Challenge copyWith({ChallengeKey? key, Area? area, int? target, int? done}) => Challenge(key: key ?? this.key, area: area ?? this.area, target: target ?? this.target, done: done ?? this.done);
}

final class Goal {
  const Goal({required this.id, required this.kind, required this.exerciseId, required this.exerciseName, required this.startKg, required this.startDate, required this.targetKg, required this.currentKg, required this.fraction, required this.reached, required this.perWeekKg, required this.forecast});
  factory Goal.fromJson(Json json) => Goal(id: json['id'] as String, kind: GoalKind.of(json['kind']), exerciseId: json['exerciseId'] == null ? null : json['exerciseId'] as String, exerciseName: json['exerciseName'] == null ? null : json['exerciseName'] as String, startKg: (json['startKg'] as num).toDouble(), startDate: json['startDate'] as String, targetKg: (json['targetKg'] as num).toDouble(), currentKg: (json['currentKg'] as num).toDouble(), fraction: (json['fraction'] as num).toDouble(), reached: json['reached'] as bool, perWeekKg: json['perWeekKg'] == null ? null : (json['perWeekKg'] as num).toDouble(), forecast: json['forecast'] == null ? null : json['forecast'] as String);
  final String id;
  final GoalKind kind;
  final String? exerciseId;
  final String? exerciseName;
  final double startKg;
  final String startDate;
  final double targetKg;
  final double currentKg;
  final double fraction;
  final bool reached;
  final double? perWeekKg;
  final String? forecast;
  Json toJson() => {'id': id, 'kind': kind.wire, 'exerciseId': exerciseId, 'exerciseName': exerciseName, 'startKg': _number(startKg), 'startDate': startDate, 'targetKg': _number(targetKg), 'currentKg': _number(currentKg), 'fraction': _number(fraction), 'reached': reached, 'perWeekKg': perWeekKg == null ? null : _number(perWeekKg!), 'forecast': forecast};
  Goal copyWith({String? id, GoalKind? kind, Object? exerciseId = _keep, Object? exerciseName = _keep, double? startKg, String? startDate, double? targetKg, double? currentKg, double? fraction, bool? reached, Object? perWeekKg = _keep, Object? forecast = _keep}) => Goal(id: id ?? this.id, kind: kind ?? this.kind, exerciseId: identical(exerciseId, _keep) ? this.exerciseId : exerciseId as String?, exerciseName: identical(exerciseName, _keep) ? this.exerciseName : exerciseName as String?, startKg: startKg ?? this.startKg, startDate: startDate ?? this.startDate, targetKg: targetKg ?? this.targetKg, currentKg: currentKg ?? this.currentKg, fraction: fraction ?? this.fraction, reached: reached ?? this.reached, perWeekKg: identical(perWeekKg, _keep) ? this.perWeekKg : (perWeekKg as num?)?.toDouble(), forecast: identical(forecast, _keep) ? this.forecast : forecast as String?);
}

final class GoalInput {
  const GoalInput({required this.kind, required this.exerciseId, required this.targetKg, required this.date});
  factory GoalInput.fromJson(Json json) => GoalInput(kind: GoalKind.of(json['kind']), exerciseId: json['exerciseId'] == null ? null : json['exerciseId'] as String, targetKg: (json['targetKg'] as num).toDouble(), date: json['date'] as String);
  final GoalKind kind;
  final String? exerciseId;
  final double targetKg;
  final String date;
  Json toJson() => {'kind': kind.wire, 'exerciseId': exerciseId, 'targetKg': _number(targetKg), 'date': date};
  GoalInput copyWith({GoalKind? kind, Object? exerciseId = _keep, double? targetKg, String? date}) => GoalInput(kind: kind ?? this.kind, exerciseId: identical(exerciseId, _keep) ? this.exerciseId : exerciseId as String?, targetKg: targetKg ?? this.targetKg, date: date ?? this.date);
}

final class Reminders {
  const Reminders({required this.publicKey, required this.settings, required this.habits, required this.devices, required this.mail});
  factory Reminders.fromJson(Json json) => Reminders(publicKey: json['publicKey'] == null ? null : json['publicKey'] as String, settings: ReminderSettings.fromJson(json['settings'] as Json), habits: HabitReminders.fromJson(json['habits'] as Json), devices: (json['devices'] as num).toInt(), mail: json['mail'] == null ? null : ReminderMail.fromJson(json['mail'] as Json));
  final String? publicKey;
  final ReminderSettings settings;
  final HabitReminders habits;
  final int devices;
  final ReminderMail? mail;
  Json toJson() => {'publicKey': publicKey, 'settings': settings.toJson(), 'habits': habits.toJson(), 'devices': devices, 'mail': mail == null ? null : mail!.toJson()};
  Reminders copyWith({Object? publicKey = _keep, ReminderSettings? settings, HabitReminders? habits, int? devices, Object? mail = _keep}) => Reminders(publicKey: identical(publicKey, _keep) ? this.publicKey : publicKey as String?, settings: settings ?? this.settings, habits: habits ?? this.habits, devices: devices ?? this.devices, mail: identical(mail, _keep) ? this.mail : mail as ReminderMail?);
}

final class ReminderSettings {
  const ReminderSettings({required this.plan, required this.workout, required this.checkin});
  factory ReminderSettings.fromJson(Json json) => ReminderSettings(plan: json['plan'] == null ? null : json['plan'] as String, workout: json['workout'] == null ? null : json['workout'] as String, checkin: json['checkin'] == null ? null : json['checkin'] as String);
  final String? plan;
  final String? workout;
  final String? checkin;
  Json toJson() => {'plan': plan, 'workout': workout, 'checkin': checkin};
  ReminderSettings copyWith({Object? plan = _keep, Object? workout = _keep, Object? checkin = _keep}) => ReminderSettings(plan: identical(plan, _keep) ? this.plan : plan as String?, workout: identical(workout, _keep) ? this.workout : workout as String?, checkin: identical(checkin, _keep) ? this.checkin : checkin as String?);
}

final class HabitReminders {
  const HabitReminders({required this.on, required this.names});
  factory HabitReminders.fromJson(Json json) => HabitReminders(on: json['on'] as bool, names: json['names'] as bool);
  final bool on;
  final bool names;
  Json toJson() => {'on': on, 'names': names};
  HabitReminders copyWith({bool? on, bool? names}) => HabitReminders(on: on ?? this.on, names: names ?? this.names);
}

final class ReminderMail {
  const ReminderMail({required this.address, required this.on});
  factory ReminderMail.fromJson(Json json) => ReminderMail(address: json['address'] as String, on: json['on'] as bool);
  final String address;
  final bool on;
  Json toJson() => {'address': address, 'on': on};
  ReminderMail copyWith({String? address, bool? on}) => ReminderMail(address: address ?? this.address, on: on ?? this.on);
}

final class PushSubscription {
  const PushSubscription({required this.endpoint, required this.keys});
  factory PushSubscription.fromJson(Json json) => PushSubscription(endpoint: json['endpoint'] as String, keys: PushKeys.fromJson(json['keys'] as Json));
  final String endpoint;
  final PushKeys keys;
  Json toJson() => {'endpoint': endpoint, 'keys': keys.toJson()};
  PushSubscription copyWith({String? endpoint, PushKeys? keys}) => PushSubscription(endpoint: endpoint ?? this.endpoint, keys: keys ?? this.keys);
}

final class PushKeys {
  const PushKeys({required this.p256dh, required this.auth});
  factory PushKeys.fromJson(Json json) => PushKeys(p256dh: json['p256dh'] as String, auth: json['auth'] as String);
  final String p256dh;
  final String auth;
  Json toJson() => {'p256dh': p256dh, 'auth': auth};
  PushKeys copyWith({String? p256dh, String? auth}) => PushKeys(p256dh: p256dh ?? this.p256dh, auth: auth ?? this.auth);
}

final class SentNotifications {
  const SentNotifications({required this.sent});
  factory SentNotifications.fromJson(Json json) => SentNotifications(sent: (json['sent'] as num).toInt());
  final int sent;
  Json toJson() => {'sent': sent};
  SentNotifications copyWith({int? sent}) => SentNotifications(sent: sent ?? this.sent);
}

final class ReminderMailInput {
  const ReminderMailInput({required this.on});
  factory ReminderMailInput.fromJson(Json json) => ReminderMailInput(on: json['on'] as bool);
  final bool on;
  Json toJson() => {'on': on};
  ReminderMailInput copyWith({bool? on}) => ReminderMailInput(on: on ?? this.on);
}

final class ReminderAnswered {
  const ReminderAnswered({required this.againAt});
  factory ReminderAnswered.fromJson(Json json) => ReminderAnswered(againAt: json['againAt'] == null ? null : json['againAt'] as String);
  final String? againAt;
  Json toJson() => {'againAt': againAt};
  ReminderAnswered copyWith({Object? againAt = _keep}) => ReminderAnswered(againAt: identical(againAt, _keep) ? this.againAt : againAt as String?);
}

final class ReminderAnswerInput {
  const ReminderAnswerInput({required this.kind, required this.date, this.habitId, required this.answer});
  factory ReminderAnswerInput.fromJson(Json json) => ReminderAnswerInput(kind: ReminderAnswerKind.of(json['kind']), date: json['date'] as String, habitId: json['habitId'] == null ? null : json['habitId'] as String, answer: ReminderAnswer.of(json['answer']));
  final ReminderAnswerKind kind;
  final String date;
  final String? habitId;
  final ReminderAnswer answer;
  Json toJson() => {'kind': kind.wire, 'date': date, if (habitId != null) 'habitId': habitId, 'answer': answer.wire};
  ReminderAnswerInput copyWith({ReminderAnswerKind? kind, String? date, Object? habitId = _keep, ReminderAnswer? answer}) => ReminderAnswerInput(kind: kind ?? this.kind, date: date ?? this.date, habitId: identical(habitId, _keep) ? this.habitId : habitId as String?, answer: answer ?? this.answer);
}

final class Today {
  const Today({required this.date, required this.mode, required this.habits, required this.checkin, required this.progress});
  factory Today.fromJson(Json json) => Today(date: json['date'] as String, mode: DayMode.of(json['mode']), habits: [for (final item in json['habits'] as List) TodayHabit.fromJson(item as Json)], checkin: json['checkin'] == null ? null : Checkin.fromJson(json['checkin'] as Json), progress: Progress.fromJson(json['progress'] as Json));
  final String date;
  final DayMode mode;
  final List<TodayHabit> habits;
  final Checkin? checkin;
  final Progress progress;
  Json toJson() => {'date': date, 'mode': mode.wire, 'habits': [for (final item in habits) item.toJson()], 'checkin': checkin == null ? null : checkin!.toJson(), 'progress': progress.toJson()};
  Today copyWith({String? date, DayMode? mode, List<TodayHabit>? habits, Object? checkin = _keep, Progress? progress}) => Today(date: date ?? this.date, mode: mode ?? this.mode, habits: habits ?? this.habits, checkin: identical(checkin, _keep) ? this.checkin : checkin as Checkin?, progress: progress ?? this.progress);
}

final class TodayHabit {
  const TodayHabit({required this.habit, required this.due, required this.log, required this.stats, required this.counted});
  factory TodayHabit.fromJson(Json json) => TodayHabit(habit: Habit.fromJson(json['habit'] as Json), due: json['due'] as bool, log: json['log'] == null ? null : HabitLog.fromJson(json['log'] as Json), stats: HabitStats.fromJson(json['stats'] as Json), counted: json['counted'] == null ? null : HabitCounted.fromJson(json['counted'] as Json));
  final Habit habit;
  final bool due;
  final HabitLog? log;
  final HabitStats stats;
  final HabitCounted? counted;
  Json toJson() => {'habit': habit.toJson(), 'due': due, 'log': log == null ? null : log!.toJson(), 'stats': stats.toJson(), 'counted': counted == null ? null : counted!.toJson()};
  TodayHabit copyWith({Habit? habit, bool? due, Object? log = _keep, HabitStats? stats, Object? counted = _keep}) => TodayHabit(habit: habit ?? this.habit, due: due ?? this.due, log: identical(log, _keep) ? this.log : log as HabitLog?, stats: stats ?? this.stats, counted: identical(counted, _keep) ? this.counted : counted as HabitCounted?);
}

final class Habit {
  const Habit({required this.id, required this.name, required this.kind, required this.area, required this.unit, required this.target, required this.minimalTarget, required this.cue, required this.minimalLabel, required this.schedule, required this.templateId, required this.auto, required this.rule, required this.time, required this.startDate, required this.position, required this.archivedAt, required this.createdAt});
  factory Habit.fromJson(Json json) => Habit(id: json['id'] as String, name: json['name'] as String, kind: HabitKind.of(json['kind']), area: Area.of(json['area']), unit: json['unit'] == null ? null : json['unit'] as String, target: json['target'] == null ? null : (json['target'] as num).toDouble(), minimalTarget: json['minimalTarget'] == null ? null : (json['minimalTarget'] as num).toDouble(), cue: json['cue'] == null ? null : json['cue'] as String, minimalLabel: json['minimalLabel'] == null ? null : json['minimalLabel'] as String, schedule: HabitSchedule.fromJson(json['schedule'] as Json), templateId: json['templateId'] == null ? null : json['templateId'] as String, auto: json['auto'] == null ? null : HabitAuto.fromJson(json['auto'] as Json), rule: json['rule'] == null ? null : HabitRule.fromJson(json['rule'] as Json), time: json['time'] == null ? null : json['time'] as String, startDate: json['startDate'] as String, position: (json['position'] as num).toInt(), archivedAt: json['archivedAt'] == null ? null : json['archivedAt'] as String, createdAt: json['createdAt'] as String);
  final String id;
  final String name;
  final HabitKind kind;
  final Area area;
  final String? unit;
  final double? target;
  final double? minimalTarget;
  final String? cue;
  final String? minimalLabel;
  final HabitSchedule schedule;
  final String? templateId;
  final HabitAuto? auto;
  final HabitRule? rule;
  final String? time;
  final String startDate;
  final int position;
  final String? archivedAt;
  final String createdAt;
  Json toJson() => {'id': id, 'name': name, 'kind': kind.wire, 'area': area.wire, 'unit': unit, 'target': target == null ? null : _number(target!), 'minimalTarget': minimalTarget == null ? null : _number(minimalTarget!), 'cue': cue, 'minimalLabel': minimalLabel, 'schedule': schedule.toJson(), 'templateId': templateId, 'auto': auto == null ? null : auto!.toJson(), 'rule': rule == null ? null : rule!.toJson(), 'time': time, 'startDate': startDate, 'position': position, 'archivedAt': archivedAt, 'createdAt': createdAt};
  Habit copyWith({String? id, String? name, HabitKind? kind, Area? area, Object? unit = _keep, Object? target = _keep, Object? minimalTarget = _keep, Object? cue = _keep, Object? minimalLabel = _keep, HabitSchedule? schedule, Object? templateId = _keep, Object? auto = _keep, Object? rule = _keep, Object? time = _keep, String? startDate, int? position, Object? archivedAt = _keep, String? createdAt}) => Habit(id: id ?? this.id, name: name ?? this.name, kind: kind ?? this.kind, area: area ?? this.area, unit: identical(unit, _keep) ? this.unit : unit as String?, target: identical(target, _keep) ? this.target : (target as num?)?.toDouble(), minimalTarget: identical(minimalTarget, _keep) ? this.minimalTarget : (minimalTarget as num?)?.toDouble(), cue: identical(cue, _keep) ? this.cue : cue as String?, minimalLabel: identical(minimalLabel, _keep) ? this.minimalLabel : minimalLabel as String?, schedule: schedule ?? this.schedule, templateId: identical(templateId, _keep) ? this.templateId : templateId as String?, auto: identical(auto, _keep) ? this.auto : auto as HabitAuto?, rule: identical(rule, _keep) ? this.rule : rule as HabitRule?, time: identical(time, _keep) ? this.time : time as String?, startDate: startDate ?? this.startDate, position: position ?? this.position, archivedAt: identical(archivedAt, _keep) ? this.archivedAt : archivedAt as String?, createdAt: createdAt ?? this.createdAt);
}

final class HabitAutoWorkout extends HabitAuto {
  const HabitAutoWorkout();
  factory HabitAutoWorkout.fromJson(Json json) => const HabitAutoWorkout();
  @override
  Json toJson() => {'type': 'workout'};
}

final class HabitAutoSleep extends HabitAuto {
  const HabitAutoSleep({required this.hours});
  factory HabitAutoSleep.fromJson(Json json) => HabitAutoSleep(hours: (json['hours'] as num).toDouble());
  final double hours;
  @override
  Json toJson() => {'type': 'sleep', 'hours': _number(hours)};
  HabitAutoSleep copyWith({double? hours}) => HabitAutoSleep(hours: hours ?? this.hours);
}

final class HabitAutoJournal extends HabitAuto {
  const HabitAutoJournal({required this.kind});
  factory HabitAutoJournal.fromJson(Json json) => HabitAutoJournal(kind: json['kind'] == null ? null : JournalKind.of(json['kind']));
  final JournalKind? kind;
  @override
  Json toJson() => {'type': 'journal', 'kind': kind == null ? null : kind!.wire};
  HabitAutoJournal copyWith({Object? kind = _keep}) => HabitAutoJournal(kind: identical(kind, _keep) ? this.kind : kind as JournalKind?);
}

final class HabitScheduleDaily extends HabitSchedule {
  const HabitScheduleDaily();
  factory HabitScheduleDaily.fromJson(Json json) => const HabitScheduleDaily();
  @override
  Json toJson() => {'type': 'daily'};
}

final class HabitScheduleWeekdays extends HabitSchedule {
  const HabitScheduleWeekdays({required this.days});
  factory HabitScheduleWeekdays.fromJson(Json json) => HabitScheduleWeekdays(days: [for (final item in json['days'] as List) (item as num).toInt()]);
  final List<int> days;
  @override
  Json toJson() => {'type': 'weekdays', 'days': days};
  HabitScheduleWeekdays copyWith({List<int>? days}) => HabitScheduleWeekdays(days: days ?? this.days);
}

final class HabitScheduleTimesPerWeek extends HabitSchedule {
  const HabitScheduleTimesPerWeek({required this.times});
  factory HabitScheduleTimesPerWeek.fromJson(Json json) => HabitScheduleTimesPerWeek(times: (json['times'] as num).toInt());
  final int times;
  @override
  Json toJson() => {'type': 'timesPerWeek', 'times': times};
  HabitScheduleTimesPerWeek copyWith({int? times}) => HabitScheduleTimesPerWeek(times: times ?? this.times);
}

final class HabitRule {
  const HabitRule({required this.weekly, required this.all});
  factory HabitRule.fromJson(Json json) => HabitRule(weekly: json['weekly'] as bool, all: [for (final item in json['all'] as List) HabitCondition.fromJson(item as Json)]);
  final bool weekly;
  final List<HabitCondition> all;
  Json toJson() => {'weekly': weekly, 'all': [for (final item in all) item.toJson()]};
  HabitRule copyWith({bool? weekly, List<HabitCondition>? all}) => HabitRule(weekly: weekly ?? this.weekly, all: all ?? this.all);
}

final class HabitCondition {
  const HabitCondition({required this.of, this.from, this.to, this.only, this.near, this.within, this.least, this.most});
  factory HabitCondition.fromJson(Json json) => HabitCondition(of: json['of'] as String, from: json['from'] == null ? null : (json['from'] as num).toInt(), to: json['to'] == null ? null : (json['to'] as num).toInt(), only: json['only'] == null ? null : [for (final item in json['only'] as List) item as String], near: json['near'] == null ? null : json['near'] as String, within: json['within'] == null ? null : (json['within'] as num).toInt(), least: json['least'] == null ? null : (json['least'] as num).toDouble(), most: json['most'] == null ? null : (json['most'] as num).toDouble());
  final String of;
  final int? from;
  final int? to;
  final List<String>? only;
  final String? near;
  final int? within;
  final double? least;
  final double? most;
  Json toJson() => {'of': of, if (from != null) 'from': from, if (to != null) 'to': to, if (only != null) 'only': only, if (near != null) 'near': near, if (within != null) 'within': within, if (least != null) 'least': least == null ? null : _number(least!), if (most != null) 'most': most == null ? null : _number(most!)};
  HabitCondition copyWith({String? of, Object? from = _keep, Object? to = _keep, Object? only = _keep, Object? near = _keep, Object? within = _keep, Object? least = _keep, Object? most = _keep}) => HabitCondition(of: of ?? this.of, from: identical(from, _keep) ? this.from : from as int?, to: identical(to, _keep) ? this.to : to as int?, only: identical(only, _keep) ? this.only : only as List<String>?, near: identical(near, _keep) ? this.near : near as String?, within: identical(within, _keep) ? this.within : within as int?, least: identical(least, _keep) ? this.least : (least as num?)?.toDouble(), most: identical(most, _keep) ? this.most : (most as num?)?.toDouble());
}

final class HabitLog {
  const HabitLog({required this.habitId, required this.date, required this.status, required this.value, required this.auto, required this.updatedAt});
  factory HabitLog.fromJson(Json json) => HabitLog(habitId: json['habitId'] as String, date: json['date'] as String, status: HabitLogStatus.of(json['status']), value: json['value'] == null ? null : (json['value'] as num).toDouble(), auto: json['auto'] as bool, updatedAt: json['updatedAt'] as String);
  final String habitId;
  final String date;
  final HabitLogStatus status;
  final double? value;
  final bool auto;
  final String updatedAt;
  Json toJson() => {'habitId': habitId, 'date': date, 'status': status.wire, 'value': value == null ? null : _number(value!), 'auto': auto, 'updatedAt': updatedAt};
  HabitLog copyWith({String? habitId, String? date, HabitLogStatus? status, Object? value = _keep, bool? auto, String? updatedAt}) => HabitLog(habitId: habitId ?? this.habitId, date: date ?? this.date, status: status ?? this.status, value: identical(value, _keep) ? this.value : (value as num?)?.toDouble(), auto: auto ?? this.auto, updatedAt: updatedAt ?? this.updatedAt);
}

final class HabitStats {
  const HabitStats({required this.consistency, required this.kept, required this.expected, required this.streak, required this.streakUnit, required this.keptThisWeek});
  factory HabitStats.fromJson(Json json) => HabitStats(consistency: json['consistency'] == null ? null : (json['consistency'] as num).toDouble(), kept: (json['kept'] as num).toInt(), expected: (json['expected'] as num).toInt(), streak: (json['streak'] as num).toInt(), streakUnit: StreakUnit.of(json['streakUnit']), keptThisWeek: (json['keptThisWeek'] as num).toInt());
  final double? consistency;
  final int kept;
  final int expected;
  final int streak;
  final StreakUnit streakUnit;
  final int keptThisWeek;
  Json toJson() => {'consistency': consistency == null ? null : _number(consistency!), 'kept': kept, 'expected': expected, 'streak': streak, 'streakUnit': streakUnit.wire, 'keptThisWeek': keptThisWeek};
  HabitStats copyWith({Object? consistency = _keep, int? kept, int? expected, int? streak, StreakUnit? streakUnit, int? keptThisWeek}) => HabitStats(consistency: identical(consistency, _keep) ? this.consistency : (consistency as num?)?.toDouble(), kept: kept ?? this.kept, expected: expected ?? this.expected, streak: streak ?? this.streak, streakUnit: streakUnit ?? this.streakUnit, keptThisWeek: keptThisWeek ?? this.keptThisWeek);
}

final class HabitCounted {
  const HabitCounted({required this.value, required this.final_, required this.parts});
  factory HabitCounted.fromJson(Json json) => HabitCounted(value: json['value'] == null ? null : (json['value'] as num).toDouble(), final_: json['final'] as bool, parts: [for (final item in json['parts'] as List) HabitCount.fromJson(item as Json)]);
  final double? value;
  final bool final_;
  final List<HabitCount> parts;
  Json toJson() => {'value': value == null ? null : _number(value!), 'final': final_, 'parts': [for (final item in parts) item.toJson()]};
  HabitCounted copyWith({Object? value = _keep, bool? final_, List<HabitCount>? parts}) => HabitCounted(value: identical(value, _keep) ? this.value : (value as num?)?.toDouble(), final_: final_ ?? this.final_, parts: parts ?? this.parts);
}

final class HabitCount {
  const HabitCount({required this.value, required this.final_});
  factory HabitCount.fromJson(Json json) => HabitCount(value: json['value'] == null ? null : (json['value'] as num).toDouble(), final_: json['final'] as bool);
  final double? value;
  final bool final_;
  Json toJson() => {'value': value == null ? null : _number(value!), 'final': final_};
  HabitCount copyWith({Object? value = _keep, bool? final_}) => HabitCount(value: identical(value, _keep) ? this.value : (value as num?)?.toDouble(), final_: final_ ?? this.final_);
}

final class Checkin {
  const Checkin({required this.date, required this.mood, required this.energy, required this.stress, required this.sleepHours, required this.sleepQuality, required this.tags, required this.note, required this.updatedAt});
  factory Checkin.fromJson(Json json) => Checkin(date: json['date'] as String, mood: (json['mood'] as num).toInt(), energy: json['energy'] == null ? null : (json['energy'] as num).toInt(), stress: json['stress'] == null ? null : (json['stress'] as num).toInt(), sleepHours: json['sleepHours'] == null ? null : (json['sleepHours'] as num).toDouble(), sleepQuality: json['sleepQuality'] == null ? null : (json['sleepQuality'] as num).toInt(), tags: [for (final item in json['tags'] as List) item as String], note: json['note'] == null ? null : json['note'] as String, updatedAt: json['updatedAt'] as String);
  final String date;
  final int mood;
  final int? energy;
  final int? stress;
  final double? sleepHours;
  final int? sleepQuality;
  final List<String> tags;
  final String? note;
  final String updatedAt;
  Json toJson() => {'date': date, 'mood': mood, 'energy': energy, 'stress': stress, 'sleepHours': sleepHours == null ? null : _number(sleepHours!), 'sleepQuality': sleepQuality, 'tags': tags, 'note': note, 'updatedAt': updatedAt};
  Checkin copyWith({String? date, int? mood, Object? energy = _keep, Object? stress = _keep, Object? sleepHours = _keep, Object? sleepQuality = _keep, List<String>? tags, Object? note = _keep, String? updatedAt}) => Checkin(date: date ?? this.date, mood: mood ?? this.mood, energy: identical(energy, _keep) ? this.energy : energy as int?, stress: identical(stress, _keep) ? this.stress : stress as int?, sleepHours: identical(sleepHours, _keep) ? this.sleepHours : (sleepHours as num?)?.toDouble(), sleepQuality: identical(sleepQuality, _keep) ? this.sleepQuality : sleepQuality as int?, tags: tags ?? this.tags, note: identical(note, _keep) ? this.note : note as String?, updatedAt: updatedAt ?? this.updatedAt);
}

final class DayModeResult {
  const DayModeResult({required this.date, required this.mode});
  factory DayModeResult.fromJson(Json json) => DayModeResult(date: json['date'] as String, mode: DayMode.of(json['mode']));
  final String date;
  final DayMode mode;
  Json toJson() => {'date': date, 'mode': mode.wire};
  DayModeResult copyWith({String? date, DayMode? mode}) => DayModeResult(date: date ?? this.date, mode: mode ?? this.mode);
}

final class DayModeInput {
  const DayModeInput({required this.mode});
  factory DayModeInput.fromJson(Json json) => DayModeInput(mode: DayMode.of(json['mode']));
  final DayMode mode;
  Json toJson() => {'mode': mode.wire};
  DayModeInput copyWith({DayMode? mode}) => DayModeInput(mode: mode ?? this.mode);
}

final class CheckinResult {
  const CheckinResult({required this.checkin, required this.xpGained, required this.progress});
  factory CheckinResult.fromJson(Json json) => CheckinResult(checkin: Checkin.fromJson(json['checkin'] as Json), xpGained: (json['xpGained'] as num).toInt(), progress: Progress.fromJson(json['progress'] as Json));
  final Checkin checkin;
  final int xpGained;
  final Progress progress;
  Json toJson() => {'checkin': checkin.toJson(), 'xpGained': xpGained, 'progress': progress.toJson()};
  CheckinResult copyWith({Checkin? checkin, int? xpGained, Progress? progress}) => CheckinResult(checkin: checkin ?? this.checkin, xpGained: xpGained ?? this.xpGained, progress: progress ?? this.progress);
}

final class CheckinInput {
  const CheckinInput({required this.mood, required this.energy, required this.stress, required this.sleepHours, required this.sleepQuality, required this.tags, required this.note});
  factory CheckinInput.fromJson(Json json) => CheckinInput(mood: (json['mood'] as num).toInt(), energy: json['energy'] == null ? null : (json['energy'] as num).toInt(), stress: json['stress'] == null ? null : (json['stress'] as num).toInt(), sleepHours: json['sleepHours'] == null ? null : (json['sleepHours'] as num).toDouble(), sleepQuality: json['sleepQuality'] == null ? null : (json['sleepQuality'] as num).toInt(), tags: [for (final item in json['tags'] as List) item as String], note: json['note'] == null ? null : json['note'] as String);
  final int mood;
  final int? energy;
  final int? stress;
  final double? sleepHours;
  final int? sleepQuality;
  final List<String> tags;
  final String? note;
  Json toJson() => {'mood': mood, 'energy': energy, 'stress': stress, 'sleepHours': sleepHours == null ? null : _number(sleepHours!), 'sleepQuality': sleepQuality, 'tags': tags, 'note': note};
  CheckinInput copyWith({int? mood, Object? energy = _keep, Object? stress = _keep, Object? sleepHours = _keep, Object? sleepQuality = _keep, List<String>? tags, Object? note = _keep}) => CheckinInput(mood: mood ?? this.mood, energy: identical(energy, _keep) ? this.energy : energy as int?, stress: identical(stress, _keep) ? this.stress : stress as int?, sleepHours: identical(sleepHours, _keep) ? this.sleepHours : (sleepHours as num?)?.toDouble(), sleepQuality: identical(sleepQuality, _keep) ? this.sleepQuality : sleepQuality as int?, tags: tags ?? this.tags, note: identical(note, _keep) ? this.note : note as String?);
}

final class CheckinList {
  const CheckinList({required this.items});
  factory CheckinList.fromJson(Json json) => CheckinList(items: [for (final item in json['items'] as List) Checkin.fromJson(item as Json)]);
  final List<Checkin> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  CheckinList copyWith({List<Checkin>? items}) => CheckinList(items: items ?? this.items);
}

final class HabitList {
  const HabitList({required this.items});
  factory HabitList.fromJson(Json json) => HabitList(items: [for (final item in json['items'] as List) Habit.fromJson(item as Json)]);
  final List<Habit> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  HabitList copyWith({List<Habit>? items}) => HabitList(items: items ?? this.items);
}

final class HabitTry {
  const HabitTry({required this.days, required this.kept, required this.known, required this.usual});
  factory HabitTry.fromJson(Json json) => HabitTry(days: [for (final item in json['days'] as List) HabitTryDay.fromJson(item as Json)], kept: (json['kept'] as num).toInt(), known: (json['known'] as num).toInt(), usual: json['usual'] == null ? null : HabitTryRange.fromJson(json['usual'] as Json));
  final List<HabitTryDay> days;
  final int kept;
  final int known;
  final HabitTryRange? usual;
  Json toJson() => {'days': [for (final item in days) item.toJson()], 'kept': kept, 'known': known, 'usual': usual == null ? null : usual!.toJson()};
  HabitTry copyWith({List<HabitTryDay>? days, int? kept, int? known, Object? usual = _keep}) => HabitTry(days: days ?? this.days, kept: kept ?? this.kept, known: known ?? this.known, usual: identical(usual, _keep) ? this.usual : usual as HabitTryRange?);
}

final class HabitTryDay {
  const HabitTryDay({required this.date, required this.value, required this.parts, required this.status, required this.known});
  factory HabitTryDay.fromJson(Json json) => HabitTryDay(date: json['date'] as String, value: json['value'] == null ? null : (json['value'] as num).toDouble(), parts: [for (final item in json['parts'] as List) HabitCount.fromJson(item as Json)], status: json['status'] == null ? null : HabitLogStatus.of(json['status']), known: json['known'] as bool);
  final String date;
  final double? value;
  final List<HabitCount> parts;
  final HabitLogStatus? status;
  final bool known;
  Json toJson() => {'date': date, 'value': value == null ? null : _number(value!), 'parts': [for (final item in parts) item.toJson()], 'status': status == null ? null : status!.wire, 'known': known};
  HabitTryDay copyWith({String? date, Object? value = _keep, List<HabitCount>? parts, Object? status = _keep, bool? known}) => HabitTryDay(date: date ?? this.date, value: identical(value, _keep) ? this.value : (value as num?)?.toDouble(), parts: parts ?? this.parts, status: identical(status, _keep) ? this.status : status as HabitLogStatus?, known: known ?? this.known);
}

final class HabitTryRange {
  const HabitTryRange({required this.low, required this.high});
  factory HabitTryRange.fromJson(Json json) => HabitTryRange(low: (json['low'] as num).toDouble(), high: (json['high'] as num).toDouble());
  final double low;
  final double high;
  Json toJson() => {'low': _number(low), 'high': _number(high)};
  HabitTryRange copyWith({double? low, double? high}) => HabitTryRange(low: low ?? this.low, high: high ?? this.high);
}

final class HabitTryInput {
  const HabitTryInput({required this.kind, required this.rule, required this.target, required this.minimalTarget, required this.schedule, required this.date});
  factory HabitTryInput.fromJson(Json json) => HabitTryInput(kind: HabitKind.of(json['kind']), rule: HabitRule.fromJson(json['rule'] as Json), target: json['target'] == null ? null : (json['target'] as num).toDouble(), minimalTarget: json['minimalTarget'] == null ? null : (json['minimalTarget'] as num).toDouble(), schedule: HabitSchedule.fromJson(json['schedule'] as Json), date: json['date'] as String);
  final HabitKind kind;
  final HabitRule rule;
  final double? target;
  final double? minimalTarget;
  final HabitSchedule schedule;
  final String date;
  Json toJson() => {'kind': kind.wire, 'rule': rule.toJson(), 'target': target == null ? null : _number(target!), 'minimalTarget': minimalTarget == null ? null : _number(minimalTarget!), 'schedule': schedule.toJson(), 'date': date};
  HabitTryInput copyWith({HabitKind? kind, HabitRule? rule, Object? target = _keep, Object? minimalTarget = _keep, HabitSchedule? schedule, String? date}) => HabitTryInput(kind: kind ?? this.kind, rule: rule ?? this.rule, target: identical(target, _keep) ? this.target : (target as num?)?.toDouble(), minimalTarget: identical(minimalTarget, _keep) ? this.minimalTarget : (minimalTarget as num?)?.toDouble(), schedule: schedule ?? this.schedule, date: date ?? this.date);
}

final class HabitInput {
  const HabitInput({required this.name, required this.kind, required this.area, required this.unit, required this.target, required this.minimalTarget, required this.cue, required this.minimalLabel, required this.schedule, required this.templateId, this.auto, this.rule, this.time, this.archived, this.position, required this.effectiveFrom});
  factory HabitInput.fromJson(Json json) => HabitInput(name: json['name'] as String, kind: HabitKind.of(json['kind']), area: Area.of(json['area']), unit: json['unit'] == null ? null : json['unit'] as String, target: json['target'] == null ? null : (json['target'] as num).toDouble(), minimalTarget: json['minimalTarget'] == null ? null : (json['minimalTarget'] as num).toDouble(), cue: json['cue'] == null ? null : json['cue'] as String, minimalLabel: json['minimalLabel'] == null ? null : json['minimalLabel'] as String, schedule: HabitSchedule.fromJson(json['schedule'] as Json), templateId: json['templateId'] == null ? null : json['templateId'] as String, auto: json['auto'] == null ? null : HabitAuto.fromJson(json['auto'] as Json), rule: json['rule'] == null ? null : HabitRule.fromJson(json['rule'] as Json), time: json['time'] == null ? null : json['time'] as String, archived: json['archived'] == null ? null : json['archived'] as bool, position: json['position'] == null ? null : (json['position'] as num).toInt(), effectiveFrom: json['effectiveFrom'] as String);
  final String name;
  final HabitKind kind;
  final Area area;
  final String? unit;
  final double? target;
  final double? minimalTarget;
  final String? cue;
  final String? minimalLabel;
  final HabitSchedule schedule;
  final String? templateId;
  final HabitAuto? auto;
  final HabitRule? rule;
  final String? time;
  final bool? archived;
  final int? position;
  final String effectiveFrom;
  Json toJson() => {'name': name, 'kind': kind.wire, 'area': area.wire, 'unit': unit, 'target': target == null ? null : _number(target!), 'minimalTarget': minimalTarget == null ? null : _number(minimalTarget!), 'cue': cue, 'minimalLabel': minimalLabel, 'schedule': schedule.toJson(), 'templateId': templateId, if (auto != null) 'auto': auto == null ? null : auto!.toJson(), if (rule != null) 'rule': rule == null ? null : rule!.toJson(), if (time != null) 'time': time, if (archived != null) 'archived': archived, if (position != null) 'position': position, 'effectiveFrom': effectiveFrom};
  HabitInput copyWith({String? name, HabitKind? kind, Area? area, Object? unit = _keep, Object? target = _keep, Object? minimalTarget = _keep, Object? cue = _keep, Object? minimalLabel = _keep, HabitSchedule? schedule, Object? templateId = _keep, Object? auto = _keep, Object? rule = _keep, Object? time = _keep, Object? archived = _keep, Object? position = _keep, String? effectiveFrom}) => HabitInput(name: name ?? this.name, kind: kind ?? this.kind, area: area ?? this.area, unit: identical(unit, _keep) ? this.unit : unit as String?, target: identical(target, _keep) ? this.target : (target as num?)?.toDouble(), minimalTarget: identical(minimalTarget, _keep) ? this.minimalTarget : (minimalTarget as num?)?.toDouble(), cue: identical(cue, _keep) ? this.cue : cue as String?, minimalLabel: identical(minimalLabel, _keep) ? this.minimalLabel : minimalLabel as String?, schedule: schedule ?? this.schedule, templateId: identical(templateId, _keep) ? this.templateId : templateId as String?, auto: identical(auto, _keep) ? this.auto : auto as HabitAuto?, rule: identical(rule, _keep) ? this.rule : rule as HabitRule?, time: identical(time, _keep) ? this.time : time as String?, archived: identical(archived, _keep) ? this.archived : archived as bool?, position: identical(position, _keep) ? this.position : position as int?, effectiveFrom: effectiveFrom ?? this.effectiveFrom);
}

final class HabitRemoved {
  const HabitRemoved({required this.id});
  factory HabitRemoved.fromJson(Json json) => HabitRemoved(id: json['id'] as String);
  final String id;
  Json toJson() => {'id': id};
  HabitRemoved copyWith({String? id}) => HabitRemoved(id: id ?? this.id);
}

final class HabitHistory {
  const HabitHistory({required this.habit, required this.from, required this.to, required this.logs, required this.stats});
  factory HabitHistory.fromJson(Json json) => HabitHistory(habit: Habit.fromJson(json['habit'] as Json), from: json['from'] as String, to: json['to'] as String, logs: [for (final item in json['logs'] as List) HabitLog.fromJson(item as Json)], stats: HabitStats.fromJson(json['stats'] as Json));
  final Habit habit;
  final String from;
  final String to;
  final List<HabitLog> logs;
  final HabitStats stats;
  Json toJson() => {'habit': habit.toJson(), 'from': from, 'to': to, 'logs': [for (final item in logs) item.toJson()], 'stats': stats.toJson()};
  HabitHistory copyWith({Habit? habit, String? from, String? to, List<HabitLog>? logs, HabitStats? stats}) => HabitHistory(habit: habit ?? this.habit, from: from ?? this.from, to: to ?? this.to, logs: logs ?? this.logs, stats: stats ?? this.stats);
}

final class HabitLogResult {
  const HabitLogResult({required this.item, required this.xpGained, required this.progress});
  factory HabitLogResult.fromJson(Json json) => HabitLogResult(item: TodayHabit.fromJson(json['item'] as Json), xpGained: (json['xpGained'] as num).toInt(), progress: Progress.fromJson(json['progress'] as Json));
  final TodayHabit item;
  final int xpGained;
  final Progress progress;
  Json toJson() => {'item': item.toJson(), 'xpGained': xpGained, 'progress': progress.toJson()};
  HabitLogResult copyWith({TodayHabit? item, int? xpGained, Progress? progress}) => HabitLogResult(item: item ?? this.item, xpGained: xpGained ?? this.xpGained, progress: progress ?? this.progress);
}

final class HabitLogInput {
  const HabitLogInput({this.status, this.value});
  factory HabitLogInput.fromJson(Json json) => HabitLogInput(status: json['status'] == null ? null : HabitLogAction.of(json['status']), value: json['value'] == null ? null : (json['value'] as num).toDouble());
  final HabitLogAction? status;
  final double? value;
  Json toJson() => {if (status != null) 'status': status == null ? null : status!.wire, if (value != null) 'value': value == null ? null : _number(value!)};
  HabitLogInput copyWith({Object? status = _keep, Object? value = _keep}) => HabitLogInput(status: identical(status, _keep) ? this.status : status as HabitLogAction?, value: identical(value, _keep) ? this.value : (value as num?)?.toDouble());
}

final class ExerciseList {
  const ExerciseList({required this.items});
  factory ExerciseList.fromJson(Json json) => ExerciseList(items: [for (final item in json['items'] as List) Exercise.fromJson(item as Json)]);
  final List<Exercise> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ExerciseList copyWith({List<Exercise>? items}) => ExerciseList(items: items ?? this.items);
}

final class Exercise {
  const Exercise({required this.id, required this.sourceKey, required this.name, required this.namePl, required this.category, required this.equipment, required this.mechanic, required this.tracking, required this.primaryMuscles, required this.secondaryMuscles, this.muscleParts, required this.steps, required this.filmUrl, required this.pictureId, required this.custom, required this.archived});
  factory Exercise.fromJson(Json json) => Exercise(id: json['id'] as String, sourceKey: json['sourceKey'] == null ? null : json['sourceKey'] as String, name: json['name'] as String, namePl: json['namePl'] == null ? null : json['namePl'] as String, category: ExerciseCategory.of(json['category']), equipment: Equipment.of(json['equipment']), mechanic: json['mechanic'] == null ? null : Mechanic.of(json['mechanic']), tracking: Tracking.of(json['tracking']), primaryMuscles: [for (final item in json['primaryMuscles'] as List) Muscle.of(item)], secondaryMuscles: [for (final item in json['secondaryMuscles'] as List) Muscle.of(item)], muscleParts: json['muscleParts'] == null ? null : [for (final item in json['muscleParts'] as List) MusclePart.of(item)], steps: [for (final item in json['steps'] as List) item as String], filmUrl: json['filmUrl'] == null ? null : json['filmUrl'] as String, pictureId: json['pictureId'] == null ? null : json['pictureId'] as String, custom: json['custom'] as bool, archived: json['archived'] as bool);
  final String id;
  final String? sourceKey;
  final String name;
  final String? namePl;
  final ExerciseCategory category;
  final Equipment equipment;
  final Mechanic? mechanic;
  final Tracking tracking;
  final List<Muscle> primaryMuscles;
  final List<Muscle> secondaryMuscles;
  final List<MusclePart>? muscleParts;
  final List<String> steps;
  final String? filmUrl;
  final String? pictureId;
  final bool custom;
  final bool archived;
  Json toJson() => {'id': id, 'sourceKey': sourceKey, 'name': name, 'namePl': namePl, 'category': category.wire, 'equipment': equipment.wire, 'mechanic': mechanic == null ? null : mechanic!.wire, 'tracking': tracking.wire, 'primaryMuscles': [for (final item in primaryMuscles) item.wire], 'secondaryMuscles': [for (final item in secondaryMuscles) item.wire], if (muscleParts != null) 'muscleParts': muscleParts == null ? null : [for (final item in muscleParts!) item.wire], 'steps': steps, 'filmUrl': filmUrl, 'pictureId': pictureId, 'custom': custom, 'archived': archived};
  Exercise copyWith({String? id, Object? sourceKey = _keep, String? name, Object? namePl = _keep, ExerciseCategory? category, Equipment? equipment, Object? mechanic = _keep, Tracking? tracking, List<Muscle>? primaryMuscles, List<Muscle>? secondaryMuscles, Object? muscleParts = _keep, List<String>? steps, Object? filmUrl = _keep, Object? pictureId = _keep, bool? custom, bool? archived}) => Exercise(id: id ?? this.id, sourceKey: identical(sourceKey, _keep) ? this.sourceKey : sourceKey as String?, name: name ?? this.name, namePl: identical(namePl, _keep) ? this.namePl : namePl as String?, category: category ?? this.category, equipment: equipment ?? this.equipment, mechanic: identical(mechanic, _keep) ? this.mechanic : mechanic as Mechanic?, tracking: tracking ?? this.tracking, primaryMuscles: primaryMuscles ?? this.primaryMuscles, secondaryMuscles: secondaryMuscles ?? this.secondaryMuscles, muscleParts: identical(muscleParts, _keep) ? this.muscleParts : muscleParts as List<MusclePart>?, steps: steps ?? this.steps, filmUrl: identical(filmUrl, _keep) ? this.filmUrl : filmUrl as String?, pictureId: identical(pictureId, _keep) ? this.pictureId : pictureId as String?, custom: custom ?? this.custom, archived: archived ?? this.archived);
}

final class ExerciseInput {
  const ExerciseInput({required this.name, required this.equipment, required this.tracking, required this.primaryMuscles, required this.secondaryMuscles, this.muscleParts, this.category, this.steps, this.filmUrl, this.pictureId});
  factory ExerciseInput.fromJson(Json json) => ExerciseInput(name: json['name'] as String, equipment: Equipment.of(json['equipment']), tracking: Tracking.of(json['tracking']), primaryMuscles: [for (final item in json['primaryMuscles'] as List) Muscle.of(item)], secondaryMuscles: [for (final item in json['secondaryMuscles'] as List) Muscle.of(item)], muscleParts: json['muscleParts'] == null ? null : [for (final item in json['muscleParts'] as List) MusclePart.of(item)], category: json['category'] == null ? null : ExerciseCategory.of(json['category']), steps: json['steps'] == null ? null : [for (final item in json['steps'] as List) item as String], filmUrl: json['filmUrl'] == null ? null : json['filmUrl'] as String, pictureId: json['pictureId'] == null ? null : json['pictureId'] as String);
  final String name;
  final Equipment equipment;
  final Tracking tracking;
  final List<Muscle> primaryMuscles;
  final List<Muscle> secondaryMuscles;
  final List<MusclePart>? muscleParts;
  final ExerciseCategory? category;
  final List<String>? steps;
  final String? filmUrl;
  final String? pictureId;
  Json toJson() => {'name': name, 'equipment': equipment.wire, 'tracking': tracking.wire, 'primaryMuscles': [for (final item in primaryMuscles) item.wire], 'secondaryMuscles': [for (final item in secondaryMuscles) item.wire], if (muscleParts != null) 'muscleParts': muscleParts == null ? null : [for (final item in muscleParts!) item.wire], if (category != null) 'category': category == null ? null : category!.wire, if (steps != null) 'steps': steps, if (filmUrl != null) 'filmUrl': filmUrl, if (pictureId != null) 'pictureId': pictureId};
  ExerciseInput copyWith({String? name, Equipment? equipment, Tracking? tracking, List<Muscle>? primaryMuscles, List<Muscle>? secondaryMuscles, Object? muscleParts = _keep, Object? category = _keep, Object? steps = _keep, Object? filmUrl = _keep, Object? pictureId = _keep}) => ExerciseInput(name: name ?? this.name, equipment: equipment ?? this.equipment, tracking: tracking ?? this.tracking, primaryMuscles: primaryMuscles ?? this.primaryMuscles, secondaryMuscles: secondaryMuscles ?? this.secondaryMuscles, muscleParts: identical(muscleParts, _keep) ? this.muscleParts : muscleParts as List<MusclePart>?, category: identical(category, _keep) ? this.category : category as ExerciseCategory?, steps: identical(steps, _keep) ? this.steps : steps as List<String>?, filmUrl: identical(filmUrl, _keep) ? this.filmUrl : filmUrl as String?, pictureId: identical(pictureId, _keep) ? this.pictureId : pictureId as String?);
}

final class ExerciseProgress {
  const ExerciseProgress({required this.exercise, required this.sessions, required this.bests});
  factory ExerciseProgress.fromJson(Json json) => ExerciseProgress(exercise: Exercise.fromJson(json['exercise'] as Json), sessions: [for (final item in json['sessions'] as List) PastSession.fromJson(item as Json)], bests: Bests.fromJson(json['bests'] as Json));
  final Exercise exercise;
  final List<PastSession> sessions;
  final Bests bests;
  Json toJson() => {'exercise': exercise.toJson(), 'sessions': [for (final item in sessions) item.toJson()], 'bests': bests.toJson()};
  ExerciseProgress copyWith({Exercise? exercise, List<PastSession>? sessions, Bests? bests}) => ExerciseProgress(exercise: exercise ?? this.exercise, sessions: sessions ?? this.sessions, bests: bests ?? this.bests);
}

final class PastSession {
  const PastSession({required this.workoutId, required this.date, required this.sets, required this.bests});
  factory PastSession.fromJson(Json json) => PastSession(workoutId: json['workoutId'] as String, date: json['date'] as String, sets: [for (final item in json['sets'] as List) PastSet.fromJson(item as Json)], bests: Bests.fromJson(json['bests'] as Json));
  final String workoutId;
  final String date;
  final List<PastSet> sets;
  final Bests bests;
  Json toJson() => {'workoutId': workoutId, 'date': date, 'sets': [for (final item in sets) item.toJson()], 'bests': bests.toJson()};
  PastSession copyWith({String? workoutId, String? date, List<PastSet>? sets, Bests? bests}) => PastSession(workoutId: workoutId ?? this.workoutId, date: date ?? this.date, sets: sets ?? this.sets, bests: bests ?? this.bests);
}

final class PastSet implements SetValues {
  const PastSet({required this.type, required this.weightKg, required this.reps, required this.rir, required this.durationSec});
  factory PastSet.fromJson(Json json) => PastSet(type: SetType.of(json['type']), weightKg: json['weightKg'] == null ? null : (json['weightKg'] as num).toDouble(), reps: json['reps'] == null ? null : (json['reps'] as num).toInt(), rir: json['rir'] == null ? null : (json['rir'] as num).toInt(), durationSec: json['durationSec'] == null ? null : (json['durationSec'] as num).toInt());
  @override
  final SetType type;
  @override
  final double? weightKg;
  @override
  final int? reps;
  @override
  final int? rir;
  @override
  final int? durationSec;
  Json toJson() => {'type': type.wire, 'weightKg': weightKg == null ? null : _number(weightKg!), 'reps': reps, 'rir': rir, 'durationSec': durationSec};
  PastSet copyWith({SetType? type, Object? weightKg = _keep, Object? reps = _keep, Object? rir = _keep, Object? durationSec = _keep}) => PastSet(type: type ?? this.type, weightKg: identical(weightKg, _keep) ? this.weightKg : (weightKg as num?)?.toDouble(), reps: identical(reps, _keep) ? this.reps : reps as int?, rir: identical(rir, _keep) ? this.rir : rir as int?, durationSec: identical(durationSec, _keep) ? this.durationSec : durationSec as int?);
}

final class Bests {
  const Bests({required this.weight, required this.e1rm, required this.volume, required this.reps});
  factory Bests.fromJson(Json json) => Bests(weight: json['weight'] == null ? null : (json['weight'] as num).toDouble(), e1rm: json['e1rm'] == null ? null : (json['e1rm'] as num).toDouble(), volume: json['volume'] == null ? null : (json['volume'] as num).toDouble(), reps: json['reps'] == null ? null : (json['reps'] as num).toDouble());
  final double? weight;
  final double? e1rm;
  final double? volume;
  final double? reps;
  Json toJson() => {'weight': weight == null ? null : _number(weight!), 'e1rm': e1rm == null ? null : _number(e1rm!), 'volume': volume == null ? null : _number(volume!), 'reps': reps == null ? null : _number(reps!)};
  Bests copyWith({Object? weight = _keep, Object? e1rm = _keep, Object? volume = _keep, Object? reps = _keep}) => Bests(weight: identical(weight, _keep) ? this.weight : (weight as num?)?.toDouble(), e1rm: identical(e1rm, _keep) ? this.e1rm : (e1rm as num?)?.toDouble(), volume: identical(volume, _keep) ? this.volume : (volume as num?)?.toDouble(), reps: identical(reps, _keep) ? this.reps : (reps as num?)?.toDouble());
}

final class ProgramList {
  const ProgramList({required this.items});
  factory ProgramList.fromJson(Json json) => ProgramList(items: [for (final item in json['items'] as List) Program.fromJson(item as Json)]);
  final List<Program> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ProgramList copyWith({List<Program>? items}) => ProgramList(items: items ?? this.items);
}

final class Program {
  const Program({required this.id, required this.name, required this.note, required this.active, required this.days, required this.createdAt, required this.updatedAt});
  factory Program.fromJson(Json json) => Program(id: json['id'] as String, name: json['name'] as String, note: json['note'] == null ? null : json['note'] as String, active: json['active'] as bool, days: [for (final item in json['days'] as List) ProgramDay.fromJson(item as Json)], createdAt: json['createdAt'] as String, updatedAt: json['updatedAt'] as String);
  final String id;
  final String name;
  final String? note;
  final bool active;
  final List<ProgramDay> days;
  final String createdAt;
  final String updatedAt;
  Json toJson() => {'id': id, 'name': name, 'note': note, 'active': active, 'days': [for (final item in days) item.toJson()], 'createdAt': createdAt, 'updatedAt': updatedAt};
  Program copyWith({String? id, String? name, Object? note = _keep, bool? active, List<ProgramDay>? days, String? createdAt, String? updatedAt}) => Program(id: id ?? this.id, name: name ?? this.name, note: identical(note, _keep) ? this.note : note as String?, active: active ?? this.active, days: days ?? this.days, createdAt: createdAt ?? this.createdAt, updatedAt: updatedAt ?? this.updatedAt);
}

final class ProgramDay {
  const ProgramDay({required this.id, required this.name, required this.weekdays, required this.exercises});
  factory ProgramDay.fromJson(Json json) => ProgramDay(id: json['id'] as String, name: json['name'] as String, weekdays: [for (final item in json['weekdays'] as List) (item as num).toInt()], exercises: [for (final item in json['exercises'] as List) ProgramExercise.fromJson(item as Json)]);
  final String id;
  final String name;
  final List<int> weekdays;
  final List<ProgramExercise> exercises;
  Json toJson() => {'id': id, 'name': name, 'weekdays': weekdays, 'exercises': [for (final item in exercises) item.toJson()]};
  ProgramDay copyWith({String? id, String? name, List<int>? weekdays, List<ProgramExercise>? exercises}) => ProgramDay(id: id ?? this.id, name: name ?? this.name, weekdays: weekdays ?? this.weekdays, exercises: exercises ?? this.exercises);
}

final class ProgramExercise {
  const ProgramExercise({required this.id, required this.exerciseId, required this.supersetGroup, required this.note, required this.sets, required this.repMin, required this.repMax, required this.targetRir, required this.restSec, required this.progression});
  factory ProgramExercise.fromJson(Json json) => ProgramExercise(id: json['id'] as String, exerciseId: json['exerciseId'] as String, supersetGroup: json['supersetGroup'] == null ? null : (json['supersetGroup'] as num).toInt(), note: json['note'] == null ? null : json['note'] as String, sets: (json['sets'] as num).toInt(), repMin: (json['repMin'] as num).toInt(), repMax: (json['repMax'] as num).toInt(), targetRir: json['targetRir'] == null ? null : (json['targetRir'] as num).toInt(), restSec: json['restSec'] == null ? null : (json['restSec'] as num).toInt(), progression: Progression.fromJson(json['progression'] as Json));
  final String id;
  final String exerciseId;
  final int? supersetGroup;
  final String? note;
  final int sets;
  final int repMin;
  final int repMax;
  final int? targetRir;
  final int? restSec;
  final Progression progression;
  Json toJson() => {'id': id, 'exerciseId': exerciseId, 'supersetGroup': supersetGroup, 'note': note, 'sets': sets, 'repMin': repMin, 'repMax': repMax, 'targetRir': targetRir, 'restSec': restSec, 'progression': progression.toJson()};
  ProgramExercise copyWith({String? id, String? exerciseId, Object? supersetGroup = _keep, Object? note = _keep, int? sets, int? repMin, int? repMax, Object? targetRir = _keep, Object? restSec = _keep, Progression? progression}) => ProgramExercise(id: id ?? this.id, exerciseId: exerciseId ?? this.exerciseId, supersetGroup: identical(supersetGroup, _keep) ? this.supersetGroup : supersetGroup as int?, note: identical(note, _keep) ? this.note : note as String?, sets: sets ?? this.sets, repMin: repMin ?? this.repMin, repMax: repMax ?? this.repMax, targetRir: identical(targetRir, _keep) ? this.targetRir : targetRir as int?, restSec: identical(restSec, _keep) ? this.restSec : restSec as int?, progression: progression ?? this.progression);
}

final class Progression {
  const Progression({required this.type, required this.incrementKg});
  factory Progression.fromJson(Json json) => Progression(type: ProgressionType.of(json['type']), incrementKg: (json['incrementKg'] as num).toDouble());
  final ProgressionType type;
  final double incrementKg;
  Json toJson() => {'type': type.wire, 'incrementKg': _number(incrementKg)};
  Progression copyWith({ProgressionType? type, double? incrementKg}) => Progression(type: type ?? this.type, incrementKg: incrementKg ?? this.incrementKg);
}

final class ProgramInput {
  const ProgramInput({required this.name, required this.note, required this.active, required this.days});
  factory ProgramInput.fromJson(Json json) => ProgramInput(name: json['name'] as String, note: json['note'] == null ? null : json['note'] as String, active: json['active'] as bool, days: [for (final item in json['days'] as List) ProgramDay.fromJson(item as Json)]);
  final String name;
  final String? note;
  final bool active;
  final List<ProgramDay> days;
  Json toJson() => {'name': name, 'note': note, 'active': active, 'days': [for (final item in days) item.toJson()]};
  ProgramInput copyWith({String? name, Object? note = _keep, bool? active, List<ProgramDay>? days}) => ProgramInput(name: name ?? this.name, note: identical(note, _keep) ? this.note : note as String?, active: active ?? this.active, days: days ?? this.days);
}

final class WorkoutList {
  const WorkoutList({required this.items});
  factory WorkoutList.fromJson(Json json) => WorkoutList(items: [for (final item in json['items'] as List) WorkoutSummary.fromJson(item as Json)]);
  final List<WorkoutSummary> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  WorkoutList copyWith({List<WorkoutSummary>? items}) => WorkoutList(items: items ?? this.items);
}

final class WorkoutSummary {
  const WorkoutSummary({required this.id, required this.date, required this.name, required this.startedAt, required this.finishedAt, required this.exercises, required this.sets, required this.volumeKg});
  factory WorkoutSummary.fromJson(Json json) => WorkoutSummary(id: json['id'] as String, date: json['date'] as String, name: json['name'] as String, startedAt: json['startedAt'] as String, finishedAt: json['finishedAt'] == null ? null : json['finishedAt'] as String, exercises: (json['exercises'] as num).toInt(), sets: (json['sets'] as num).toInt(), volumeKg: (json['volumeKg'] as num).toDouble());
  final String id;
  final String date;
  final String name;
  final String startedAt;
  final String? finishedAt;
  final int exercises;
  final int sets;
  final double volumeKg;
  Json toJson() => {'id': id, 'date': date, 'name': name, 'startedAt': startedAt, 'finishedAt': finishedAt, 'exercises': exercises, 'sets': sets, 'volumeKg': _number(volumeKg)};
  WorkoutSummary copyWith({String? id, String? date, String? name, String? startedAt, Object? finishedAt = _keep, int? exercises, int? sets, double? volumeKg}) => WorkoutSummary(id: id ?? this.id, date: date ?? this.date, name: name ?? this.name, startedAt: startedAt ?? this.startedAt, finishedAt: identical(finishedAt, _keep) ? this.finishedAt : finishedAt as String?, exercises: exercises ?? this.exercises, sets: sets ?? this.sets, volumeKg: volumeKg ?? this.volumeKg);
}

final class Workout {
  const Workout({required this.id, required this.rev, required this.date, required this.name, required this.startedAt, required this.finishedAt, required this.programId, required this.programDayId, required this.bodyweightKg, required this.note, required this.exercises, required this.updatedAt});
  factory Workout.fromJson(Json json) => Workout(id: json['id'] as String, rev: (json['rev'] as num).toInt(), date: json['date'] as String, name: json['name'] as String, startedAt: json['startedAt'] as String, finishedAt: json['finishedAt'] == null ? null : json['finishedAt'] as String, programId: json['programId'] == null ? null : json['programId'] as String, programDayId: json['programDayId'] == null ? null : json['programDayId'] as String, bodyweightKg: json['bodyweightKg'] == null ? null : (json['bodyweightKg'] as num).toDouble(), note: json['note'] == null ? null : json['note'] as String, exercises: [for (final item in json['exercises'] as List) WorkoutExercise.fromJson(item as Json)], updatedAt: json['updatedAt'] as String);
  final String id;
  final int rev;
  final String date;
  final String name;
  final String startedAt;
  final String? finishedAt;
  final String? programId;
  final String? programDayId;
  final double? bodyweightKg;
  final String? note;
  final List<WorkoutExercise> exercises;
  final String updatedAt;
  Json toJson() => {'id': id, 'rev': rev, 'date': date, 'name': name, 'startedAt': startedAt, 'finishedAt': finishedAt, 'programId': programId, 'programDayId': programDayId, 'bodyweightKg': bodyweightKg == null ? null : _number(bodyweightKg!), 'note': note, 'exercises': [for (final item in exercises) item.toJson()], 'updatedAt': updatedAt};
  Workout copyWith({String? id, int? rev, String? date, String? name, String? startedAt, Object? finishedAt = _keep, Object? programId = _keep, Object? programDayId = _keep, Object? bodyweightKg = _keep, Object? note = _keep, List<WorkoutExercise>? exercises, String? updatedAt}) => Workout(id: id ?? this.id, rev: rev ?? this.rev, date: date ?? this.date, name: name ?? this.name, startedAt: startedAt ?? this.startedAt, finishedAt: identical(finishedAt, _keep) ? this.finishedAt : finishedAt as String?, programId: identical(programId, _keep) ? this.programId : programId as String?, programDayId: identical(programDayId, _keep) ? this.programDayId : programDayId as String?, bodyweightKg: identical(bodyweightKg, _keep) ? this.bodyweightKg : (bodyweightKg as num?)?.toDouble(), note: identical(note, _keep) ? this.note : note as String?, exercises: exercises ?? this.exercises, updatedAt: updatedAt ?? this.updatedAt);
}

final class WorkoutExercise {
  const WorkoutExercise({required this.id, required this.exerciseId, required this.supersetGroup, required this.note, required this.prescription, required this.sets});
  factory WorkoutExercise.fromJson(Json json) => WorkoutExercise(id: json['id'] as String, exerciseId: json['exerciseId'] as String, supersetGroup: json['supersetGroup'] == null ? null : (json['supersetGroup'] as num).toInt(), note: json['note'] == null ? null : json['note'] as String, prescription: json['prescription'] == null ? null : Prescription.fromJson(json['prescription'] as Json), sets: [for (final item in json['sets'] as List) WorkoutSet.fromJson(item as Json)]);
  final String id;
  final String exerciseId;
  final int? supersetGroup;
  final String? note;
  final Prescription? prescription;
  final List<WorkoutSet> sets;
  Json toJson() => {'id': id, 'exerciseId': exerciseId, 'supersetGroup': supersetGroup, 'note': note, 'prescription': prescription == null ? null : prescription!.toJson(), 'sets': [for (final item in sets) item.toJson()]};
  WorkoutExercise copyWith({String? id, String? exerciseId, Object? supersetGroup = _keep, Object? note = _keep, Object? prescription = _keep, List<WorkoutSet>? sets}) => WorkoutExercise(id: id ?? this.id, exerciseId: exerciseId ?? this.exerciseId, supersetGroup: identical(supersetGroup, _keep) ? this.supersetGroup : supersetGroup as int?, note: identical(note, _keep) ? this.note : note as String?, prescription: identical(prescription, _keep) ? this.prescription : prescription as Prescription?, sets: sets ?? this.sets);
}

final class Prescription {
  const Prescription({required this.sets, required this.repMin, required this.repMax, required this.targetRir, required this.restSec, required this.progression});
  factory Prescription.fromJson(Json json) => Prescription(sets: (json['sets'] as num).toInt(), repMin: (json['repMin'] as num).toInt(), repMax: (json['repMax'] as num).toInt(), targetRir: json['targetRir'] == null ? null : (json['targetRir'] as num).toInt(), restSec: json['restSec'] == null ? null : (json['restSec'] as num).toInt(), progression: Progression.fromJson(json['progression'] as Json));
  final int sets;
  final int repMin;
  final int repMax;
  final int? targetRir;
  final int? restSec;
  final Progression progression;
  Json toJson() => {'sets': sets, 'repMin': repMin, 'repMax': repMax, 'targetRir': targetRir, 'restSec': restSec, 'progression': progression.toJson()};
  Prescription copyWith({int? sets, int? repMin, int? repMax, Object? targetRir = _keep, Object? restSec = _keep, Progression? progression}) => Prescription(sets: sets ?? this.sets, repMin: repMin ?? this.repMin, repMax: repMax ?? this.repMax, targetRir: identical(targetRir, _keep) ? this.targetRir : targetRir as int?, restSec: identical(restSec, _keep) ? this.restSec : restSec as int?, progression: progression ?? this.progression);
}

final class WorkoutSet implements SetValues {
  const WorkoutSet({required this.id, required this.type, required this.weightKg, required this.reps, required this.rir, required this.durationSec, required this.completedAt});
  factory WorkoutSet.fromJson(Json json) => WorkoutSet(id: json['id'] as String, type: SetType.of(json['type']), weightKg: json['weightKg'] == null ? null : (json['weightKg'] as num).toDouble(), reps: json['reps'] == null ? null : (json['reps'] as num).toInt(), rir: json['rir'] == null ? null : (json['rir'] as num).toInt(), durationSec: json['durationSec'] == null ? null : (json['durationSec'] as num).toInt(), completedAt: json['completedAt'] == null ? null : json['completedAt'] as String);
  final String id;
  @override
  final SetType type;
  @override
  final double? weightKg;
  @override
  final int? reps;
  @override
  final int? rir;
  @override
  final int? durationSec;
  final String? completedAt;
  Json toJson() => {'id': id, 'type': type.wire, 'weightKg': weightKg == null ? null : _number(weightKg!), 'reps': reps, 'rir': rir, 'durationSec': durationSec, 'completedAt': completedAt};
  WorkoutSet copyWith({String? id, SetType? type, Object? weightKg = _keep, Object? reps = _keep, Object? rir = _keep, Object? durationSec = _keep, Object? completedAt = _keep}) => WorkoutSet(id: id ?? this.id, type: type ?? this.type, weightKg: identical(weightKg, _keep) ? this.weightKg : (weightKg as num?)?.toDouble(), reps: identical(reps, _keep) ? this.reps : reps as int?, rir: identical(rir, _keep) ? this.rir : rir as int?, durationSec: identical(durationSec, _keep) ? this.durationSec : durationSec as int?, completedAt: identical(completedAt, _keep) ? this.completedAt : completedAt as String?);
}

final class WorkoutSaved {
  const WorkoutSaved({required this.workout, required this.xpGained, required this.progress, required this.records});
  factory WorkoutSaved.fromJson(Json json) => WorkoutSaved(workout: Workout.fromJson(json['workout'] as Json), xpGained: (json['xpGained'] as num).toInt(), progress: Progress.fromJson(json['progress'] as Json), records: [for (final item in json['records'] as List) WorkoutRecord.fromJson(item as Json)]);
  final Workout workout;
  final int xpGained;
  final Progress progress;
  final List<WorkoutRecord> records;
  Json toJson() => {'workout': workout.toJson(), 'xpGained': xpGained, 'progress': progress.toJson(), 'records': [for (final item in records) item.toJson()]};
  WorkoutSaved copyWith({Workout? workout, int? xpGained, Progress? progress, List<WorkoutRecord>? records}) => WorkoutSaved(workout: workout ?? this.workout, xpGained: xpGained ?? this.xpGained, progress: progress ?? this.progress, records: records ?? this.records);
}

final class WorkoutRecord {
  const WorkoutRecord({required this.exerciseId, required this.kind, required this.value, required this.previous});
  factory WorkoutRecord.fromJson(Json json) => WorkoutRecord(exerciseId: json['exerciseId'] as String, kind: RecordKind.of(json['kind']), value: (json['value'] as num).toDouble(), previous: (json['previous'] as num).toDouble());
  final String exerciseId;
  final RecordKind kind;
  final double value;
  final double previous;
  Json toJson() => {'exerciseId': exerciseId, 'kind': kind.wire, 'value': _number(value), 'previous': _number(previous)};
  WorkoutRecord copyWith({String? exerciseId, RecordKind? kind, double? value, double? previous}) => WorkoutRecord(exerciseId: exerciseId ?? this.exerciseId, kind: kind ?? this.kind, value: value ?? this.value, previous: previous ?? this.previous);
}

final class WorkoutInput {
  const WorkoutInput({required this.rev, required this.date, required this.name, required this.startedAt, required this.finishedAt, required this.programId, required this.programDayId, required this.bodyweightKg, required this.note, required this.exercises});
  factory WorkoutInput.fromJson(Json json) => WorkoutInput(rev: (json['rev'] as num).toInt(), date: json['date'] as String, name: json['name'] as String, startedAt: json['startedAt'] as String, finishedAt: json['finishedAt'] == null ? null : json['finishedAt'] as String, programId: json['programId'] == null ? null : json['programId'] as String, programDayId: json['programDayId'] == null ? null : json['programDayId'] as String, bodyweightKg: json['bodyweightKg'] == null ? null : (json['bodyweightKg'] as num).toDouble(), note: json['note'] == null ? null : json['note'] as String, exercises: [for (final item in json['exercises'] as List) WorkoutExercise.fromJson(item as Json)]);
  final int rev;
  final String date;
  final String name;
  final String startedAt;
  final String? finishedAt;
  final String? programId;
  final String? programDayId;
  final double? bodyweightKg;
  final String? note;
  final List<WorkoutExercise> exercises;
  Json toJson() => {'rev': rev, 'date': date, 'name': name, 'startedAt': startedAt, 'finishedAt': finishedAt, 'programId': programId, 'programDayId': programDayId, 'bodyweightKg': bodyweightKg == null ? null : _number(bodyweightKg!), 'note': note, 'exercises': [for (final item in exercises) item.toJson()]};
  WorkoutInput copyWith({int? rev, String? date, String? name, String? startedAt, Object? finishedAt = _keep, Object? programId = _keep, Object? programDayId = _keep, Object? bodyweightKg = _keep, Object? note = _keep, List<WorkoutExercise>? exercises}) => WorkoutInput(rev: rev ?? this.rev, date: date ?? this.date, name: name ?? this.name, startedAt: startedAt ?? this.startedAt, finishedAt: identical(finishedAt, _keep) ? this.finishedAt : finishedAt as String?, programId: identical(programId, _keep) ? this.programId : programId as String?, programDayId: identical(programDayId, _keep) ? this.programDayId : programDayId as String?, bodyweightKg: identical(bodyweightKg, _keep) ? this.bodyweightKg : (bodyweightKg as num?)?.toDouble(), note: identical(note, _keep) ? this.note : note as String?, exercises: exercises ?? this.exercises);
}

final class TrainingPack {
  const TrainingPack({required this.programs, required this.activeWorkout, required this.history, required this.bodyweightKg, required this.lastProgramDayId, required this.recent});
  factory TrainingPack.fromJson(Json json) => TrainingPack(programs: [for (final item in json['programs'] as List) Program.fromJson(item as Json)], activeWorkout: json['activeWorkout'] == null ? null : Workout.fromJson(json['activeWorkout'] as Json), history: [for (final item in json['history'] as List) ExerciseHistory.fromJson(item as Json)], bodyweightKg: json['bodyweightKg'] == null ? null : (json['bodyweightKg'] as num).toDouble(), lastProgramDayId: json['lastProgramDayId'] == null ? null : json['lastProgramDayId'] as String, recent: [for (final item in json['recent'] as List) WorkoutSummary.fromJson(item as Json)]);
  final List<Program> programs;
  final Workout? activeWorkout;
  final List<ExerciseHistory> history;
  final double? bodyweightKg;
  final String? lastProgramDayId;
  final List<WorkoutSummary> recent;
  Json toJson() => {'programs': [for (final item in programs) item.toJson()], 'activeWorkout': activeWorkout == null ? null : activeWorkout!.toJson(), 'history': [for (final item in history) item.toJson()], 'bodyweightKg': bodyweightKg == null ? null : _number(bodyweightKg!), 'lastProgramDayId': lastProgramDayId, 'recent': [for (final item in recent) item.toJson()]};
  TrainingPack copyWith({List<Program>? programs, Object? activeWorkout = _keep, List<ExerciseHistory>? history, Object? bodyweightKg = _keep, Object? lastProgramDayId = _keep, List<WorkoutSummary>? recent}) => TrainingPack(programs: programs ?? this.programs, activeWorkout: identical(activeWorkout, _keep) ? this.activeWorkout : activeWorkout as Workout?, history: history ?? this.history, bodyweightKg: identical(bodyweightKg, _keep) ? this.bodyweightKg : (bodyweightKg as num?)?.toDouble(), lastProgramDayId: identical(lastProgramDayId, _keep) ? this.lastProgramDayId : lastProgramDayId as String?, recent: recent ?? this.recent);
}

final class ExerciseHistory {
  const ExerciseHistory({required this.exerciseId, required this.sessions, required this.bests});
  factory ExerciseHistory.fromJson(Json json) => ExerciseHistory(exerciseId: json['exerciseId'] as String, sessions: [for (final item in json['sessions'] as List) PastSession.fromJson(item as Json)], bests: Bests.fromJson(json['bests'] as Json));
  final String exerciseId;
  final List<PastSession> sessions;
  final Bests bests;
  Json toJson() => {'exerciseId': exerciseId, 'sessions': [for (final item in sessions) item.toJson()], 'bests': bests.toJson()};
  ExerciseHistory copyWith({String? exerciseId, List<PastSession>? sessions, Bests? bests}) => ExerciseHistory(exerciseId: exerciseId ?? this.exerciseId, sessions: sessions ?? this.sessions, bests: bests ?? this.bests);
}

final class TrainingSummary {
  const TrainingSummary({required this.weeks});
  factory TrainingSummary.fromJson(Json json) => TrainingSummary(weeks: [for (final item in json['weeks'] as List) TrainingWeek.fromJson(item as Json)]);
  final List<TrainingWeek> weeks;
  Json toJson() => {'weeks': [for (final item in weeks) item.toJson()]};
  TrainingSummary copyWith({List<TrainingWeek>? weeks}) => TrainingSummary(weeks: weeks ?? this.weeks);
}

final class TrainingWeek {
  const TrainingWeek({required this.weekStart, required this.workouts, required this.hardSets, required this.volumeKg, required this.muscles});
  factory TrainingWeek.fromJson(Json json) => TrainingWeek(weekStart: json['weekStart'] as String, workouts: (json['workouts'] as num).toInt(), hardSets: (json['hardSets'] as num).toDouble(), volumeKg: (json['volumeKg'] as num).toDouble(), muscles: [for (final item in json['muscles'] as List) MuscleSets.fromJson(item as Json)]);
  final String weekStart;
  final int workouts;
  final double hardSets;
  final double volumeKg;
  final List<MuscleSets> muscles;
  Json toJson() => {'weekStart': weekStart, 'workouts': workouts, 'hardSets': _number(hardSets), 'volumeKg': _number(volumeKg), 'muscles': [for (final item in muscles) item.toJson()]};
  TrainingWeek copyWith({String? weekStart, int? workouts, double? hardSets, double? volumeKg, List<MuscleSets>? muscles}) => TrainingWeek(weekStart: weekStart ?? this.weekStart, workouts: workouts ?? this.workouts, hardSets: hardSets ?? this.hardSets, volumeKg: volumeKg ?? this.volumeKg, muscles: muscles ?? this.muscles);
}

final class MuscleSets {
  const MuscleSets({required this.muscle, required this.sets, this.parts});
  factory MuscleSets.fromJson(Json json) => MuscleSets(muscle: Muscle.of(json['muscle']), sets: (json['sets'] as num).toDouble(), parts: json['parts'] == null ? null : [for (final item in json['parts'] as List) PartSets.fromJson(item as Json)]);
  final Muscle muscle;
  final double sets;
  final List<PartSets>? parts;
  Json toJson() => {'muscle': muscle.wire, 'sets': _number(sets), if (parts != null) 'parts': parts == null ? null : [for (final item in parts!) item.toJson()]};
  MuscleSets copyWith({Muscle? muscle, double? sets, Object? parts = _keep}) => MuscleSets(muscle: muscle ?? this.muscle, sets: sets ?? this.sets, parts: identical(parts, _keep) ? this.parts : parts as List<PartSets>?);
}

final class PartSets {
  const PartSets({required this.part, required this.sets});
  factory PartSets.fromJson(Json json) => PartSets(part: MusclePart.of(json['part']), sets: (json['sets'] as num).toDouble());
  final MusclePart part;
  final double sets;
  Json toJson() => {'part': part.wire, 'sets': _number(sets)};
  PartSets copyWith({MusclePart? part, double? sets}) => PartSets(part: part ?? this.part, sets: sets ?? this.sets);
}

final class MeasurementList {
  const MeasurementList({required this.items});
  factory MeasurementList.fromJson(Json json) => MeasurementList(items: [for (final item in json['items'] as List) Measurement.fromJson(item as Json)]);
  final List<Measurement> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  MeasurementList copyWith({List<Measurement>? items}) => MeasurementList(items: items ?? this.items);
}

final class Measurement {
  const Measurement({required this.metric, required this.date, required this.value, required this.updatedAt});
  factory Measurement.fromJson(Json json) => Measurement(metric: MeasurementMetric.of(json['metric']), date: json['date'] as String, value: (json['value'] as num).toDouble(), updatedAt: json['updatedAt'] as String);
  final MeasurementMetric metric;
  final String date;
  final double value;
  final String updatedAt;
  Json toJson() => {'metric': metric.wire, 'date': date, 'value': _number(value), 'updatedAt': updatedAt};
  Measurement copyWith({MeasurementMetric? metric, String? date, double? value, String? updatedAt}) => Measurement(metric: metric ?? this.metric, date: date ?? this.date, value: value ?? this.value, updatedAt: updatedAt ?? this.updatedAt);
}

final class MeasurementSaved {
  const MeasurementSaved({required this.measurement, required this.xpGained, required this.progress});
  factory MeasurementSaved.fromJson(Json json) => MeasurementSaved(measurement: Measurement.fromJson(json['measurement'] as Json), xpGained: (json['xpGained'] as num).toInt(), progress: Progress.fromJson(json['progress'] as Json));
  final Measurement measurement;
  final int xpGained;
  final Progress progress;
  Json toJson() => {'measurement': measurement.toJson(), 'xpGained': xpGained, 'progress': progress.toJson()};
  MeasurementSaved copyWith({Measurement? measurement, int? xpGained, Progress? progress}) => MeasurementSaved(measurement: measurement ?? this.measurement, xpGained: xpGained ?? this.xpGained, progress: progress ?? this.progress);
}

final class MeasurementInput {
  const MeasurementInput({required this.value});
  factory MeasurementInput.fromJson(Json json) => MeasurementInput(value: (json['value'] as num).toDouble());
  final double value;
  Json toJson() => {'value': _number(value)};
  MeasurementInput copyWith({double? value}) => MeasurementInput(value: value ?? this.value);
}

final class MeasurementRemoved {
  const MeasurementRemoved({required this.metric, required this.date});
  factory MeasurementRemoved.fromJson(Json json) => MeasurementRemoved(metric: MeasurementMetric.of(json['metric']), date: json['date'] as String);
  final MeasurementMetric metric;
  final String date;
  Json toJson() => {'metric': metric.wire, 'date': date};
  MeasurementRemoved copyWith({MeasurementMetric? metric, String? date}) => MeasurementRemoved(metric: metric ?? this.metric, date: date ?? this.date);
}

final class NightList {
  const NightList({required this.items});
  factory NightList.fromJson(Json json) => NightList(items: [for (final item in json['items'] as List) Night.fromJson(item as Json)]);
  final List<Night> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  NightList copyWith({List<Night>? items}) => NightList(items: items ?? this.items);
}

final class Night {
  const Night({required this.date, required this.tracker, required this.startedAt, required this.endedAt, required this.asleepMin, required this.deepMin, required this.remMin, required this.lightMin, required this.restingHr, required this.hrvMs, required this.breathsPerMin, required this.updatedAt});
  factory Night.fromJson(Json json) => Night(date: json['date'] as String, tracker: json['tracker'] as String, startedAt: json['startedAt'] as String, endedAt: json['endedAt'] as String, asleepMin: (json['asleepMin'] as num).toInt(), deepMin: json['deepMin'] == null ? null : (json['deepMin'] as num).toInt(), remMin: json['remMin'] == null ? null : (json['remMin'] as num).toInt(), lightMin: json['lightMin'] == null ? null : (json['lightMin'] as num).toInt(), restingHr: json['restingHr'] == null ? null : (json['restingHr'] as num).toDouble(), hrvMs: json['hrvMs'] == null ? null : (json['hrvMs'] as num).toDouble(), breathsPerMin: json['breathsPerMin'] == null ? null : (json['breathsPerMin'] as num).toDouble(), updatedAt: json['updatedAt'] as String);
  final String date;
  final String tracker;
  final String startedAt;
  final String endedAt;
  final int asleepMin;
  final int? deepMin;
  final int? remMin;
  final int? lightMin;
  final double? restingHr;
  final double? hrvMs;
  final double? breathsPerMin;
  final String updatedAt;
  Json toJson() => {'date': date, 'tracker': tracker, 'startedAt': startedAt, 'endedAt': endedAt, 'asleepMin': asleepMin, 'deepMin': deepMin, 'remMin': remMin, 'lightMin': lightMin, 'restingHr': restingHr == null ? null : _number(restingHr!), 'hrvMs': hrvMs == null ? null : _number(hrvMs!), 'breathsPerMin': breathsPerMin == null ? null : _number(breathsPerMin!), 'updatedAt': updatedAt};
  Night copyWith({String? date, String? tracker, String? startedAt, String? endedAt, int? asleepMin, Object? deepMin = _keep, Object? remMin = _keep, Object? lightMin = _keep, Object? restingHr = _keep, Object? hrvMs = _keep, Object? breathsPerMin = _keep, String? updatedAt}) => Night(date: date ?? this.date, tracker: tracker ?? this.tracker, startedAt: startedAt ?? this.startedAt, endedAt: endedAt ?? this.endedAt, asleepMin: asleepMin ?? this.asleepMin, deepMin: identical(deepMin, _keep) ? this.deepMin : deepMin as int?, remMin: identical(remMin, _keep) ? this.remMin : remMin as int?, lightMin: identical(lightMin, _keep) ? this.lightMin : lightMin as int?, restingHr: identical(restingHr, _keep) ? this.restingHr : (restingHr as num?)?.toDouble(), hrvMs: identical(hrvMs, _keep) ? this.hrvMs : (hrvMs as num?)?.toDouble(), breathsPerMin: identical(breathsPerMin, _keep) ? this.breathsPerMin : (breathsPerMin as num?)?.toDouble(), updatedAt: updatedAt ?? this.updatedAt);
}

final class NightDetail {
  const NightDetail({required this.night, required this.stages, required this.heart});
  factory NightDetail.fromJson(Json json) => NightDetail(night: Night.fromJson(json['night'] as Json), stages: json['stages'] == null ? null : json['stages'] as String, heart: json['heart'] == null ? null : NightHeart.fromJson(json['heart'] as Json));
  final Night night;
  final String? stages;
  final NightHeart? heart;
  Json toJson() => {'night': night.toJson(), 'stages': stages, 'heart': heart == null ? null : heart!.toJson()};
  NightDetail copyWith({Night? night, Object? stages = _keep, Object? heart = _keep}) => NightDetail(night: night ?? this.night, stages: identical(stages, _keep) ? this.stages : stages as String?, heart: identical(heart, _keep) ? this.heart : heart as NightHeart?);
}

final class NightHeart {
  const NightHeart({required this.startedAt, required this.everyMin, required this.beats, required this.hrv});
  factory NightHeart.fromJson(Json json) => NightHeart(startedAt: json['startedAt'] as String, everyMin: (json['everyMin'] as num).toInt(), beats: [for (final item in json['beats'] as List) item == null ? null : (item as num).toInt()], hrv: [for (final item in json['hrv'] as List) item == null ? null : (item as num).toInt()]);
  final String startedAt;
  final int everyMin;
  final List<int?> beats;
  final List<int?> hrv;
  Json toJson() => {'startedAt': startedAt, 'everyMin': everyMin, 'beats': beats, 'hrv': hrv};
  NightHeart copyWith({String? startedAt, int? everyMin, List<int?>? beats, List<int?>? hrv}) => NightHeart(startedAt: startedAt ?? this.startedAt, everyMin: everyMin ?? this.everyMin, beats: beats ?? this.beats, hrv: hrv ?? this.hrv);
}

final class NightsSaved {
  const NightsSaved({required this.saved, required this.removed});
  factory NightsSaved.fromJson(Json json) => NightsSaved(saved: (json['saved'] as num).toInt(), removed: (json['removed'] as num).toInt());
  final int saved;
  final int removed;
  Json toJson() => {'saved': saved, 'removed': removed};
  NightsSaved copyWith({int? saved, int? removed}) => NightsSaved(saved: saved ?? this.saved, removed: removed ?? this.removed);
}

final class NightsInput {
  const NightsInput({this.tracker, this.complete, required this.nights});
  factory NightsInput.fromJson(Json json) => NightsInput(tracker: json['tracker'] == null ? null : TrackerInput.fromJson(json['tracker'] as Json), complete: json['complete'] == null ? null : DaySpan.fromJson(json['complete'] as Json), nights: [for (final item in json['nights'] as List) NightInput.fromJson(item as Json)]);
  final TrackerInput? tracker;
  final DaySpan? complete;
  final List<NightInput> nights;
  Json toJson() => {if (tracker != null) 'tracker': tracker == null ? null : tracker!.toJson(), if (complete != null) 'complete': complete == null ? null : complete!.toJson(), 'nights': [for (final item in nights) item.toJson()]};
  NightsInput copyWith({Object? tracker = _keep, Object? complete = _keep, List<NightInput>? nights}) => NightsInput(tracker: identical(tracker, _keep) ? this.tracker : tracker as TrackerInput?, complete: identical(complete, _keep) ? this.complete : complete as DaySpan?, nights: nights ?? this.nights);
}

final class DaySpan {
  const DaySpan({required this.from, required this.to});
  factory DaySpan.fromJson(Json json) => DaySpan(from: json['from'] as String, to: json['to'] as String);
  final String from;
  final String to;
  Json toJson() => {'from': from, 'to': to};
  DaySpan copyWith({String? from, String? to}) => DaySpan(from: from ?? this.from, to: to ?? this.to);
}

final class TrackerInput {
  const TrackerInput({required this.id, required this.name});
  factory TrackerInput.fromJson(Json json) => TrackerInput(id: json['id'] as String, name: json['name'] as String);
  final String id;
  final String name;
  Json toJson() => {'id': id, 'name': name};
  TrackerInput copyWith({String? id, String? name}) => TrackerInput(id: id ?? this.id, name: name ?? this.name);
}

final class NightInput {
  const NightInput({required this.date, required this.startedAt, required this.endedAt, required this.asleepMin, this.deepMin, this.remMin, this.lightMin, this.restingHr, this.hrvMs, this.breathsPerMin, this.stages});
  factory NightInput.fromJson(Json json) => NightInput(date: json['date'] as String, startedAt: json['startedAt'] as String, endedAt: json['endedAt'] as String, asleepMin: (json['asleepMin'] as num).toInt(), deepMin: json['deepMin'] == null ? null : (json['deepMin'] as num).toInt(), remMin: json['remMin'] == null ? null : (json['remMin'] as num).toInt(), lightMin: json['lightMin'] == null ? null : (json['lightMin'] as num).toInt(), restingHr: json['restingHr'] == null ? null : (json['restingHr'] as num).toDouble(), hrvMs: json['hrvMs'] == null ? null : (json['hrvMs'] as num).toDouble(), breathsPerMin: json['breathsPerMin'] == null ? null : (json['breathsPerMin'] as num).toDouble(), stages: json['stages'] == null ? null : json['stages'] as String);
  final String date;
  final String startedAt;
  final String endedAt;
  final int asleepMin;
  final int? deepMin;
  final int? remMin;
  final int? lightMin;
  final double? restingHr;
  final double? hrvMs;
  final double? breathsPerMin;
  final String? stages;
  Json toJson() => {'date': date, 'startedAt': startedAt, 'endedAt': endedAt, 'asleepMin': asleepMin, if (deepMin != null) 'deepMin': deepMin, if (remMin != null) 'remMin': remMin, if (lightMin != null) 'lightMin': lightMin, if (restingHr != null) 'restingHr': restingHr == null ? null : _number(restingHr!), if (hrvMs != null) 'hrvMs': hrvMs == null ? null : _number(hrvMs!), if (breathsPerMin != null) 'breathsPerMin': breathsPerMin == null ? null : _number(breathsPerMin!), if (stages != null) 'stages': stages};
  NightInput copyWith({String? date, String? startedAt, String? endedAt, int? asleepMin, Object? deepMin = _keep, Object? remMin = _keep, Object? lightMin = _keep, Object? restingHr = _keep, Object? hrvMs = _keep, Object? breathsPerMin = _keep, Object? stages = _keep}) => NightInput(date: date ?? this.date, startedAt: startedAt ?? this.startedAt, endedAt: endedAt ?? this.endedAt, asleepMin: asleepMin ?? this.asleepMin, deepMin: identical(deepMin, _keep) ? this.deepMin : deepMin as int?, remMin: identical(remMin, _keep) ? this.remMin : remMin as int?, lightMin: identical(lightMin, _keep) ? this.lightMin : lightMin as int?, restingHr: identical(restingHr, _keep) ? this.restingHr : (restingHr as num?)?.toDouble(), hrvMs: identical(hrvMs, _keep) ? this.hrvMs : (hrvMs as num?)?.toDouble(), breathsPerMin: identical(breathsPerMin, _keep) ? this.breathsPerMin : (breathsPerMin as num?)?.toDouble(), stages: identical(stages, _keep) ? this.stages : stages as String?);
}

final class TrackerList {
  const TrackerList({required this.items});
  factory TrackerList.fromJson(Json json) => TrackerList(items: [for (final item in json['items'] as List) Tracker.fromJson(item as Json)]);
  final List<Tracker> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  TrackerList copyWith({List<Tracker>? items}) => TrackerList(items: items ?? this.items);
}

final class Tracker {
  const Tracker({required this.id, required this.name, required this.hasKey, required this.nights, required this.lastNight, required this.syncedAt, required this.main, required this.measures, required this.mainFor, required this.joinedTo});
  factory Tracker.fromJson(Json json) => Tracker(id: json['id'] as String, name: json['name'] as String, hasKey: json['hasKey'] as bool, nights: (json['nights'] as num).toInt(), lastNight: json['lastNight'] == null ? null : json['lastNight'] as String, syncedAt: json['syncedAt'] == null ? null : json['syncedAt'] as String, main: json['main'] as bool, measures: [for (final item in json['measures'] as List) Signal.of(item)], mainFor: [for (final item in json['mainFor'] as List) Signal.of(item)], joinedTo: json['joinedTo'] == null ? null : json['joinedTo'] as String);
  final String id;
  final String name;
  final bool hasKey;
  final int nights;
  final String? lastNight;
  final String? syncedAt;
  final bool main;
  final List<Signal> measures;
  final List<Signal> mainFor;
  final String? joinedTo;
  Json toJson() => {'id': id, 'name': name, 'hasKey': hasKey, 'nights': nights, 'lastNight': lastNight, 'syncedAt': syncedAt, 'main': main, 'measures': [for (final item in measures) item.wire], 'mainFor': [for (final item in mainFor) item.wire], 'joinedTo': joinedTo};
  Tracker copyWith({String? id, String? name, bool? hasKey, int? nights, Object? lastNight = _keep, Object? syncedAt = _keep, bool? main, List<Signal>? measures, List<Signal>? mainFor, Object? joinedTo = _keep}) => Tracker(id: id ?? this.id, name: name ?? this.name, hasKey: hasKey ?? this.hasKey, nights: nights ?? this.nights, lastNight: identical(lastNight, _keep) ? this.lastNight : lastNight as String?, syncedAt: identical(syncedAt, _keep) ? this.syncedAt : syncedAt as String?, main: main ?? this.main, measures: measures ?? this.measures, mainFor: mainFor ?? this.mainFor, joinedTo: identical(joinedTo, _keep) ? this.joinedTo : joinedTo as String?);
}

final class TrackerKey {
  const TrackerKey({required this.tracker, required this.key});
  factory TrackerKey.fromJson(Json json) => TrackerKey(tracker: Tracker.fromJson(json['tracker'] as Json), key: json['key'] as String);
  final Tracker tracker;
  final String key;
  Json toJson() => {'tracker': tracker.toJson(), 'key': key};
  TrackerKey copyWith({Tracker? tracker, String? key}) => TrackerKey(tracker: tracker ?? this.tracker, key: key ?? this.key);
}

final class TrackerChoice {
  const TrackerChoice({required this.id, this.signal});
  factory TrackerChoice.fromJson(Json json) => TrackerChoice(id: json['id'] as String, signal: json['signal'] == null ? null : Signal.of(json['signal']));
  final String id;
  final Signal? signal;
  Json toJson() => {'id': id, if (signal != null) 'signal': signal == null ? null : signal!.wire};
  TrackerChoice copyWith({String? id, Object? signal = _keep}) => TrackerChoice(id: id ?? this.id, signal: identical(signal, _keep) ? this.signal : signal as Signal?);
}

final class TrackerJoin {
  const TrackerJoin({required this.to});
  factory TrackerJoin.fromJson(Json json) => TrackerJoin(to: json['to'] == null ? null : json['to'] as String);
  final String? to;
  Json toJson() => {'to': to};
  TrackerJoin copyWith({Object? to = _keep}) => TrackerJoin(to: identical(to, _keep) ? this.to : to as String?);
}

final class TrackerRemoved {
  const TrackerRemoved({required this.id});
  factory TrackerRemoved.fromJson(Json json) => TrackerRemoved(id: json['id'] as String);
  final String id;
  Json toJson() => {'id': id};
  TrackerRemoved copyWith({String? id}) => TrackerRemoved(id: id ?? this.id);
}

final class StepList {
  const StepList({required this.items});
  factory StepList.fromJson(Json json) => StepList(items: [for (final item in json['items'] as List) StepDay.fromJson(item as Json)]);
  final List<StepDay> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  StepList copyWith({List<StepDay>? items}) => StepList(items: items ?? this.items);
}

final class StepDay {
  const StepDay({required this.date, required this.total, required this.steps, required this.trackers, required this.sources});
  factory StepDay.fromJson(Json json) => StepDay(date: json['date'] as String, total: (json['total'] as num).toInt(), steps: [for (final item in json['steps'] as List) item == null ? null : (item as num).toInt()], trackers: [for (final item in json['trackers'] as List) item == null ? null : item as String], sources: [for (final item in json['sources'] as List) StepSource.fromJson(item as Json)]);
  final String date;
  final int total;
  final List<int?> steps;
  final List<String?> trackers;
  final List<StepSource> sources;
  Json toJson() => {'date': date, 'total': total, 'steps': steps, 'trackers': trackers, 'sources': [for (final item in sources) item.toJson()]};
  StepDay copyWith({String? date, int? total, List<int?>? steps, List<String?>? trackers, List<StepSource>? sources}) => StepDay(date: date ?? this.date, total: total ?? this.total, steps: steps ?? this.steps, trackers: trackers ?? this.trackers, sources: sources ?? this.sources);
}

final class StepSource {
  const StepSource({required this.tracker, required this.total});
  factory StepSource.fromJson(Json json) => StepSource(tracker: json['tracker'] as String, total: (json['total'] as num).toInt());
  final String tracker;
  final int total;
  Json toJson() => {'tracker': tracker, 'total': total};
  StepSource copyWith({String? tracker, int? total}) => StepSource(tracker: tracker ?? this.tracker, total: total ?? this.total);
}

final class SignalsSaved {
  const SignalsSaved({required this.saved});
  factory SignalsSaved.fromJson(Json json) => SignalsSaved(saved: (json['saved'] as num).toInt());
  final int saved;
  Json toJson() => {'saved': saved};
  SignalsSaved copyWith({int? saved}) => SignalsSaved(saved: saved ?? this.saved);
}

final class StepsInput {
  const StepsInput({required this.tracker, required this.days});
  factory StepsInput.fromJson(Json json) => StepsInput(tracker: TrackerInput.fromJson(json['tracker'] as Json), days: [for (final item in json['days'] as List) StepDayInput.fromJson(item as Json)]);
  final TrackerInput tracker;
  final List<StepDayInput> days;
  Json toJson() => {'tracker': tracker.toJson(), 'days': [for (final item in days) item.toJson()]};
  StepsInput copyWith({TrackerInput? tracker, List<StepDayInput>? days}) => StepsInput(tracker: tracker ?? this.tracker, days: days ?? this.days);
}

final class StepDayInput {
  const StepDayInput({required this.date, required this.steps, required this.wornMin});
  factory StepDayInput.fromJson(Json json) => StepDayInput(date: json['date'] as String, steps: [for (final item in json['steps'] as List) item == null ? null : (item as num).toInt()], wornMin: [for (final item in json['wornMin'] as List) item == null ? null : (item as num).toInt()]);
  final String date;
  final List<int?> steps;
  final List<int?> wornMin;
  Json toJson() => {'date': date, 'steps': steps, 'wornMin': wornMin};
  StepDayInput copyWith({String? date, List<int?>? steps, List<int?>? wornMin}) => StepDayInput(date: date ?? this.date, steps: steps ?? this.steps, wornMin: wornMin ?? this.wornMin);
}

final class HeartInput {
  const HeartInput({required this.tracker, required this.days});
  factory HeartInput.fromJson(Json json) => HeartInput(tracker: TrackerInput.fromJson(json['tracker'] as Json), days: [for (final item in json['days'] as List) HeartDayInput.fromJson(item as Json)]);
  final TrackerInput tracker;
  final List<HeartDayInput> days;
  Json toJson() => {'tracker': tracker.toJson(), 'days': [for (final item in days) item.toJson()]};
  HeartInput copyWith({TrackerInput? tracker, List<HeartDayInput>? days}) => HeartInput(tracker: tracker ?? this.tracker, days: days ?? this.days);
}

final class HeartDayInput {
  const HeartDayInput({required this.date, required this.beats, required this.stillBeats, required this.hrv});
  factory HeartDayInput.fromJson(Json json) => HeartDayInput(date: json['date'] as String, beats: [for (final item in json['beats'] as List) item == null ? null : (item as num).toInt()], stillBeats: [for (final item in json['stillBeats'] as List) item == null ? null : (item as num).toInt()], hrv: [for (final item in json['hrv'] as List) item == null ? null : (item as num).toInt()]);
  final String date;
  final List<int?> beats;
  final List<int?> stillBeats;
  final List<int?> hrv;
  Json toJson() => {'date': date, 'beats': beats, 'stillBeats': stillBeats, 'hrv': hrv};
  HeartDayInput copyWith({String? date, List<int?>? beats, List<int?>? stillBeats, List<int?>? hrv}) => HeartDayInput(date: date ?? this.date, beats: beats ?? this.beats, stillBeats: stillBeats ?? this.stillBeats, hrv: hrv ?? this.hrv);
}

final class HeartDay {
  const HeartDay({required this.date, required this.beats, required this.trackers, required this.average, required this.highest, required this.usual, required this.usualDays, required this.aroused, required this.levels, required this.stress});
  factory HeartDay.fromJson(Json json) => HeartDay(date: json['date'] as String, beats: [for (final item in json['beats'] as List) item == null ? null : (item as num).toInt()], trackers: [for (final item in json['trackers'] as List) item == null ? null : item as String], average: json['average'] == null ? null : (json['average'] as num).toInt(), highest: json['highest'] == null ? null : (json['highest'] as num).toInt(), usual: json['usual'] == null ? null : PulseRange.fromJson(json['usual'] as Json), usualDays: (json['usualDays'] as num).toInt(), aroused: [for (final item in json['aroused'] as List) ArousedStretch.fromJson(item as Json)], levels: [for (final item in json['levels'] as List) item == null ? null : (item as num).toDouble()], stress: json['stress'] == null ? null : StressDay.fromJson(json['stress'] as Json));
  final String date;
  final List<int?> beats;
  final List<String?> trackers;
  final int? average;
  final int? highest;
  final PulseRange? usual;
  final int usualDays;
  final List<ArousedStretch> aroused;
  final List<double?> levels;
  final StressDay? stress;
  Json toJson() => {'date': date, 'beats': beats, 'trackers': trackers, 'average': average, 'highest': highest, 'usual': usual == null ? null : usual!.toJson(), 'usualDays': usualDays, 'aroused': [for (final item in aroused) item.toJson()], 'levels': [for (final item in levels) item == null ? null : _number(item)], 'stress': stress == null ? null : stress!.toJson()};
  HeartDay copyWith({String? date, List<int?>? beats, List<String?>? trackers, Object? average = _keep, Object? highest = _keep, Object? usual = _keep, int? usualDays, List<ArousedStretch>? aroused, List<double?>? levels, Object? stress = _keep}) => HeartDay(date: date ?? this.date, beats: beats ?? this.beats, trackers: trackers ?? this.trackers, average: identical(average, _keep) ? this.average : average as int?, highest: identical(highest, _keep) ? this.highest : highest as int?, usual: identical(usual, _keep) ? this.usual : usual as PulseRange?, usualDays: usualDays ?? this.usualDays, aroused: aroused ?? this.aroused, levels: levels ?? this.levels, stress: identical(stress, _keep) ? this.stress : stress as StressDay?);
}

final class PulseRange {
  const PulseRange({required this.low, required this.high});
  factory PulseRange.fromJson(Json json) => PulseRange(low: (json['low'] as num).toDouble(), high: (json['high'] as num).toDouble());
  final double low;
  final double high;
  Json toJson() => {'low': _number(low), 'high': _number(high)};
  PulseRange copyWith({double? low, double? high}) => PulseRange(low: low ?? this.low, high: high ?? this.high);
}

final class ArousedStretch {
  const ArousedStretch({required this.fromMin, required this.toMin});
  factory ArousedStretch.fromJson(Json json) => ArousedStretch(fromMin: (json['fromMin'] as num).toInt(), toMin: (json['toMin'] as num).toInt());
  final int fromMin;
  final int toMin;
  Json toJson() => {'fromMin': fromMin, 'toMin': toMin};
  ArousedStretch copyWith({int? fromMin, int? toMin}) => ArousedStretch(fromMin: fromMin ?? this.fromMin, toMin: toMin ?? this.toMin);
}

final class StressDay {
  const StressDay({required this.average, required this.band, required this.lowMin, required this.midMin, required this.highMin, required this.measuredMin});
  factory StressDay.fromJson(Json json) => StressDay(average: (json['average'] as num).toDouble(), band: LevelBand.of(json['band']), lowMin: (json['lowMin'] as num).toInt(), midMin: (json['midMin'] as num).toInt(), highMin: (json['highMin'] as num).toInt(), measuredMin: (json['measuredMin'] as num).toInt());
  final double average;
  final LevelBand band;
  final int lowMin;
  final int midMin;
  final int highMin;
  final int measuredMin;
  Json toJson() => {'average': _number(average), 'band': band.wire, 'lowMin': lowMin, 'midMin': midMin, 'highMin': highMin, 'measuredMin': measuredMin};
  StressDay copyWith({double? average, LevelBand? band, int? lowMin, int? midMin, int? highMin, int? measuredMin}) => StressDay(average: average ?? this.average, band: band ?? this.band, lowMin: lowMin ?? this.lowMin, midMin: midMin ?? this.midMin, highMin: highMin ?? this.highMin, measuredMin: measuredMin ?? this.measuredMin);
}

final class LoadReport {
  const LoadReport({required this.items, required this.basis, required this.missing, required this.usual, required this.usualStrain, required this.usualDays, required this.recent, required this.before});
  factory LoadReport.fromJson(Json json) => LoadReport(items: [for (final item in json['items'] as List) LoadDay.fromJson(item as Json)], basis: json['basis'] == null ? null : LoadBasis.fromJson(json['basis'] as Json), missing: [for (final item in json['missing'] as List) LoadMissing.of(item)], usual: json['usual'] == null ? null : LoadRange.fromJson(json['usual'] as Json), usualStrain: json['usualStrain'] == null ? null : LoadRange.fromJson(json['usualStrain'] as Json), usualDays: (json['usualDays'] as num).toInt(), recent: json['recent'] == null ? null : LoadMean.fromJson(json['recent'] as Json), before: json['before'] == null ? null : LoadMean.fromJson(json['before'] as Json));
  final List<LoadDay> items;
  final LoadBasis? basis;
  final List<LoadMissing> missing;
  final LoadRange? usual;
  final LoadRange? usualStrain;
  final int usualDays;
  final LoadMean? recent;
  final LoadMean? before;
  Json toJson() => {'items': [for (final item in items) item.toJson()], 'basis': basis == null ? null : basis!.toJson(), 'missing': [for (final item in missing) item.wire], 'usual': usual == null ? null : usual!.toJson(), 'usualStrain': usualStrain == null ? null : usualStrain!.toJson(), 'usualDays': usualDays, 'recent': recent == null ? null : recent!.toJson(), 'before': before == null ? null : before!.toJson()};
  LoadReport copyWith({List<LoadDay>? items, Object? basis = _keep, List<LoadMissing>? missing, Object? usual = _keep, Object? usualStrain = _keep, int? usualDays, Object? recent = _keep, Object? before = _keep}) => LoadReport(items: items ?? this.items, basis: identical(basis, _keep) ? this.basis : basis as LoadBasis?, missing: missing ?? this.missing, usual: identical(usual, _keep) ? this.usual : usual as LoadRange?, usualStrain: identical(usualStrain, _keep) ? this.usualStrain : usualStrain as LoadRange?, usualDays: usualDays ?? this.usualDays, recent: identical(recent, _keep) ? this.recent : recent as LoadMean?, before: identical(before, _keep) ? this.before : before as LoadMean?);
}

final class LoadDay {
  const LoadDay({required this.date, required this.load, required this.strain, required this.strainBand, required this.zoneMin, required this.measuredMin, required this.whole});
  factory LoadDay.fromJson(Json json) => LoadDay(date: json['date'] as String, load: json['load'] == null ? null : (json['load'] as num).toDouble(), strain: json['strain'] == null ? null : (json['strain'] as num).toDouble(), strainBand: json['strainBand'] == null ? null : StrainBand.of(json['strainBand']), zoneMin: json['zoneMin'] == null ? null : ZoneMinutes.fromJson(json['zoneMin'] as Json), measuredMin: (json['measuredMin'] as num).toDouble(), whole: json['whole'] as bool);
  final String date;
  final double? load;
  final double? strain;
  final StrainBand? strainBand;
  final ZoneMinutes? zoneMin;
  final double measuredMin;
  final bool whole;
  Json toJson() => {'date': date, 'load': load == null ? null : _number(load!), 'strain': strain == null ? null : _number(strain!), 'strainBand': strainBand == null ? null : strainBand!.wire, 'zoneMin': zoneMin == null ? null : zoneMin!.toJson(), 'measuredMin': _number(measuredMin), 'whole': whole};
  LoadDay copyWith({String? date, Object? load = _keep, Object? strain = _keep, Object? strainBand = _keep, Object? zoneMin = _keep, double? measuredMin, bool? whole}) => LoadDay(date: date ?? this.date, load: identical(load, _keep) ? this.load : (load as num?)?.toDouble(), strain: identical(strain, _keep) ? this.strain : (strain as num?)?.toDouble(), strainBand: identical(strainBand, _keep) ? this.strainBand : strainBand as StrainBand?, zoneMin: identical(zoneMin, _keep) ? this.zoneMin : zoneMin as ZoneMinutes?, measuredMin: measuredMin ?? this.measuredMin, whole: whole ?? this.whole);
}

final class ZoneMinutes {
  const ZoneMinutes({required this.light, required this.moderate, required this.vigorous, required this.nearMax});
  factory ZoneMinutes.fromJson(Json json) => ZoneMinutes(light: (json['light'] as num).toDouble(), moderate: (json['moderate'] as num).toDouble(), vigorous: (json['vigorous'] as num).toDouble(), nearMax: (json['nearMax'] as num).toDouble());
  final double light;
  final double moderate;
  final double vigorous;
  final double nearMax;
  Json toJson() => {'light': _number(light), 'moderate': _number(moderate), 'vigorous': _number(vigorous), 'nearMax': _number(nearMax)};
  ZoneMinutes copyWith({double? light, double? moderate, double? vigorous, double? nearMax}) => ZoneMinutes(light: light ?? this.light, moderate: moderate ?? this.moderate, vigorous: vigorous ?? this.vigorous, nearMax: nearMax ?? this.nearMax);
}

final class LoadBasis {
  const LoadBasis({required this.resting, required this.highest, required this.highestFrom, required this.sex});
  factory LoadBasis.fromJson(Json json) => LoadBasis(resting: (json['resting'] as num).toDouble(), highest: (json['highest'] as num).toInt(), highestFrom: HighestPulseFrom.of(json['highestFrom']), sex: json['sex'] == null ? null : Sex.of(json['sex']));
  final double resting;
  final int highest;
  final HighestPulseFrom highestFrom;
  final Sex? sex;
  Json toJson() => {'resting': _number(resting), 'highest': highest, 'highestFrom': highestFrom.wire, 'sex': sex == null ? null : sex!.wire};
  LoadBasis copyWith({double? resting, int? highest, HighestPulseFrom? highestFrom, Object? sex = _keep}) => LoadBasis(resting: resting ?? this.resting, highest: highest ?? this.highest, highestFrom: highestFrom ?? this.highestFrom, sex: identical(sex, _keep) ? this.sex : sex as Sex?);
}

final class LoadRange {
  const LoadRange({required this.low, required this.high});
  factory LoadRange.fromJson(Json json) => LoadRange(low: (json['low'] as num).toDouble(), high: (json['high'] as num).toDouble());
  final double low;
  final double high;
  Json toJson() => {'low': _number(low), 'high': _number(high)};
  LoadRange copyWith({double? low, double? high}) => LoadRange(low: low ?? this.low, high: high ?? this.high);
}

final class LoadMean {
  const LoadMean({required this.load, required this.strain, required this.days});
  factory LoadMean.fromJson(Json json) => LoadMean(load: (json['load'] as num).toDouble(), strain: (json['strain'] as num).toDouble(), days: (json['days'] as num).toInt());
  final double load;
  final double strain;
  final int days;
  Json toJson() => {'load': _number(load), 'strain': _number(strain), 'days': days};
  LoadMean copyWith({double? load, double? strain, int? days}) => LoadMean(load: load ?? this.load, strain: strain ?? this.strain, days: days ?? this.days);
}

final class ScoreReport {
  const ScoreReport({required this.items});
  factory ScoreReport.fromJson(Json json) => ScoreReport(items: [for (final item in json['items'] as List) ScoreDay.fromJson(item as Json)]);
  final List<ScoreDay> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ScoreReport copyWith({List<ScoreDay>? items}) => ScoreReport(items: items ?? this.items);
}

final class ScoreDay {
  const ScoreDay({required this.date, required this.sleep, required this.recovery, required this.recoveryMissing, required this.recoveryNights, required this.strain, required this.stress});
  factory ScoreDay.fromJson(Json json) => ScoreDay(date: json['date'] as String, sleep: json['sleep'] == null ? null : SleepScore.fromJson(json['sleep'] as Json), recovery: json['recovery'] == null ? null : Recovery.fromJson(json['recovery'] as Json), recoveryMissing: [for (final item in json['recoveryMissing'] as List) RecoveryMissing.of(item)], recoveryNights: (json['recoveryNights'] as num).toInt(), strain: json['strain'] == null ? null : Strain.fromJson(json['strain'] as Json), stress: json['stress'] == null ? null : StressDay.fromJson(json['stress'] as Json));
  final String date;
  final SleepScore? sleep;
  final Recovery? recovery;
  final List<RecoveryMissing> recoveryMissing;
  final int recoveryNights;
  final Strain? strain;
  final StressDay? stress;
  Json toJson() => {'date': date, 'sleep': sleep == null ? null : sleep!.toJson(), 'recovery': recovery == null ? null : recovery!.toJson(), 'recoveryMissing': [for (final item in recoveryMissing) item.wire], 'recoveryNights': recoveryNights, 'strain': strain == null ? null : strain!.toJson(), 'stress': stress == null ? null : stress!.toJson()};
  ScoreDay copyWith({String? date, Object? sleep = _keep, Object? recovery = _keep, List<RecoveryMissing>? recoveryMissing, int? recoveryNights, Object? strain = _keep, Object? stress = _keep}) => ScoreDay(date: date ?? this.date, sleep: identical(sleep, _keep) ? this.sleep : sleep as SleepScore?, recovery: identical(recovery, _keep) ? this.recovery : recovery as Recovery?, recoveryMissing: recoveryMissing ?? this.recoveryMissing, recoveryNights: recoveryNights ?? this.recoveryNights, strain: identical(strain, _keep) ? this.strain : strain as Strain?, stress: identical(stress, _keep) ? this.stress : stress as StressDay?);
}

final class SleepScore {
  const SleepScore({required this.score, required this.band, required this.hours, required this.regular, required this.steady, required this.asleepMin, required this.needMin, required this.needFrom, required this.tracker});
  factory SleepScore.fromJson(Json json) => SleepScore(score: (json['score'] as num).toInt(), band: LevelBand.of(json['band']), hours: (json['hours'] as num).toInt(), regular: json['regular'] == null ? null : (json['regular'] as num).toInt(), steady: (json['steady'] as num).toInt(), asleepMin: (json['asleepMin'] as num).toInt(), needMin: (json['needMin'] as num).toInt(), needFrom: SleepNeedFrom.of(json['needFrom']), tracker: json['tracker'] as String);
  final int score;
  final LevelBand band;
  final int hours;
  final int? regular;
  final int steady;
  final int asleepMin;
  final int needMin;
  final SleepNeedFrom needFrom;
  final String tracker;
  Json toJson() => {'score': score, 'band': band.wire, 'hours': hours, 'regular': regular, 'steady': steady, 'asleepMin': asleepMin, 'needMin': needMin, 'needFrom': needFrom.wire, 'tracker': tracker};
  SleepScore copyWith({int? score, LevelBand? band, int? hours, Object? regular = _keep, int? steady, int? asleepMin, int? needMin, SleepNeedFrom? needFrom, String? tracker}) => SleepScore(score: score ?? this.score, band: band ?? this.band, hours: hours ?? this.hours, regular: identical(regular, _keep) ? this.regular : regular as int?, steady: steady ?? this.steady, asleepMin: asleepMin ?? this.asleepMin, needMin: needMin ?? this.needMin, needFrom: needFrom ?? this.needFrom, tracker: tracker ?? this.tracker);
}

final class Recovery {
  const Recovery({required this.score, required this.band, required this.hrv, required this.resting, required this.sleep, required this.hrvMs, required this.restingHr, required this.usualHrv, required this.usualResting, required this.nights});
  factory Recovery.fromJson(Json json) => Recovery(score: (json['score'] as num).toInt(), band: LevelBand.of(json['band']), hrv: (json['hrv'] as num).toInt(), resting: (json['resting'] as num).toInt(), sleep: (json['sleep'] as num).toInt(), hrvMs: (json['hrvMs'] as num).toDouble(), restingHr: (json['restingHr'] as num).toDouble(), usualHrv: ScoreRange.fromJson(json['usualHrv'] as Json), usualResting: ScoreRange.fromJson(json['usualResting'] as Json), nights: (json['nights'] as num).toInt());
  final int score;
  final LevelBand band;
  final int hrv;
  final int resting;
  final int sleep;
  final double hrvMs;
  final double restingHr;
  final ScoreRange usualHrv;
  final ScoreRange usualResting;
  final int nights;
  Json toJson() => {'score': score, 'band': band.wire, 'hrv': hrv, 'resting': resting, 'sleep': sleep, 'hrvMs': _number(hrvMs), 'restingHr': _number(restingHr), 'usualHrv': usualHrv.toJson(), 'usualResting': usualResting.toJson(), 'nights': nights};
  Recovery copyWith({int? score, LevelBand? band, int? hrv, int? resting, int? sleep, double? hrvMs, double? restingHr, ScoreRange? usualHrv, ScoreRange? usualResting, int? nights}) => Recovery(score: score ?? this.score, band: band ?? this.band, hrv: hrv ?? this.hrv, resting: resting ?? this.resting, sleep: sleep ?? this.sleep, hrvMs: hrvMs ?? this.hrvMs, restingHr: restingHr ?? this.restingHr, usualHrv: usualHrv ?? this.usualHrv, usualResting: usualResting ?? this.usualResting, nights: nights ?? this.nights);
}

final class ScoreRange {
  const ScoreRange({required this.low, required this.high});
  factory ScoreRange.fromJson(Json json) => ScoreRange(low: (json['low'] as num).toDouble(), high: (json['high'] as num).toDouble());
  final double low;
  final double high;
  Json toJson() => {'low': _number(low), 'high': _number(high)};
  ScoreRange copyWith({double? low, double? high}) => ScoreRange(low: low ?? this.low, high: high ?? this.high);
}

final class Strain {
  const Strain({required this.value, required this.band, required this.whole});
  factory Strain.fromJson(Json json) => Strain(value: (json['value'] as num).toDouble(), band: StrainBand.of(json['band']), whole: json['whole'] as bool);
  final double value;
  final StrainBand band;
  final bool whole;
  Json toJson() => {'value': _number(value), 'band': band.wire, 'whole': whole};
  Strain copyWith({double? value, StrainBand? band, bool? whole}) => Strain(value: value ?? this.value, band: band ?? this.band, whole: whole ?? this.whole);
}

final class Aims {
  const Aims({required this.date, required this.items});
  factory Aims.fromJson(Json json) => Aims(date: json['date'] as String, items: [for (final item in json['items'] as List) Aim.fromJson(item as Json)]);
  final String date;
  final List<Aim> items;
  Json toJson() => {'date': date, 'items': [for (final item in items) item.toJson()]};
  Aims copyWith({String? date, List<Aim>? items}) => Aims(date: date ?? this.date, items: items ?? this.items);
}

final class Aim {
  const Aim({required this.kind, required this.period, required this.area, required this.active, required this.amount, required this.value, required this.target, required this.met, required this.xp});
  factory Aim.fromJson(Json json) => Aim(kind: AimKind.of(json['kind']), period: SummaryKind.of(json['period']), area: Area.of(json['area']), active: json['active'] as bool, amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), value: json['value'] == null ? null : (json['value'] as num).toDouble(), target: json['target'] == null ? null : (json['target'] as num).toDouble(), met: json['met'] as bool, xp: (json['xp'] as num).toInt());
  final AimKind kind;
  final SummaryKind period;
  final Area area;
  final bool active;
  final double? amount;
  final double? value;
  final double? target;
  final bool met;
  final int xp;
  Json toJson() => {'kind': kind.wire, 'period': period.wire, 'area': area.wire, 'active': active, 'amount': amount == null ? null : _number(amount!), 'value': value == null ? null : _number(value!), 'target': target == null ? null : _number(target!), 'met': met, 'xp': xp};
  Aim copyWith({AimKind? kind, SummaryKind? period, Area? area, bool? active, Object? amount = _keep, Object? value = _keep, Object? target = _keep, bool? met, int? xp}) => Aim(kind: kind ?? this.kind, period: period ?? this.period, area: area ?? this.area, active: active ?? this.active, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), value: identical(value, _keep) ? this.value : (value as num?)?.toDouble(), target: identical(target, _keep) ? this.target : (target as num?)?.toDouble(), met: met ?? this.met, xp: xp ?? this.xp);
}

final class AimInput {
  const AimInput({required this.date, required this.active, required this.amount});
  factory AimInput.fromJson(Json json) => AimInput(date: json['date'] as String, active: json['active'] as bool, amount: json['amount'] == null ? null : (json['amount'] as num).toDouble());
  final String date;
  final bool active;
  final double? amount;
  Json toJson() => {'date': date, 'active': active, 'amount': amount == null ? null : _number(amount!)};
  AimInput copyWith({String? date, bool? active, Object? amount = _keep}) => AimInput(date: date ?? this.date, active: active ?? this.active, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble());
}

final class WorkoutHeart {
  const WorkoutHeart({required this.beats, required this.everySec, required this.average, required this.highest, required this.trackers, required this.load, required this.strain, required this.strainBand, required this.zoneMin});
  factory WorkoutHeart.fromJson(Json json) => WorkoutHeart(beats: [for (final item in json['beats'] as List) item == null ? null : (item as num).toInt()], everySec: (json['everySec'] as num).toInt(), average: json['average'] == null ? null : (json['average'] as num).toInt(), highest: json['highest'] == null ? null : (json['highest'] as num).toInt(), trackers: [for (final item in json['trackers'] as List) item as String], load: json['load'] == null ? null : (json['load'] as num).toDouble(), strain: json['strain'] == null ? null : (json['strain'] as num).toDouble(), strainBand: json['strainBand'] == null ? null : StrainBand.of(json['strainBand']), zoneMin: json['zoneMin'] == null ? null : ZoneMinutes.fromJson(json['zoneMin'] as Json));
  final List<int?> beats;
  final int everySec;
  final int? average;
  final int? highest;
  final List<String> trackers;
  final double? load;
  final double? strain;
  final StrainBand? strainBand;
  final ZoneMinutes? zoneMin;
  Json toJson() => {'beats': beats, 'everySec': everySec, 'average': average, 'highest': highest, 'trackers': trackers, 'load': load == null ? null : _number(load!), 'strain': strain == null ? null : _number(strain!), 'strainBand': strainBand == null ? null : strainBand!.wire, 'zoneMin': zoneMin == null ? null : zoneMin!.toJson()};
  WorkoutHeart copyWith({List<int?>? beats, int? everySec, Object? average = _keep, Object? highest = _keep, List<String>? trackers, Object? load = _keep, Object? strain = _keep, Object? strainBand = _keep, Object? zoneMin = _keep}) => WorkoutHeart(beats: beats ?? this.beats, everySec: everySec ?? this.everySec, average: identical(average, _keep) ? this.average : average as int?, highest: identical(highest, _keep) ? this.highest : highest as int?, trackers: trackers ?? this.trackers, load: identical(load, _keep) ? this.load : (load as num?)?.toDouble(), strain: identical(strain, _keep) ? this.strain : (strain as num?)?.toDouble(), strainBand: identical(strainBand, _keep) ? this.strainBand : strainBand as StrainBand?, zoneMin: identical(zoneMin, _keep) ? this.zoneMin : zoneMin as ZoneMinutes?);
}

final class WorkoutHeartInput {
  const WorkoutHeartInput({required this.tracker, required this.startedAt, required this.beats});
  factory WorkoutHeartInput.fromJson(Json json) => WorkoutHeartInput(tracker: TrackerInput.fromJson(json['tracker'] as Json), startedAt: json['startedAt'] as String, beats: [for (final item in json['beats'] as List) item == null ? null : (item as num).toInt()]);
  final TrackerInput tracker;
  final String startedAt;
  final List<int?> beats;
  Json toJson() => {'tracker': tracker.toJson(), 'startedAt': startedAt, 'beats': beats};
  WorkoutHeartInput copyWith({TrackerInput? tracker, String? startedAt, List<int?>? beats}) => WorkoutHeartInput(tracker: tracker ?? this.tracker, startedAt: startedAt ?? this.startedAt, beats: beats ?? this.beats);
}

final class ScreenInput {
  const ScreenInput({required this.tracker, required this.days});
  factory ScreenInput.fromJson(Json json) => ScreenInput(tracker: TrackerInput.fromJson(json['tracker'] as Json), days: [for (final item in json['days'] as List) ScreenDayInput.fromJson(item as Json)]);
  final TrackerInput tracker;
  final List<ScreenDayInput> days;
  Json toJson() => {'tracker': tracker.toJson(), 'days': [for (final item in days) item.toJson()]};
  ScreenInput copyWith({TrackerInput? tracker, List<ScreenDayInput>? days}) => ScreenInput(tracker: tracker ?? this.tracker, days: days ?? this.days);
}

final class ScreenDayInput {
  const ScreenDayInput({required this.date, required this.until, required this.unlocks, required this.sessions, required this.apps});
  factory ScreenDayInput.fromJson(Json json) => ScreenDayInput(date: json['date'] as String, until: (json['until'] as num).toInt(), unlocks: [for (final item in json['unlocks'] as List) (item as num).toInt()], sessions: [for (final item in json['sessions'] as List) Stretch.fromJson(item as Json)], apps: [for (final item in json['apps'] as List) ScreenAppInput.fromJson(item as Json)]);
  final String date;
  final int until;
  final List<int> unlocks;
  final List<Stretch> sessions;
  final List<ScreenAppInput> apps;
  Json toJson() => {'date': date, 'until': until, 'unlocks': unlocks, 'sessions': [for (final item in sessions) item.toJson()], 'apps': [for (final item in apps) item.toJson()]};
  ScreenDayInput copyWith({String? date, int? until, List<int>? unlocks, List<Stretch>? sessions, List<ScreenAppInput>? apps}) => ScreenDayInput(date: date ?? this.date, until: until ?? this.until, unlocks: unlocks ?? this.unlocks, sessions: sessions ?? this.sessions, apps: apps ?? this.apps);
}

final class Stretch {
  const Stretch({required this.at, required this.seconds});
  factory Stretch.fromJson(Json json) => Stretch(at: (json['at'] as num).toInt(), seconds: (json['seconds'] as num).toInt());
  final int at;
  final int seconds;
  Json toJson() => {'at': at, 'seconds': seconds};
  Stretch copyWith({int? at, int? seconds}) => Stretch(at: at ?? this.at, seconds: seconds ?? this.seconds);
}

final class ScreenAppInput {
  const ScreenAppInput({required this.id, required this.name, required this.seconds});
  factory ScreenAppInput.fromJson(Json json) => ScreenAppInput(id: json['id'] as String, name: json['name'] as String, seconds: [for (final item in json['seconds'] as List) (item as num).toInt()]);
  final String id;
  final String name;
  final List<int> seconds;
  Json toJson() => {'id': id, 'name': name, 'seconds': seconds};
  ScreenAppInput copyWith({String? id, String? name, List<int>? seconds}) => ScreenAppInput(id: id ?? this.id, name: name ?? this.name, seconds: seconds ?? this.seconds);
}

final class ScreenForgotten {
  const ScreenForgotten({required this.days});
  factory ScreenForgotten.fromJson(Json json) => ScreenForgotten(days: (json['days'] as num).toInt());
  final int days;
  Json toJson() => {'days': days};
  ScreenForgotten copyWith({int? days}) => ScreenForgotten(days: days ?? this.days);
}

final class CodingLink {
  const CodingLink({required this.linked, required this.hours, required this.problem, required this.lastAt, required this.days, required this.firstDay, required this.lastDay});
  factory CodingLink.fromJson(Json json) => CodingLink(linked: json['linked'] as bool, hours: json['hours'] as bool, problem: json['problem'] == null ? null : json['problem'] as String, lastAt: json['lastAt'] == null ? null : json['lastAt'] as String, days: (json['days'] as num).toInt(), firstDay: json['firstDay'] == null ? null : json['firstDay'] as String, lastDay: json['lastDay'] == null ? null : json['lastDay'] as String);
  final bool linked;
  final bool hours;
  final String? problem;
  final String? lastAt;
  final int days;
  final String? firstDay;
  final String? lastDay;
  Json toJson() => {'linked': linked, 'hours': hours, 'problem': problem, 'lastAt': lastAt, 'days': days, 'firstDay': firstDay, 'lastDay': lastDay};
  CodingLink copyWith({bool? linked, bool? hours, Object? problem = _keep, Object? lastAt = _keep, int? days, Object? firstDay = _keep, Object? lastDay = _keep}) => CodingLink(linked: linked ?? this.linked, hours: hours ?? this.hours, problem: identical(problem, _keep) ? this.problem : problem as String?, lastAt: identical(lastAt, _keep) ? this.lastAt : lastAt as String?, days: days ?? this.days, firstDay: identical(firstDay, _keep) ? this.firstDay : firstDay as String?, lastDay: identical(lastDay, _keep) ? this.lastDay : lastDay as String?);
}

final class CodingLinkInput {
  const CodingLinkInput({required this.token});
  factory CodingLinkInput.fromJson(Json json) => CodingLinkInput(token: json['token'] as String);
  final String token;
  Json toJson() => {'token': token};
  CodingLinkInput copyWith({String? token}) => CodingLinkInput(token: token ?? this.token);
}

final class TimeReport {
  const TimeReport({required this.from, required this.to, required this.days, required this.usual, required this.apps, required this.projects, required this.languages, required this.screenByHour, required this.codingByHour, required this.screenByWeekday, required this.codingByWeekday, required this.training});
  factory TimeReport.fromJson(Json json) => TimeReport(from: json['from'] as String, to: json['to'] as String, days: [for (final item in json['days'] as List) TimeTotals.fromJson(item as Json)], usual: TimeUsual.fromJson(json['usual'] as Json), apps: [for (final item in json['apps'] as List) TimeAppTotal.fromJson(item as Json)], projects: [for (final item in json['projects'] as List) NamedSeconds.fromJson(item as Json)], languages: [for (final item in json['languages'] as List) NamedSeconds.fromJson(item as Json)], screenByHour: json['screenByHour'] == null ? null : [for (final item in json['screenByHour'] as List) (item as num).toDouble()], codingByHour: json['codingByHour'] == null ? null : [for (final item in json['codingByHour'] as List) (item as num).toDouble()], screenByWeekday: [for (final item in json['screenByWeekday'] as List) item == null ? null : (item as num).toDouble()], codingByWeekday: [for (final item in json['codingByWeekday'] as List) item == null ? null : (item as num).toDouble()], training: TimeTraining.fromJson(json['training'] as Json));
  final String from;
  final String to;
  final List<TimeTotals> days;
  final TimeUsual usual;
  final List<TimeAppTotal> apps;
  final List<NamedSeconds> projects;
  final List<NamedSeconds> languages;
  final List<double>? screenByHour;
  final List<double>? codingByHour;
  final List<double?> screenByWeekday;
  final List<double?> codingByWeekday;
  final TimeTraining training;
  Json toJson() => {'from': from, 'to': to, 'days': [for (final item in days) item.toJson()], 'usual': usual.toJson(), 'apps': [for (final item in apps) item.toJson()], 'projects': [for (final item in projects) item.toJson()], 'languages': [for (final item in languages) item.toJson()], 'screenByHour': screenByHour == null ? null : [for (final item in screenByHour!) _number(item)], 'codingByHour': codingByHour == null ? null : [for (final item in codingByHour!) _number(item)], 'screenByWeekday': [for (final item in screenByWeekday) item == null ? null : _number(item)], 'codingByWeekday': [for (final item in codingByWeekday) item == null ? null : _number(item)], 'training': training.toJson()};
  TimeReport copyWith({String? from, String? to, List<TimeTotals>? days, TimeUsual? usual, List<TimeAppTotal>? apps, List<NamedSeconds>? projects, List<NamedSeconds>? languages, Object? screenByHour = _keep, Object? codingByHour = _keep, List<double?>? screenByWeekday, List<double?>? codingByWeekday, TimeTraining? training}) => TimeReport(from: from ?? this.from, to: to ?? this.to, days: days ?? this.days, usual: usual ?? this.usual, apps: apps ?? this.apps, projects: projects ?? this.projects, languages: languages ?? this.languages, screenByHour: identical(screenByHour, _keep) ? this.screenByHour : screenByHour as List<double>?, codingByHour: identical(codingByHour, _keep) ? this.codingByHour : codingByHour as List<double>?, screenByWeekday: screenByWeekday ?? this.screenByWeekday, codingByWeekday: codingByWeekday ?? this.codingByWeekday, training: training ?? this.training);
}

final class TimeTotals {
  const TimeTotals({required this.date, required this.screenSec, required this.unlocks, required this.screenWhole, required this.codingSec, required this.focusSec, required this.workouts, required this.workoutSec, required this.sleepHours, required this.steps});
  factory TimeTotals.fromJson(Json json) => TimeTotals(date: json['date'] as String, screenSec: json['screenSec'] == null ? null : (json['screenSec'] as num).toInt(), unlocks: json['unlocks'] == null ? null : (json['unlocks'] as num).toInt(), screenWhole: json['screenWhole'] as bool, codingSec: json['codingSec'] == null ? null : (json['codingSec'] as num).toInt(), focusSec: json['focusSec'] == null ? null : (json['focusSec'] as num).toInt(), workouts: (json['workouts'] as num).toInt(), workoutSec: (json['workoutSec'] as num).toInt(), sleepHours: json['sleepHours'] == null ? null : (json['sleepHours'] as num).toDouble(), steps: json['steps'] == null ? null : (json['steps'] as num).toInt());
  final String date;
  final int? screenSec;
  final int? unlocks;
  final bool screenWhole;
  final int? codingSec;
  final int? focusSec;
  final int workouts;
  final int workoutSec;
  final double? sleepHours;
  final int? steps;
  Json toJson() => {'date': date, 'screenSec': screenSec, 'unlocks': unlocks, 'screenWhole': screenWhole, 'codingSec': codingSec, 'focusSec': focusSec, 'workouts': workouts, 'workoutSec': workoutSec, 'sleepHours': sleepHours == null ? null : _number(sleepHours!), 'steps': steps};
  TimeTotals copyWith({String? date, Object? screenSec = _keep, Object? unlocks = _keep, bool? screenWhole, Object? codingSec = _keep, Object? focusSec = _keep, int? workouts, int? workoutSec, Object? sleepHours = _keep, Object? steps = _keep}) => TimeTotals(date: date ?? this.date, screenSec: identical(screenSec, _keep) ? this.screenSec : screenSec as int?, unlocks: identical(unlocks, _keep) ? this.unlocks : unlocks as int?, screenWhole: screenWhole ?? this.screenWhole, codingSec: identical(codingSec, _keep) ? this.codingSec : codingSec as int?, focusSec: identical(focusSec, _keep) ? this.focusSec : focusSec as int?, workouts: workouts ?? this.workouts, workoutSec: workoutSec ?? this.workoutSec, sleepHours: identical(sleepHours, _keep) ? this.sleepHours : (sleepHours as num?)?.toDouble(), steps: identical(steps, _keep) ? this.steps : steps as int?);
}

final class TimeUsual {
  const TimeUsual({required this.screenSec, required this.unlocks, required this.codingSec, required this.focusSec});
  factory TimeUsual.fromJson(Json json) => TimeUsual(screenSec: json['screenSec'] == null ? null : TimeRange.fromJson(json['screenSec'] as Json), unlocks: json['unlocks'] == null ? null : TimeRange.fromJson(json['unlocks'] as Json), codingSec: json['codingSec'] == null ? null : TimeRange.fromJson(json['codingSec'] as Json), focusSec: json['focusSec'] == null ? null : TimeRange.fromJson(json['focusSec'] as Json));
  final TimeRange? screenSec;
  final TimeRange? unlocks;
  final TimeRange? codingSec;
  final TimeRange? focusSec;
  Json toJson() => {'screenSec': screenSec == null ? null : screenSec!.toJson(), 'unlocks': unlocks == null ? null : unlocks!.toJson(), 'codingSec': codingSec == null ? null : codingSec!.toJson(), 'focusSec': focusSec == null ? null : focusSec!.toJson()};
  TimeUsual copyWith({Object? screenSec = _keep, Object? unlocks = _keep, Object? codingSec = _keep, Object? focusSec = _keep}) => TimeUsual(screenSec: identical(screenSec, _keep) ? this.screenSec : screenSec as TimeRange?, unlocks: identical(unlocks, _keep) ? this.unlocks : unlocks as TimeRange?, codingSec: identical(codingSec, _keep) ? this.codingSec : codingSec as TimeRange?, focusSec: identical(focusSec, _keep) ? this.focusSec : focusSec as TimeRange?);
}

final class TimeRange {
  const TimeRange({required this.low, required this.high});
  factory TimeRange.fromJson(Json json) => TimeRange(low: (json['low'] as num).toDouble(), high: (json['high'] as num).toDouble());
  final double low;
  final double high;
  Json toJson() => {'low': _number(low), 'high': _number(high)};
  TimeRange copyWith({double? low, double? high}) => TimeRange(low: low ?? this.low, high: high ?? this.high);
}

final class TimeAppTotal {
  const TimeAppTotal({required this.id, required this.name, required this.seconds, required this.days});
  factory TimeAppTotal.fromJson(Json json) => TimeAppTotal(id: json['id'] as String, name: json['name'] as String, seconds: (json['seconds'] as num).toInt(), days: (json['days'] as num).toInt());
  final String id;
  final String name;
  final int seconds;
  final int days;
  Json toJson() => {'id': id, 'name': name, 'seconds': seconds, 'days': days};
  TimeAppTotal copyWith({String? id, String? name, int? seconds, int? days}) => TimeAppTotal(id: id ?? this.id, name: name ?? this.name, seconds: seconds ?? this.seconds, days: days ?? this.days);
}

final class NamedSeconds {
  const NamedSeconds({required this.name, required this.seconds});
  factory NamedSeconds.fromJson(Json json) => NamedSeconds(name: json['name'] as String, seconds: (json['seconds'] as num).toInt());
  final String name;
  final int seconds;
  Json toJson() => {'name': name, 'seconds': seconds};
  NamedSeconds copyWith({String? name, int? seconds}) => NamedSeconds(name: name ?? this.name, seconds: seconds ?? this.seconds);
}

final class TimeTraining {
  const TimeTraining({required this.screenSec, required this.codingSec, required this.focusSec, required this.sleepHours});
  factory TimeTraining.fromJson(Json json) => TimeTraining(screenSec: json['screenSec'] == null ? null : TimeSides.fromJson(json['screenSec'] as Json), codingSec: json['codingSec'] == null ? null : TimeSides.fromJson(json['codingSec'] as Json), focusSec: json['focusSec'] == null ? null : TimeSides.fromJson(json['focusSec'] as Json), sleepHours: json['sleepHours'] == null ? null : TimeSides.fromJson(json['sleepHours'] as Json));
  final TimeSides? screenSec;
  final TimeSides? codingSec;
  final TimeSides? focusSec;
  final TimeSides? sleepHours;
  Json toJson() => {'screenSec': screenSec == null ? null : screenSec!.toJson(), 'codingSec': codingSec == null ? null : codingSec!.toJson(), 'focusSec': focusSec == null ? null : focusSec!.toJson(), 'sleepHours': sleepHours == null ? null : sleepHours!.toJson()};
  TimeTraining copyWith({Object? screenSec = _keep, Object? codingSec = _keep, Object? focusSec = _keep, Object? sleepHours = _keep}) => TimeTraining(screenSec: identical(screenSec, _keep) ? this.screenSec : screenSec as TimeSides?, codingSec: identical(codingSec, _keep) ? this.codingSec : codingSec as TimeSides?, focusSec: identical(focusSec, _keep) ? this.focusSec : focusSec as TimeSides?, sleepHours: identical(sleepHours, _keep) ? this.sleepHours : sleepHours as TimeSides?);
}

final class TimeSides {
  const TimeSides({required this.trained, required this.rest});
  factory TimeSides.fromJson(Json json) => TimeSides(trained: TimeSide.fromJson(json['trained'] as Json), rest: TimeSide.fromJson(json['rest'] as Json));
  final TimeSide trained;
  final TimeSide rest;
  Json toJson() => {'trained': trained.toJson(), 'rest': rest.toJson()};
  TimeSides copyWith({TimeSide? trained, TimeSide? rest}) => TimeSides(trained: trained ?? this.trained, rest: rest ?? this.rest);
}

final class TimeSide {
  const TimeSide({required this.days, required this.mean});
  factory TimeSide.fromJson(Json json) => TimeSide(days: (json['days'] as num).toInt(), mean: (json['mean'] as num).toDouble());
  final int days;
  final double mean;
  Json toJson() => {'days': days, 'mean': _number(mean)};
  TimeSide copyWith({int? days, double? mean}) => TimeSide(days: days ?? this.days, mean: mean ?? this.mean);
}

final class TimeDay {
  const TimeDay({required this.date, required this.sleep, required this.workouts, required this.plan, required this.coding, required this.screen, required this.steps, required this.focus, required this.aroundSleep});
  factory TimeDay.fromJson(Json json) => TimeDay(date: json['date'] as String, sleep: json['sleep'] == null ? null : TimeSleep.fromJson(json['sleep'] as Json), workouts: [for (final item in json['workouts'] as List) TimeWorkout.fromJson(item as Json)], plan: [for (final item in json['plan'] as List) TimePlanItem.fromJson(item as Json)], coding: json['coding'] == null ? null : TimeCoding.fromJson(json['coding'] as Json), screen: json['screen'] == null ? null : TimeScreen.fromJson(json['screen'] as Json), steps: json['steps'] == null ? null : [for (final item in json['steps'] as List) item == null ? null : (item as num).toInt()], focus: json['focus'] == null ? null : TimeFocus.fromJson(json['focus'] as Json), aroundSleep: json['aroundSleep'] == null ? null : AroundSleep.fromJson(json['aroundSleep'] as Json));
  final String date;
  final TimeSleep? sleep;
  final List<TimeWorkout> workouts;
  final List<TimePlanItem> plan;
  final TimeCoding? coding;
  final TimeScreen? screen;
  final List<int?>? steps;
  final TimeFocus? focus;
  final AroundSleep? aroundSleep;
  Json toJson() => {'date': date, 'sleep': sleep == null ? null : sleep!.toJson(), 'workouts': [for (final item in workouts) item.toJson()], 'plan': [for (final item in plan) item.toJson()], 'coding': coding == null ? null : coding!.toJson(), 'screen': screen == null ? null : screen!.toJson(), 'steps': steps, 'focus': focus == null ? null : focus!.toJson(), 'aroundSleep': aroundSleep == null ? null : aroundSleep!.toJson()};
  TimeDay copyWith({String? date, Object? sleep = _keep, List<TimeWorkout>? workouts, List<TimePlanItem>? plan, Object? coding = _keep, Object? screen = _keep, Object? steps = _keep, Object? focus = _keep, Object? aroundSleep = _keep}) => TimeDay(date: date ?? this.date, sleep: identical(sleep, _keep) ? this.sleep : sleep as TimeSleep?, workouts: workouts ?? this.workouts, plan: plan ?? this.plan, coding: identical(coding, _keep) ? this.coding : coding as TimeCoding?, screen: identical(screen, _keep) ? this.screen : screen as TimeScreen?, steps: identical(steps, _keep) ? this.steps : steps as List<int?>?, focus: identical(focus, _keep) ? this.focus : focus as TimeFocus?, aroundSleep: identical(aroundSleep, _keep) ? this.aroundSleep : aroundSleep as AroundSleep?);
}

final class TimeSleep {
  const TimeSleep({required this.from, required this.to, required this.hours});
  factory TimeSleep.fromJson(Json json) => TimeSleep(from: (json['from'] as num).toInt(), to: (json['to'] as num).toInt(), hours: (json['hours'] as num).toDouble());
  final int from;
  final int to;
  final double hours;
  Json toJson() => {'from': from, 'to': to, 'hours': _number(hours)};
  TimeSleep copyWith({int? from, int? to, double? hours}) => TimeSleep(from: from ?? this.from, to: to ?? this.to, hours: hours ?? this.hours);
}

final class TimeWorkout {
  const TimeWorkout({required this.id, required this.name, required this.at, required this.seconds});
  factory TimeWorkout.fromJson(Json json) => TimeWorkout(id: json['id'] as String, name: json['name'] as String, at: (json['at'] as num).toInt(), seconds: (json['seconds'] as num).toInt());
  final String id;
  final String name;
  final int at;
  final int seconds;
  Json toJson() => {'id': id, 'name': name, 'at': at, 'seconds': seconds};
  TimeWorkout copyWith({String? id, String? name, int? at, int? seconds}) => TimeWorkout(id: id ?? this.id, name: name ?? this.name, at: at ?? this.at, seconds: seconds ?? this.seconds);
}

final class TimePlanItem {
  const TimePlanItem({required this.id, required this.title, required this.event, required this.at, required this.seconds, required this.done});
  factory TimePlanItem.fromJson(Json json) => TimePlanItem(id: json['id'] as String, title: json['title'] as String, event: json['event'] as bool, at: (json['at'] as num).toInt(), seconds: json['seconds'] == null ? null : (json['seconds'] as num).toInt(), done: json['done'] as bool);
  final String id;
  final String title;
  final bool event;
  final int at;
  final int? seconds;
  final bool done;
  Json toJson() => {'id': id, 'title': title, 'event': event, 'at': at, 'seconds': seconds, 'done': done};
  TimePlanItem copyWith({String? id, String? title, bool? event, int? at, Object? seconds = _keep, bool? done}) => TimePlanItem(id: id ?? this.id, title: title ?? this.title, event: event ?? this.event, at: at ?? this.at, seconds: identical(seconds, _keep) ? this.seconds : seconds as int?, done: done ?? this.done);
}

final class TimeCoding {
  const TimeCoding({required this.until, required this.seconds, required this.hours, required this.spans, required this.projects, required this.languages, required this.editors, required this.categories});
  factory TimeCoding.fromJson(Json json) => TimeCoding(until: (json['until'] as num).toInt(), seconds: (json['seconds'] as num).toInt(), hours: json['hours'] == null ? null : [for (final item in json['hours'] as List) (item as num).toInt()], spans: json['spans'] == null ? null : [for (final item in json['spans'] as List) CodingSpan.fromJson(item as Json)], projects: [for (final item in json['projects'] as List) NamedSeconds.fromJson(item as Json)], languages: [for (final item in json['languages'] as List) NamedSeconds.fromJson(item as Json)], editors: [for (final item in json['editors'] as List) NamedSeconds.fromJson(item as Json)], categories: [for (final item in json['categories'] as List) NamedSeconds.fromJson(item as Json)]);
  final int until;
  final int seconds;
  final List<int>? hours;
  final List<CodingSpan>? spans;
  final List<NamedSeconds> projects;
  final List<NamedSeconds> languages;
  final List<NamedSeconds> editors;
  final List<NamedSeconds> categories;
  Json toJson() => {'until': until, 'seconds': seconds, 'hours': hours, 'spans': spans == null ? null : [for (final item in spans!) item.toJson()], 'projects': [for (final item in projects) item.toJson()], 'languages': [for (final item in languages) item.toJson()], 'editors': [for (final item in editors) item.toJson()], 'categories': [for (final item in categories) item.toJson()]};
  TimeCoding copyWith({int? until, int? seconds, Object? hours = _keep, Object? spans = _keep, List<NamedSeconds>? projects, List<NamedSeconds>? languages, List<NamedSeconds>? editors, List<NamedSeconds>? categories}) => TimeCoding(until: until ?? this.until, seconds: seconds ?? this.seconds, hours: identical(hours, _keep) ? this.hours : hours as List<int>?, spans: identical(spans, _keep) ? this.spans : spans as List<CodingSpan>?, projects: projects ?? this.projects, languages: languages ?? this.languages, editors: editors ?? this.editors, categories: categories ?? this.categories);
}

final class CodingSpan {
  const CodingSpan({required this.at, required this.seconds, required this.project});
  factory CodingSpan.fromJson(Json json) => CodingSpan(at: (json['at'] as num).toInt(), seconds: (json['seconds'] as num).toInt(), project: json['project'] as String);
  final int at;
  final int seconds;
  final String project;
  Json toJson() => {'at': at, 'seconds': seconds, 'project': project};
  CodingSpan copyWith({int? at, int? seconds, String? project}) => CodingSpan(at: at ?? this.at, seconds: seconds ?? this.seconds, project: project ?? this.project);
}

final class TimeScreen {
  const TimeScreen({required this.until, required this.seconds, required this.unlocks, required this.hours, required this.unlocksByHour, required this.sessions, required this.apps, required this.phones});
  factory TimeScreen.fromJson(Json json) => TimeScreen(until: (json['until'] as num).toInt(), seconds: (json['seconds'] as num).toInt(), unlocks: (json['unlocks'] as num).toInt(), hours: [for (final item in json['hours'] as List) (item as num).toInt()], unlocksByHour: [for (final item in json['unlocksByHour'] as List) (item as num).toInt()], sessions: [for (final item in json['sessions'] as List) Stretch.fromJson(item as Json)], apps: [for (final item in json['apps'] as List) TimeApp.fromJson(item as Json)], phones: (json['phones'] as num).toInt());
  final int until;
  final int seconds;
  final int unlocks;
  final List<int> hours;
  final List<int> unlocksByHour;
  final List<Stretch> sessions;
  final List<TimeApp> apps;
  final int phones;
  Json toJson() => {'until': until, 'seconds': seconds, 'unlocks': unlocks, 'hours': hours, 'unlocksByHour': unlocksByHour, 'sessions': [for (final item in sessions) item.toJson()], 'apps': [for (final item in apps) item.toJson()], 'phones': phones};
  TimeScreen copyWith({int? until, int? seconds, int? unlocks, List<int>? hours, List<int>? unlocksByHour, List<Stretch>? sessions, List<TimeApp>? apps, int? phones}) => TimeScreen(until: until ?? this.until, seconds: seconds ?? this.seconds, unlocks: unlocks ?? this.unlocks, hours: hours ?? this.hours, unlocksByHour: unlocksByHour ?? this.unlocksByHour, sessions: sessions ?? this.sessions, apps: apps ?? this.apps, phones: phones ?? this.phones);
}

final class TimeApp {
  const TimeApp({required this.id, required this.name, required this.seconds, required this.hours});
  factory TimeApp.fromJson(Json json) => TimeApp(id: json['id'] as String, name: json['name'] as String, seconds: (json['seconds'] as num).toInt(), hours: [for (final item in json['hours'] as List) (item as num).toInt()]);
  final String id;
  final String name;
  final int seconds;
  final List<int> hours;
  Json toJson() => {'id': id, 'name': name, 'seconds': seconds, 'hours': hours};
  TimeApp copyWith({String? id, String? name, int? seconds, List<int>? hours}) => TimeApp(id: id ?? this.id, name: name ?? this.name, seconds: seconds ?? this.seconds, hours: hours ?? this.hours);
}

final class TimeFocus {
  const TimeFocus({required this.seconds, required this.blocks});
  factory TimeFocus.fromJson(Json json) => TimeFocus(seconds: (json['seconds'] as num).toInt(), blocks: [for (final item in json['blocks'] as List) Stretch.fromJson(item as Json)]);
  final int seconds;
  final List<Stretch> blocks;
  Json toJson() => {'seconds': seconds, 'blocks': [for (final item in blocks) item.toJson()]};
  TimeFocus copyWith({int? seconds, List<Stretch>? blocks}) => TimeFocus(seconds: seconds ?? this.seconds, blocks: blocks ?? this.blocks);
}

final class AroundSleep {
  const AroundSleep({required this.beforeSec, required this.duringSec, required this.duringTimes, required this.afterSec, required this.putDownMin, required this.pickedUpMin});
  factory AroundSleep.fromJson(Json json) => AroundSleep(beforeSec: json['beforeSec'] == null ? null : (json['beforeSec'] as num).toInt(), duringSec: json['duringSec'] == null ? null : (json['duringSec'] as num).toInt(), duringTimes: json['duringTimes'] == null ? null : (json['duringTimes'] as num).toInt(), afterSec: json['afterSec'] == null ? null : (json['afterSec'] as num).toInt(), putDownMin: json['putDownMin'] == null ? null : (json['putDownMin'] as num).toInt(), pickedUpMin: json['pickedUpMin'] == null ? null : (json['pickedUpMin'] as num).toInt());
  final int? beforeSec;
  final int? duringSec;
  final int? duringTimes;
  final int? afterSec;
  final int? putDownMin;
  final int? pickedUpMin;
  Json toJson() => {'beforeSec': beforeSec, 'duringSec': duringSec, 'duringTimes': duringTimes, 'afterSec': afterSec, 'putDownMin': putDownMin, 'pickedUpMin': pickedUpMin};
  AroundSleep copyWith({Object? beforeSec = _keep, Object? duringSec = _keep, Object? duringTimes = _keep, Object? afterSec = _keep, Object? putDownMin = _keep, Object? pickedUpMin = _keep}) => AroundSleep(beforeSec: identical(beforeSec, _keep) ? this.beforeSec : beforeSec as int?, duringSec: identical(duringSec, _keep) ? this.duringSec : duringSec as int?, duringTimes: identical(duringTimes, _keep) ? this.duringTimes : duringTimes as int?, afterSec: identical(afterSec, _keep) ? this.afterSec : afterSec as int?, putDownMin: identical(putDownMin, _keep) ? this.putDownMin : putDownMin as int?, pickedUpMin: identical(pickedUpMin, _keep) ? this.pickedUpMin : pickedUpMin as int?);
}

final class JournalEntryList {
  const JournalEntryList({required this.items});
  factory JournalEntryList.fromJson(Json json) => JournalEntryList(items: [for (final item in json['items'] as List) JournalEntry.fromJson(item as Json)]);
  final List<JournalEntry> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  JournalEntryList copyWith({List<JournalEntry>? items}) => JournalEntryList(items: items ?? this.items);
}

final class JournalEntry {
  const JournalEntry({required this.id, required this.date, required this.kind, required this.title, required this.body, required this.answers, required this.createdAt, required this.updatedAt});
  factory JournalEntry.fromJson(Json json) => JournalEntry(id: json['id'] as String, date: json['date'] as String, kind: JournalKind.of(json['kind']), title: json['title'] == null ? null : json['title'] as String, body: json['body'] as String, answers: {for (final entry in (json['answers'] as Json).entries) entry.key: entry.value as String}, createdAt: json['createdAt'] as String, updatedAt: json['updatedAt'] as String);
  final String id;
  final String date;
  final JournalKind kind;
  final String? title;
  final String body;
  final Map<String, String> answers;
  final String createdAt;
  final String updatedAt;
  Json toJson() => {'id': id, 'date': date, 'kind': kind.wire, 'title': title, 'body': body, 'answers': answers, 'createdAt': createdAt, 'updatedAt': updatedAt};
  JournalEntry copyWith({String? id, String? date, JournalKind? kind, Object? title = _keep, String? body, Map<String, String>? answers, String? createdAt, String? updatedAt}) => JournalEntry(id: id ?? this.id, date: date ?? this.date, kind: kind ?? this.kind, title: identical(title, _keep) ? this.title : title as String?, body: body ?? this.body, answers: answers ?? this.answers, createdAt: createdAt ?? this.createdAt, updatedAt: updatedAt ?? this.updatedAt);
}

final class JournalEntrySaved {
  const JournalEntrySaved({required this.entry, required this.xpGained, required this.progress});
  factory JournalEntrySaved.fromJson(Json json) => JournalEntrySaved(entry: JournalEntry.fromJson(json['entry'] as Json), xpGained: (json['xpGained'] as num).toInt(), progress: Progress.fromJson(json['progress'] as Json));
  final JournalEntry entry;
  final int xpGained;
  final Progress progress;
  Json toJson() => {'entry': entry.toJson(), 'xpGained': xpGained, 'progress': progress.toJson()};
  JournalEntrySaved copyWith({JournalEntry? entry, int? xpGained, Progress? progress}) => JournalEntrySaved(entry: entry ?? this.entry, xpGained: xpGained ?? this.xpGained, progress: progress ?? this.progress);
}

final class JournalEntryInput {
  const JournalEntryInput({required this.date, required this.kind, required this.title, required this.body, required this.answers});
  factory JournalEntryInput.fromJson(Json json) => JournalEntryInput(date: json['date'] as String, kind: JournalKind.of(json['kind']), title: json['title'] == null ? null : json['title'] as String, body: json['body'] as String, answers: {for (final entry in (json['answers'] as Json).entries) entry.key: entry.value as String});
  final String date;
  final JournalKind kind;
  final String? title;
  final String body;
  final Map<String, String> answers;
  Json toJson() => {'date': date, 'kind': kind.wire, 'title': title, 'body': body, 'answers': answers};
  JournalEntryInput copyWith({String? date, JournalKind? kind, Object? title = _keep, String? body, Map<String, String>? answers}) => JournalEntryInput(date: date ?? this.date, kind: kind ?? this.kind, title: identical(title, _keep) ? this.title : title as String?, body: body ?? this.body, answers: answers ?? this.answers);
}

final class FoodList {
  const FoodList({required this.items});
  factory FoodList.fromJson(Json json) => FoodList(items: [for (final item in json['items'] as List) Food.fromJson(item as Json)]);
  final List<Food> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  FoodList copyWith({List<Food>? items}) => FoodList(items: items ?? this.items);
}

final class Food implements MacroValues {
  const Food({required this.id, required this.source, required this.name, required this.namePl, required this.brand, required this.category, required this.kcal, required this.proteinG, required this.fatG, required this.carbsG, required this.fiberG, required this.sugarsG, required this.satFatG, required this.saltG, required this.nutrients, required this.servingLabel, required this.servingG, required this.barcode, required this.custom, required this.archived, required this.lastGrams});
  factory Food.fromJson(Json json) => Food(id: json['id'] as String, source: FoodSource.of(json['source']), name: json['name'] as String, namePl: json['namePl'] == null ? null : json['namePl'] as String, brand: json['brand'] == null ? null : json['brand'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), fatG: (json['fatG'] as num).toDouble(), carbsG: (json['carbsG'] as num).toDouble(), fiberG: json['fiberG'] == null ? null : (json['fiberG'] as num).toDouble(), sugarsG: json['sugarsG'] == null ? null : (json['sugarsG'] as num).toDouble(), satFatG: json['satFatG'] == null ? null : (json['satFatG'] as num).toDouble(), saltG: json['saltG'] == null ? null : (json['saltG'] as num).toDouble(), nutrients: {for (final entry in (json['nutrients'] as Json).entries) entry.key: (entry.value as num).toDouble()}, servingLabel: json['servingLabel'] == null ? null : json['servingLabel'] as String, servingG: json['servingG'] == null ? null : (json['servingG'] as num).toDouble(), barcode: json['barcode'] == null ? null : json['barcode'] as String, custom: json['custom'] as bool, archived: json['archived'] as bool, lastGrams: json['lastGrams'] == null ? null : (json['lastGrams'] as num).toDouble());
  final String id;
  final FoodSource source;
  final String name;
  final String? namePl;
  final String? brand;
  final FoodCategory? category;
  @override
  final double kcal;
  @override
  final double proteinG;
  @override
  final double fatG;
  @override
  final double carbsG;
  @override
  final double? fiberG;
  @override
  final double? sugarsG;
  @override
  final double? satFatG;
  @override
  final double? saltG;
  final Map<String, double> nutrients;
  final String? servingLabel;
  final double? servingG;
  final String? barcode;
  final bool custom;
  final bool archived;
  final double? lastGrams;
  Json toJson() => {'id': id, 'source': source.wire, 'name': name, 'namePl': namePl, 'brand': brand, 'category': category == null ? null : category!.wire, 'kcal': _number(kcal), 'proteinG': _number(proteinG), 'fatG': _number(fatG), 'carbsG': _number(carbsG), 'fiberG': fiberG == null ? null : _number(fiberG!), 'sugarsG': sugarsG == null ? null : _number(sugarsG!), 'satFatG': satFatG == null ? null : _number(satFatG!), 'saltG': saltG == null ? null : _number(saltG!), 'nutrients': {for (final entry in nutrients.entries) entry.key: _number(entry.value)}, 'servingLabel': servingLabel, 'servingG': servingG == null ? null : _number(servingG!), 'barcode': barcode, 'custom': custom, 'archived': archived, 'lastGrams': lastGrams == null ? null : _number(lastGrams!)};
  Food copyWith({String? id, FoodSource? source, String? name, Object? namePl = _keep, Object? brand = _keep, Object? category = _keep, double? kcal, double? proteinG, double? fatG, double? carbsG, Object? fiberG = _keep, Object? sugarsG = _keep, Object? satFatG = _keep, Object? saltG = _keep, Map<String, double>? nutrients, Object? servingLabel = _keep, Object? servingG = _keep, Object? barcode = _keep, bool? custom, bool? archived, Object? lastGrams = _keep}) => Food(id: id ?? this.id, source: source ?? this.source, name: name ?? this.name, namePl: identical(namePl, _keep) ? this.namePl : namePl as String?, brand: identical(brand, _keep) ? this.brand : brand as String?, category: identical(category, _keep) ? this.category : category as FoodCategory?, kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG, fiberG: identical(fiberG, _keep) ? this.fiberG : (fiberG as num?)?.toDouble(), sugarsG: identical(sugarsG, _keep) ? this.sugarsG : (sugarsG as num?)?.toDouble(), satFatG: identical(satFatG, _keep) ? this.satFatG : (satFatG as num?)?.toDouble(), saltG: identical(saltG, _keep) ? this.saltG : (saltG as num?)?.toDouble(), nutrients: nutrients ?? this.nutrients, servingLabel: identical(servingLabel, _keep) ? this.servingLabel : servingLabel as String?, servingG: identical(servingG, _keep) ? this.servingG : (servingG as num?)?.toDouble(), barcode: identical(barcode, _keep) ? this.barcode : barcode as String?, custom: custom ?? this.custom, archived: archived ?? this.archived, lastGrams: identical(lastGrams, _keep) ? this.lastGrams : (lastGrams as num?)?.toDouble());
}

final class BarcodeLookup {
  const BarcodeLookup({required this.barcode, required this.outcome, required this.food, required this.product});
  factory BarcodeLookup.fromJson(Json json) => BarcodeLookup(barcode: json['barcode'] as String, outcome: BarcodeOutcome.of(json['outcome']), food: json['food'] == null ? null : Food.fromJson(json['food'] as Json), product: json['product'] == null ? null : BarcodeProduct.fromJson(json['product'] as Json));
  final String barcode;
  final BarcodeOutcome outcome;
  final Food? food;
  final BarcodeProduct? product;
  Json toJson() => {'barcode': barcode, 'outcome': outcome.wire, 'food': food == null ? null : food!.toJson(), 'product': product == null ? null : product!.toJson()};
  BarcodeLookup copyWith({String? barcode, BarcodeOutcome? outcome, Object? food = _keep, Object? product = _keep}) => BarcodeLookup(barcode: barcode ?? this.barcode, outcome: outcome ?? this.outcome, food: identical(food, _keep) ? this.food : food as Food?, product: identical(product, _keep) ? this.product : product as BarcodeProduct?);
}

final class BarcodeProduct {
  const BarcodeProduct({required this.name, required this.brand, required this.kcal, required this.proteinG, required this.fatG, required this.carbsG, required this.fiberG, required this.sugarsG, required this.satFatG, required this.saltG, required this.servingG});
  factory BarcodeProduct.fromJson(Json json) => BarcodeProduct(name: json['name'] == null ? null : json['name'] as String, brand: json['brand'] == null ? null : json['brand'] as String, kcal: json['kcal'] == null ? null : (json['kcal'] as num).toDouble(), proteinG: json['proteinG'] == null ? null : (json['proteinG'] as num).toDouble(), fatG: json['fatG'] == null ? null : (json['fatG'] as num).toDouble(), carbsG: json['carbsG'] == null ? null : (json['carbsG'] as num).toDouble(), fiberG: json['fiberG'] == null ? null : (json['fiberG'] as num).toDouble(), sugarsG: json['sugarsG'] == null ? null : (json['sugarsG'] as num).toDouble(), satFatG: json['satFatG'] == null ? null : (json['satFatG'] as num).toDouble(), saltG: json['saltG'] == null ? null : (json['saltG'] as num).toDouble(), servingG: json['servingG'] == null ? null : (json['servingG'] as num).toDouble());
  final String? name;
  final String? brand;
  final double? kcal;
  final double? proteinG;
  final double? fatG;
  final double? carbsG;
  final double? fiberG;
  final double? sugarsG;
  final double? satFatG;
  final double? saltG;
  final double? servingG;
  Json toJson() => {'name': name, 'brand': brand, 'kcal': kcal == null ? null : _number(kcal!), 'proteinG': proteinG == null ? null : _number(proteinG!), 'fatG': fatG == null ? null : _number(fatG!), 'carbsG': carbsG == null ? null : _number(carbsG!), 'fiberG': fiberG == null ? null : _number(fiberG!), 'sugarsG': sugarsG == null ? null : _number(sugarsG!), 'satFatG': satFatG == null ? null : _number(satFatG!), 'saltG': saltG == null ? null : _number(saltG!), 'servingG': servingG == null ? null : _number(servingG!)};
  BarcodeProduct copyWith({Object? name = _keep, Object? brand = _keep, Object? kcal = _keep, Object? proteinG = _keep, Object? fatG = _keep, Object? carbsG = _keep, Object? fiberG = _keep, Object? sugarsG = _keep, Object? satFatG = _keep, Object? saltG = _keep, Object? servingG = _keep}) => BarcodeProduct(name: identical(name, _keep) ? this.name : name as String?, brand: identical(brand, _keep) ? this.brand : brand as String?, kcal: identical(kcal, _keep) ? this.kcal : (kcal as num?)?.toDouble(), proteinG: identical(proteinG, _keep) ? this.proteinG : (proteinG as num?)?.toDouble(), fatG: identical(fatG, _keep) ? this.fatG : (fatG as num?)?.toDouble(), carbsG: identical(carbsG, _keep) ? this.carbsG : (carbsG as num?)?.toDouble(), fiberG: identical(fiberG, _keep) ? this.fiberG : (fiberG as num?)?.toDouble(), sugarsG: identical(sugarsG, _keep) ? this.sugarsG : (sugarsG as num?)?.toDouble(), satFatG: identical(satFatG, _keep) ? this.satFatG : (satFatG as num?)?.toDouble(), saltG: identical(saltG, _keep) ? this.saltG : (saltG as num?)?.toDouble(), servingG: identical(servingG, _keep) ? this.servingG : (servingG as num?)?.toDouble());
}

final class ProductNutrients {
  const ProductNutrients({required this.nutrients});
  factory ProductNutrients.fromJson(Json json) => ProductNutrients(nutrients: json['nutrients'] == null ? null : NutrientsInside.fromJson(json['nutrients'] as Json));
  final NutrientsInside? nutrients;
  Json toJson() => {'nutrients': nutrients == null ? null : nutrients!.toJson()};
  ProductNutrients copyWith({Object? nutrients = _keep}) => ProductNutrients(nutrients: identical(nutrients, _keep) ? this.nutrients : nutrients as NutrientsInside?);
}

final class NutrientsInside {
  const NutrientsInside({required this.from, required this.grams, required this.nutrients, required this.added, required this.unknown, required this.leftOut});
  factory NutrientsInside.fromJson(Json json) => NutrientsInside(from: NutrientsFrom.of(json['from']), grams: (json['grams'] as num).toDouble(), nutrients: [for (final item in json['nutrients'] as List) NutrientAmount.fromJson(item as Json)], added: [for (final item in json['added'] as List) ReferenceKey.of(item)], unknown: [for (final item in json['unknown'] as List) ReferenceKey.of(item)], leftOut: [for (final item in json['leftOut'] as List) item as String]);
  final NutrientsFrom from;
  final double grams;
  final List<NutrientAmount> nutrients;
  final List<ReferenceKey> added;
  final List<ReferenceKey> unknown;
  final List<String> leftOut;
  Json toJson() => {'from': from.wire, 'grams': _number(grams), 'nutrients': [for (final item in nutrients) item.toJson()], 'added': [for (final item in added) item.wire], 'unknown': [for (final item in unknown) item.wire], 'leftOut': leftOut};
  NutrientsInside copyWith({NutrientsFrom? from, double? grams, List<NutrientAmount>? nutrients, List<ReferenceKey>? added, List<ReferenceKey>? unknown, List<String>? leftOut}) => NutrientsInside(from: from ?? this.from, grams: grams ?? this.grams, nutrients: nutrients ?? this.nutrients, added: added ?? this.added, unknown: unknown ?? this.unknown, leftOut: leftOut ?? this.leftOut);
}

final class NutrientAmount {
  const NutrientAmount({required this.key, required this.amount, required this.reference});
  factory NutrientAmount.fromJson(Json json) => NutrientAmount(key: ReferenceKey.of(json['key']), amount: (json['amount'] as num).toDouble(), reference: (json['reference'] as num).toDouble());
  final ReferenceKey key;
  final double amount;
  final double reference;
  Json toJson() => {'key': key.wire, 'amount': _number(amount), 'reference': _number(reference)};
  NutrientAmount copyWith({ReferenceKey? key, double? amount, double? reference}) => NutrientAmount(key: key ?? this.key, amount: amount ?? this.amount, reference: reference ?? this.reference);
}

final class FoodInput implements MacroValues {
  const FoodInput({required this.name, required this.brand, required this.kcal, required this.proteinG, required this.fatG, required this.carbsG, required this.fiberG, required this.sugarsG, required this.satFatG, required this.saltG, required this.servingLabel, required this.servingG, this.barcode});
  factory FoodInput.fromJson(Json json) => FoodInput(name: json['name'] as String, brand: json['brand'] == null ? null : json['brand'] as String, kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), fatG: (json['fatG'] as num).toDouble(), carbsG: (json['carbsG'] as num).toDouble(), fiberG: json['fiberG'] == null ? null : (json['fiberG'] as num).toDouble(), sugarsG: json['sugarsG'] == null ? null : (json['sugarsG'] as num).toDouble(), satFatG: json['satFatG'] == null ? null : (json['satFatG'] as num).toDouble(), saltG: json['saltG'] == null ? null : (json['saltG'] as num).toDouble(), servingLabel: json['servingLabel'] == null ? null : json['servingLabel'] as String, servingG: json['servingG'] == null ? null : (json['servingG'] as num).toDouble(), barcode: json['barcode'] == null ? null : json['barcode'] as String);
  final String name;
  final String? brand;
  @override
  final double kcal;
  @override
  final double proteinG;
  @override
  final double fatG;
  @override
  final double carbsG;
  @override
  final double? fiberG;
  @override
  final double? sugarsG;
  @override
  final double? satFatG;
  @override
  final double? saltG;
  final String? servingLabel;
  final double? servingG;
  final String? barcode;
  Json toJson() => {'name': name, 'brand': brand, 'kcal': _number(kcal), 'proteinG': _number(proteinG), 'fatG': _number(fatG), 'carbsG': _number(carbsG), 'fiberG': fiberG == null ? null : _number(fiberG!), 'sugarsG': sugarsG == null ? null : _number(sugarsG!), 'satFatG': satFatG == null ? null : _number(satFatG!), 'saltG': saltG == null ? null : _number(saltG!), 'servingLabel': servingLabel, 'servingG': servingG == null ? null : _number(servingG!), if (barcode != null) 'barcode': barcode};
  FoodInput copyWith({String? name, Object? brand = _keep, double? kcal, double? proteinG, double? fatG, double? carbsG, Object? fiberG = _keep, Object? sugarsG = _keep, Object? satFatG = _keep, Object? saltG = _keep, Object? servingLabel = _keep, Object? servingG = _keep, Object? barcode = _keep}) => FoodInput(name: name ?? this.name, brand: identical(brand, _keep) ? this.brand : brand as String?, kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG, fiberG: identical(fiberG, _keep) ? this.fiberG : (fiberG as num?)?.toDouble(), sugarsG: identical(sugarsG, _keep) ? this.sugarsG : (sugarsG as num?)?.toDouble(), satFatG: identical(satFatG, _keep) ? this.satFatG : (satFatG as num?)?.toDouble(), saltG: identical(saltG, _keep) ? this.saltG : (saltG as num?)?.toDouble(), servingLabel: identical(servingLabel, _keep) ? this.servingLabel : servingLabel as String?, servingG: identical(servingG, _keep) ? this.servingG : (servingG as num?)?.toDouble(), barcode: identical(barcode, _keep) ? this.barcode : barcode as String?);
}

final class NutritionDay {
  const NutritionDay({required this.date, required this.entries, required this.totals, required this.targets});
  factory NutritionDay.fromJson(Json json) => NutritionDay(date: json['date'] as String, entries: [for (final item in json['entries'] as List) DiaryEntry.fromJson(item as Json)], totals: Macros.fromJson(json['totals'] as Json), targets: json['targets'] == null ? null : NutritionTargets.fromJson(json['targets'] as Json));
  final String date;
  final List<DiaryEntry> entries;
  final Macros totals;
  final NutritionTargets? targets;
  Json toJson() => {'date': date, 'entries': [for (final item in entries) item.toJson()], 'totals': totals.toJson(), 'targets': targets == null ? null : targets!.toJson()};
  NutritionDay copyWith({String? date, List<DiaryEntry>? entries, Macros? totals, Object? targets = _keep}) => NutritionDay(date: date ?? this.date, entries: entries ?? this.entries, totals: totals ?? this.totals, targets: identical(targets, _keep) ? this.targets : targets as NutritionTargets?);
}

final class DiaryEntry implements MacroValues {
  const DiaryEntry({required this.id, required this.date, required this.meal, required this.kind, required this.foodId, required this.name, required this.grams, required this.kcal, required this.proteinG, required this.fatG, required this.carbsG, required this.fiberG, required this.sugarsG, required this.satFatG, required this.saltG, required this.createdAt, required this.updatedAt});
  factory DiaryEntry.fromJson(Json json) => DiaryEntry(id: json['id'] as String, date: json['date'] as String, meal: MealSlot.of(json['meal']), kind: DiaryEntryKind.of(json['kind']), foodId: json['foodId'] == null ? null : json['foodId'] as String, name: json['name'] as String, grams: json['grams'] == null ? null : (json['grams'] as num).toDouble(), kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), fatG: (json['fatG'] as num).toDouble(), carbsG: (json['carbsG'] as num).toDouble(), fiberG: json['fiberG'] == null ? null : (json['fiberG'] as num).toDouble(), sugarsG: json['sugarsG'] == null ? null : (json['sugarsG'] as num).toDouble(), satFatG: json['satFatG'] == null ? null : (json['satFatG'] as num).toDouble(), saltG: json['saltG'] == null ? null : (json['saltG'] as num).toDouble(), createdAt: json['createdAt'] as String, updatedAt: json['updatedAt'] as String);
  final String id;
  final String date;
  final MealSlot meal;
  final DiaryEntryKind kind;
  final String? foodId;
  final String name;
  final double? grams;
  @override
  final double kcal;
  @override
  final double proteinG;
  @override
  final double fatG;
  @override
  final double carbsG;
  @override
  final double? fiberG;
  @override
  final double? sugarsG;
  @override
  final double? satFatG;
  @override
  final double? saltG;
  final String createdAt;
  final String updatedAt;
  Json toJson() => {'id': id, 'date': date, 'meal': meal.wire, 'kind': kind.wire, 'foodId': foodId, 'name': name, 'grams': grams == null ? null : _number(grams!), 'kcal': _number(kcal), 'proteinG': _number(proteinG), 'fatG': _number(fatG), 'carbsG': _number(carbsG), 'fiberG': fiberG == null ? null : _number(fiberG!), 'sugarsG': sugarsG == null ? null : _number(sugarsG!), 'satFatG': satFatG == null ? null : _number(satFatG!), 'saltG': saltG == null ? null : _number(saltG!), 'createdAt': createdAt, 'updatedAt': updatedAt};
  DiaryEntry copyWith({String? id, String? date, MealSlot? meal, DiaryEntryKind? kind, Object? foodId = _keep, String? name, Object? grams = _keep, double? kcal, double? proteinG, double? fatG, double? carbsG, Object? fiberG = _keep, Object? sugarsG = _keep, Object? satFatG = _keep, Object? saltG = _keep, String? createdAt, String? updatedAt}) => DiaryEntry(id: id ?? this.id, date: date ?? this.date, meal: meal ?? this.meal, kind: kind ?? this.kind, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, name: name ?? this.name, grams: identical(grams, _keep) ? this.grams : (grams as num?)?.toDouble(), kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG, fiberG: identical(fiberG, _keep) ? this.fiberG : (fiberG as num?)?.toDouble(), sugarsG: identical(sugarsG, _keep) ? this.sugarsG : (sugarsG as num?)?.toDouble(), satFatG: identical(satFatG, _keep) ? this.satFatG : (satFatG as num?)?.toDouble(), saltG: identical(saltG, _keep) ? this.saltG : (saltG as num?)?.toDouble(), createdAt: createdAt ?? this.createdAt, updatedAt: updatedAt ?? this.updatedAt);
}

final class Macros implements MacroValues {
  const Macros({required this.kcal, required this.proteinG, required this.fatG, required this.carbsG, required this.fiberG, required this.sugarsG, required this.satFatG, required this.saltG});
  factory Macros.fromJson(Json json) => Macros(kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), fatG: (json['fatG'] as num).toDouble(), carbsG: (json['carbsG'] as num).toDouble(), fiberG: json['fiberG'] == null ? null : (json['fiberG'] as num).toDouble(), sugarsG: json['sugarsG'] == null ? null : (json['sugarsG'] as num).toDouble(), satFatG: json['satFatG'] == null ? null : (json['satFatG'] as num).toDouble(), saltG: json['saltG'] == null ? null : (json['saltG'] as num).toDouble());
  @override
  final double kcal;
  @override
  final double proteinG;
  @override
  final double fatG;
  @override
  final double carbsG;
  @override
  final double? fiberG;
  @override
  final double? sugarsG;
  @override
  final double? satFatG;
  @override
  final double? saltG;
  Json toJson() => {'kcal': _number(kcal), 'proteinG': _number(proteinG), 'fatG': _number(fatG), 'carbsG': _number(carbsG), 'fiberG': fiberG == null ? null : _number(fiberG!), 'sugarsG': sugarsG == null ? null : _number(sugarsG!), 'satFatG': satFatG == null ? null : _number(satFatG!), 'saltG': saltG == null ? null : _number(saltG!)};
  Macros copyWith({double? kcal, double? proteinG, double? fatG, double? carbsG, Object? fiberG = _keep, Object? sugarsG = _keep, Object? satFatG = _keep, Object? saltG = _keep}) => Macros(kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG, fiberG: identical(fiberG, _keep) ? this.fiberG : (fiberG as num?)?.toDouble(), sugarsG: identical(sugarsG, _keep) ? this.sugarsG : (sugarsG as num?)?.toDouble(), satFatG: identical(satFatG, _keep) ? this.satFatG : (satFatG as num?)?.toDouble(), saltG: identical(saltG, _keep) ? this.saltG : (saltG as num?)?.toDouble());
}

final class NutritionTargets {
  const NutritionTargets({required this.kcal, required this.proteinG, required this.fatG, required this.carbsG, required this.fiberG, required this.method, required this.effectiveFrom});
  factory NutritionTargets.fromJson(Json json) => NutritionTargets(kcal: (json['kcal'] as num).toInt(), proteinG: (json['proteinG'] as num).toInt(), fatG: (json['fatG'] as num).toInt(), carbsG: (json['carbsG'] as num).toInt(), fiberG: (json['fiberG'] as num).toInt(), method: json['method'] == null ? null : TargetMethod.fromJson(json['method'] as Json), effectiveFrom: json['effectiveFrom'] as String);
  final int kcal;
  final int proteinG;
  final int fatG;
  final int carbsG;
  final int fiberG;
  final TargetMethod? method;
  final String effectiveFrom;
  Json toJson() => {'kcal': kcal, 'proteinG': proteinG, 'fatG': fatG, 'carbsG': carbsG, 'fiberG': fiberG, 'method': method == null ? null : method!.toJson(), 'effectiveFrom': effectiveFrom};
  NutritionTargets copyWith({int? kcal, int? proteinG, int? fatG, int? carbsG, int? fiberG, Object? method = _keep, String? effectiveFrom}) => NutritionTargets(kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG, fiberG: fiberG ?? this.fiberG, method: identical(method, _keep) ? this.method : method as TargetMethod?, effectiveFrom: effectiveFrom ?? this.effectiveFrom);
}

final class TargetMethod {
  const TargetMethod({required this.sex, required this.ageYears, required this.heightCm, required this.weightKg, required this.activity, required this.goal, required this.ratePercent, required this.proteinPerKg, this.measuredKcal});
  factory TargetMethod.fromJson(Json json) => TargetMethod(sex: Sex.of(json['sex']), ageYears: (json['ageYears'] as num).toInt(), heightCm: (json['heightCm'] as num).toDouble(), weightKg: (json['weightKg'] as num).toDouble(), activity: ActivityLevel.of(json['activity']), goal: WeightAim.of(json['goal']), ratePercent: (json['ratePercent'] as num).toDouble(), proteinPerKg: (json['proteinPerKg'] as num).toDouble(), measuredKcal: json['measuredKcal'] == null ? null : (json['measuredKcal'] as num).toDouble());
  final Sex sex;
  final int ageYears;
  final double heightCm;
  final double weightKg;
  final ActivityLevel activity;
  final WeightAim goal;
  final double ratePercent;
  final double proteinPerKg;
  final double? measuredKcal;
  Json toJson() => {'sex': sex.wire, 'ageYears': ageYears, 'heightCm': _number(heightCm), 'weightKg': _number(weightKg), 'activity': activity.wire, 'goal': goal.wire, 'ratePercent': _number(ratePercent), 'proteinPerKg': _number(proteinPerKg), if (measuredKcal != null) 'measuredKcal': measuredKcal == null ? null : _number(measuredKcal!)};
  TargetMethod copyWith({Sex? sex, int? ageYears, double? heightCm, double? weightKg, ActivityLevel? activity, WeightAim? goal, double? ratePercent, double? proteinPerKg, Object? measuredKcal = _keep}) => TargetMethod(sex: sex ?? this.sex, ageYears: ageYears ?? this.ageYears, heightCm: heightCm ?? this.heightCm, weightKg: weightKg ?? this.weightKg, activity: activity ?? this.activity, goal: goal ?? this.goal, ratePercent: ratePercent ?? this.ratePercent, proteinPerKg: proteinPerKg ?? this.proteinPerKg, measuredKcal: identical(measuredKcal, _keep) ? this.measuredKcal : (measuredKcal as num?)?.toDouble());
}

final class NutrientReport {
  const NutrientReport({required this.from, required this.to, required this.days, required this.coverage, required this.nutrients});
  factory NutrientReport.fromJson(Json json) => NutrientReport(from: json['from'] as String, to: json['to'] as String, days: (json['days'] as num).toInt(), coverage: (json['coverage'] as num).toDouble(), nutrients: [for (final item in json['nutrients'] as List) NutrientLine.fromJson(item as Json)]);
  final String from;
  final String to;
  final int days;
  final double coverage;
  final List<NutrientLine> nutrients;
  Json toJson() => {'from': from, 'to': to, 'days': days, 'coverage': _number(coverage), 'nutrients': [for (final item in nutrients) item.toJson()]};
  NutrientReport copyWith({String? from, String? to, int? days, double? coverage, List<NutrientLine>? nutrients}) => NutrientReport(from: from ?? this.from, to: to ?? this.to, days: days ?? this.days, coverage: coverage ?? this.coverage, nutrients: nutrients ?? this.nutrients);
}

final class NutrientLine {
  const NutrientLine({required this.key, required this.average, required this.reference, required this.from, required this.richIn});
  factory NutrientLine.fromJson(Json json) => NutrientLine(key: ReferenceKey.of(json['key']), average: (json['average'] as num).toDouble(), reference: (json['reference'] as num).toDouble(), from: [for (final item in json['from'] as List) NutrientFrom.fromJson(item as Json)], richIn: [for (final item in json['richIn'] as List) NutrientRichIn.fromJson(item as Json)]);
  final ReferenceKey key;
  final double average;
  final double reference;
  final List<NutrientFrom> from;
  final List<NutrientRichIn> richIn;
  Json toJson() => {'key': key.wire, 'average': _number(average), 'reference': _number(reference), 'from': [for (final item in from) item.toJson()], 'richIn': [for (final item in richIn) item.toJson()]};
  NutrientLine copyWith({ReferenceKey? key, double? average, double? reference, List<NutrientFrom>? from, List<NutrientRichIn>? richIn}) => NutrientLine(key: key ?? this.key, average: average ?? this.average, reference: reference ?? this.reference, from: from ?? this.from, richIn: richIn ?? this.richIn);
}

final class NutrientFrom {
  const NutrientFrom({required this.name, required this.amount});
  factory NutrientFrom.fromJson(Json json) => NutrientFrom(name: json['name'] as String, amount: (json['amount'] as num).toDouble());
  final String name;
  final double amount;
  Json toJson() => {'name': name, 'amount': _number(amount)};
  NutrientFrom copyWith({String? name, double? amount}) => NutrientFrom(name: name ?? this.name, amount: amount ?? this.amount);
}

final class NutrientRichIn {
  const NutrientRichIn({required this.name, required this.grams, required this.amount});
  factory NutrientRichIn.fromJson(Json json) => NutrientRichIn(name: json['name'] as String, grams: (json['grams'] as num).toDouble(), amount: (json['amount'] as num).toDouble());
  final String name;
  final double grams;
  final double amount;
  Json toJson() => {'name': name, 'grams': _number(grams), 'amount': _number(amount)};
  NutrientRichIn copyWith({String? name, double? grams, double? amount}) => NutrientRichIn(name: name ?? this.name, grams: grams ?? this.grams, amount: amount ?? this.amount);
}

final class RecipeList {
  const RecipeList({required this.items});
  factory RecipeList.fromJson(Json json) => RecipeList(items: [for (final item in json['items'] as List) Recipe.fromJson(item as Json)]);
  final List<Recipe> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  RecipeList copyWith({List<Recipe>? items}) => RecipeList(items: items ?? this.items);
}

final class Recipe {
  const Recipe({required this.id, required this.name, required this.ready, required this.ingredients, required this.steps, required this.minutes, required this.cookedG, required this.servings, required this.pictureId, required this.food, this.atLeast, required this.score});
  factory Recipe.fromJson(Json json) => Recipe(id: json['id'] as String, name: json['name'] as String, ready: json['ready'] as bool, ingredients: [for (final item in json['ingredients'] as List) RecipeIngredient.fromJson(item as Json)], steps: [for (final item in json['steps'] as List) RecipeStep.fromJson(item as Json)], minutes: json['minutes'] == null ? null : (json['minutes'] as num).toInt(), cookedG: json['cookedG'] == null ? null : (json['cookedG'] as num).toDouble(), servings: (json['servings'] as num).toInt(), pictureId: json['pictureId'] == null ? null : json['pictureId'] as String, food: Food.fromJson(json['food'] as Json), atLeast: json['atLeast'] == null ? null : [for (final item in json['atLeast'] as List) OptionalMacro.of(item)], score: json['score'] == null ? null : DishScore.fromJson(json['score'] as Json));
  final String id;
  final String name;
  final bool ready;
  final List<RecipeIngredient> ingredients;
  final List<RecipeStep> steps;
  final int? minutes;
  final double? cookedG;
  final int servings;
  final String? pictureId;
  final Food food;
  final List<OptionalMacro>? atLeast;
  final DishScore? score;
  Json toJson() => {'id': id, 'name': name, 'ready': ready, 'ingredients': [for (final item in ingredients) item.toJson()], 'steps': [for (final item in steps) item.toJson()], 'minutes': minutes, 'cookedG': cookedG == null ? null : _number(cookedG!), 'servings': servings, 'pictureId': pictureId, 'food': food.toJson(), if (atLeast != null) 'atLeast': atLeast == null ? null : [for (final item in atLeast!) item.wire], 'score': score == null ? null : score!.toJson()};
  Recipe copyWith({String? id, String? name, bool? ready, List<RecipeIngredient>? ingredients, List<RecipeStep>? steps, Object? minutes = _keep, Object? cookedG = _keep, int? servings, Object? pictureId = _keep, Food? food, Object? atLeast = _keep, Object? score = _keep}) => Recipe(id: id ?? this.id, name: name ?? this.name, ready: ready ?? this.ready, ingredients: ingredients ?? this.ingredients, steps: steps ?? this.steps, minutes: identical(minutes, _keep) ? this.minutes : minutes as int?, cookedG: identical(cookedG, _keep) ? this.cookedG : (cookedG as num?)?.toDouble(), servings: servings ?? this.servings, pictureId: identical(pictureId, _keep) ? this.pictureId : pictureId as String?, food: food ?? this.food, atLeast: identical(atLeast, _keep) ? this.atLeast : atLeast as List<OptionalMacro>?, score: identical(score, _keep) ? this.score : score as DishScore?);
}

final class RecipeIngredient {
  const RecipeIngredient({required this.foodId, required this.name, required this.grams, required this.measure, required this.category});
  factory RecipeIngredient.fromJson(Json json) => RecipeIngredient(foodId: json['foodId'] as String, name: json['name'] as String, grams: (json['grams'] as num).toDouble(), measure: json['measure'] == null ? null : KitchenMeasure.fromJson(json['measure'] as Json), category: json['category'] == null ? null : FoodCategory.of(json['category']));
  final String foodId;
  final String name;
  final double grams;
  final KitchenMeasure? measure;
  final FoodCategory? category;
  Json toJson() => {'foodId': foodId, 'name': name, 'grams': _number(grams), 'measure': measure == null ? null : measure!.toJson(), 'category': category == null ? null : category!.wire};
  RecipeIngredient copyWith({String? foodId, String? name, double? grams, Object? measure = _keep, Object? category = _keep}) => RecipeIngredient(foodId: foodId ?? this.foodId, name: name ?? this.name, grams: grams ?? this.grams, measure: identical(measure, _keep) ? this.measure : measure as KitchenMeasure?, category: identical(category, _keep) ? this.category : category as FoodCategory?);
}

final class KitchenMeasure {
  const KitchenMeasure({required this.count, required this.unit});
  factory KitchenMeasure.fromJson(Json json) => KitchenMeasure(count: (json['count'] as num).toDouble(), unit: MeasureUnit.of(json['unit']));
  final double count;
  final MeasureUnit unit;
  Json toJson() => {'count': _number(count), 'unit': unit.wire};
  KitchenMeasure copyWith({double? count, MeasureUnit? unit}) => KitchenMeasure(count: count ?? this.count, unit: unit ?? this.unit);
}

final class RecipeStep {
  const RecipeStep({required this.text, required this.timerMin, this.pictureId});
  factory RecipeStep.fromJson(Json json) => RecipeStep(text: json['text'] as String, timerMin: json['timerMin'] == null ? null : (json['timerMin'] as num).toDouble(), pictureId: json['pictureId'] == null ? null : json['pictureId'] as String);
  final String text;
  final double? timerMin;
  final String? pictureId;
  Json toJson() => {'text': text, 'timerMin': timerMin == null ? null : _number(timerMin!), if (pictureId != null) 'pictureId': pictureId};
  RecipeStep copyWith({String? text, Object? timerMin = _keep, Object? pictureId = _keep}) => RecipeStep(text: text ?? this.text, timerMin: identical(timerMin, _keep) ? this.timerMin : (timerMin as num?)?.toDouble(), pictureId: identical(pictureId, _keep) ? this.pictureId : pictureId as String?);
}

final class DishScore {
  const DishScore({required this.value, required this.raises, required this.lowers, required this.industrial, required this.basis, required this.raisedBy, required this.loweredBy, required this.leftOut});
  factory DishScore.fromJson(Json json) => DishScore(value: (json['value'] as num).toInt(), raises: [for (final item in json['raises'] as List) ScoreReason.of(item)], lowers: [for (final item in json['lowers'] as List) ScoreReason.of(item)], industrial: [for (final item in json['industrial'] as List) item as String], basis: ScoreBasis.of(json['basis']), raisedBy: [for (final item in json['raisedBy'] as List) item as String], loweredBy: [for (final item in json['loweredBy'] as List) item as String], leftOut: [for (final item in json['leftOut'] as List) item as String]);
  final int value;
  final List<ScoreReason> raises;
  final List<ScoreReason> lowers;
  final List<String> industrial;
  final ScoreBasis basis;
  final List<String> raisedBy;
  final List<String> loweredBy;
  final List<String> leftOut;
  Json toJson() => {'value': value, 'raises': [for (final item in raises) item.wire], 'lowers': [for (final item in lowers) item.wire], 'industrial': industrial, 'basis': basis.wire, 'raisedBy': raisedBy, 'loweredBy': loweredBy, 'leftOut': leftOut};
  DishScore copyWith({int? value, List<ScoreReason>? raises, List<ScoreReason>? lowers, List<String>? industrial, ScoreBasis? basis, List<String>? raisedBy, List<String>? loweredBy, List<String>? leftOut}) => DishScore(value: value ?? this.value, raises: raises ?? this.raises, lowers: lowers ?? this.lowers, industrial: industrial ?? this.industrial, basis: basis ?? this.basis, raisedBy: raisedBy ?? this.raisedBy, loweredBy: loweredBy ?? this.loweredBy, leftOut: leftOut ?? this.leftOut);
}

final class ReadyRecipeList {
  const ReadyRecipeList({required this.items});
  factory ReadyRecipeList.fromJson(Json json) => ReadyRecipeList(items: [for (final item in json['items'] as List) ReadyRecipe.fromJson(item as Json)]);
  final List<ReadyRecipe> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ReadyRecipeList copyWith({List<ReadyRecipe>? items}) => ReadyRecipeList(items: items ?? this.items);
}

final class ReadyRecipe {
  const ReadyRecipe({required this.id, required this.name, required this.minutes, required this.servings, required this.meals, required this.meatless, required this.ingredients, required this.portionG, required this.kcal, required this.proteinG, required this.fatG, required this.carbsG, required this.score});
  factory ReadyRecipe.fromJson(Json json) => ReadyRecipe(id: json['id'] as String, name: json['name'] as String, minutes: (json['minutes'] as num).toInt(), servings: (json['servings'] as num).toInt(), meals: [for (final item in json['meals'] as List) MealSlot.of(item)], meatless: json['meatless'] as bool, ingredients: [for (final item in json['ingredients'] as List) item as String], portionG: (json['portionG'] as num).toDouble(), kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), fatG: (json['fatG'] as num).toDouble(), carbsG: (json['carbsG'] as num).toDouble(), score: json['score'] == null ? null : DishScore.fromJson(json['score'] as Json));
  final String id;
  final String name;
  final int minutes;
  final int servings;
  final List<MealSlot> meals;
  final bool meatless;
  final List<String> ingredients;
  final double portionG;
  final double kcal;
  final double proteinG;
  final double fatG;
  final double carbsG;
  final DishScore? score;
  Json toJson() => {'id': id, 'name': name, 'minutes': minutes, 'servings': servings, 'meals': [for (final item in meals) item.wire], 'meatless': meatless, 'ingredients': ingredients, 'portionG': _number(portionG), 'kcal': _number(kcal), 'proteinG': _number(proteinG), 'fatG': _number(fatG), 'carbsG': _number(carbsG), 'score': score == null ? null : score!.toJson()};
  ReadyRecipe copyWith({String? id, String? name, int? minutes, int? servings, List<MealSlot>? meals, bool? meatless, List<String>? ingredients, double? portionG, double? kcal, double? proteinG, double? fatG, double? carbsG, Object? score = _keep}) => ReadyRecipe(id: id ?? this.id, name: name ?? this.name, minutes: minutes ?? this.minutes, servings: servings ?? this.servings, meals: meals ?? this.meals, meatless: meatless ?? this.meatless, ingredients: ingredients ?? this.ingredients, portionG: portionG ?? this.portionG, kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG, score: identical(score, _keep) ? this.score : score as DishScore?);
}

final class RecipeIdeaList {
  const RecipeIdeaList({required this.items});
  factory RecipeIdeaList.fromJson(Json json) => RecipeIdeaList(items: [for (final item in json['items'] as List) RecipeIdea.fromJson(item as Json)]);
  final List<RecipeIdea> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  RecipeIdeaList copyWith({List<RecipeIdea>? items}) => RecipeIdeaList(items: items ?? this.items);
}

final class RecipeIdea {
  const RecipeIdea({required this.name, required this.ingredients, required this.steps, required this.minutes, required this.servings, required this.portion, required this.score});
  factory RecipeIdea.fromJson(Json json) => RecipeIdea(name: json['name'] as String, ingredients: [for (final item in json['ingredients'] as List) RecipeIdeaIngredient.fromJson(item as Json)], steps: [for (final item in json['steps'] as List) RecipeStep.fromJson(item as Json)], minutes: json['minutes'] == null ? null : (json['minutes'] as num).toInt(), servings: (json['servings'] as num).toInt(), portion: ProposedPortion.fromJson(json['portion'] as Json), score: json['score'] == null ? null : DishScore.fromJson(json['score'] as Json));
  final String name;
  final List<RecipeIdeaIngredient> ingredients;
  final List<RecipeStep> steps;
  final int? minutes;
  final int servings;
  final ProposedPortion portion;
  final DishScore? score;
  Json toJson() => {'name': name, 'ingredients': [for (final item in ingredients) item.toJson()], 'steps': [for (final item in steps) item.toJson()], 'minutes': minutes, 'servings': servings, 'portion': portion.toJson(), 'score': score == null ? null : score!.toJson()};
  RecipeIdea copyWith({String? name, List<RecipeIdeaIngredient>? ingredients, List<RecipeStep>? steps, Object? minutes = _keep, int? servings, ProposedPortion? portion, Object? score = _keep}) => RecipeIdea(name: name ?? this.name, ingredients: ingredients ?? this.ingredients, steps: steps ?? this.steps, minutes: identical(minutes, _keep) ? this.minutes : minutes as int?, servings: servings ?? this.servings, portion: portion ?? this.portion, score: identical(score, _keep) ? this.score : score as DishScore?);
}

final class RecipeIdeaIngredient {
  const RecipeIdeaIngredient({required this.foodId, required this.name, required this.grams, required this.measure, required this.category, required this.product});
  factory RecipeIdeaIngredient.fromJson(Json json) => RecipeIdeaIngredient(foodId: json['foodId'] as String, name: json['name'] as String, grams: (json['grams'] as num).toDouble(), measure: json['measure'] == null ? null : KitchenMeasure.fromJson(json['measure'] as Json), category: json['category'] == null ? null : FoodCategory.of(json['category']), product: json['product'] == null ? null : json['product'] as String);
  final String foodId;
  final String name;
  final double grams;
  final KitchenMeasure? measure;
  final FoodCategory? category;
  final String? product;
  Json toJson() => {'foodId': foodId, 'name': name, 'grams': _number(grams), 'measure': measure == null ? null : measure!.toJson(), 'category': category == null ? null : category!.wire, 'product': product};
  RecipeIdeaIngredient copyWith({String? foodId, String? name, double? grams, Object? measure = _keep, Object? category = _keep, Object? product = _keep}) => RecipeIdeaIngredient(foodId: foodId ?? this.foodId, name: name ?? this.name, grams: grams ?? this.grams, measure: identical(measure, _keep) ? this.measure : measure as KitchenMeasure?, category: identical(category, _keep) ? this.category : category as FoodCategory?, product: identical(product, _keep) ? this.product : product as String?);
}

final class ProposedPortion {
  const ProposedPortion({required this.kcal, required this.proteinG, required this.fatG, required this.carbsG});
  factory ProposedPortion.fromJson(Json json) => ProposedPortion(kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), fatG: (json['fatG'] as num).toDouble(), carbsG: (json['carbsG'] as num).toDouble());
  final double kcal;
  final double proteinG;
  final double fatG;
  final double carbsG;
  Json toJson() => {'kcal': _number(kcal), 'proteinG': _number(proteinG), 'fatG': _number(fatG), 'carbsG': _number(carbsG)};
  ProposedPortion copyWith({double? kcal, double? proteinG, double? fatG, double? carbsG}) => ProposedPortion(kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG);
}

final class RecipeIdeasInput {
  const RecipeIdeasInput({required this.products, required this.servings, required this.without});
  factory RecipeIdeasInput.fromJson(Json json) => RecipeIdeasInput(products: [for (final item in json['products'] as List) PickedProduct.fromJson(item as Json)], servings: (json['servings'] as num).toInt(), without: [for (final item in json['without'] as List) item as String]);
  final List<PickedProduct> products;
  final int servings;
  final List<String> without;
  Json toJson() => {'products': [for (final item in products) item.toJson()], 'servings': servings, 'without': without};
  RecipeIdeasInput copyWith({List<PickedProduct>? products, int? servings, List<String>? without}) => RecipeIdeasInput(products: products ?? this.products, servings: servings ?? this.servings, without: without ?? this.without);
}

final class PickedProduct {
  const PickedProduct({required this.name, required this.foodId});
  factory PickedProduct.fromJson(Json json) => PickedProduct(name: json['name'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String);
  final String name;
  final String? foodId;
  Json toJson() => {'name': name, 'foodId': foodId};
  PickedProduct copyWith({String? name, Object? foodId = _keep}) => PickedProduct(name: name ?? this.name, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?);
}

final class DishScored {
  const DishScored({required this.score});
  factory DishScored.fromJson(Json json) => DishScored(score: json['score'] == null ? null : DishScore.fromJson(json['score'] as Json));
  final DishScore? score;
  Json toJson() => {'score': score == null ? null : score!.toJson()};
  DishScored copyWith({Object? score = _keep}) => DishScored(score: identical(score, _keep) ? this.score : score as DishScore?);
}

final class DishToScore {
  const DishToScore({required this.ingredients});
  factory DishToScore.fromJson(Json json) => DishToScore(ingredients: [for (final item in json['ingredients'] as List) DishToScoreLine.fromJson(item as Json)]);
  final List<DishToScoreLine> ingredients;
  Json toJson() => {'ingredients': [for (final item in ingredients) item.toJson()]};
  DishToScore copyWith({List<DishToScoreLine>? ingredients}) => DishToScore(ingredients: ingredients ?? this.ingredients);
}

final class DishToScoreLine {
  const DishToScoreLine({required this.foodId, required this.grams});
  factory DishToScoreLine.fromJson(Json json) => DishToScoreLine(foodId: json['foodId'] as String, grams: (json['grams'] as num).toDouble());
  final String foodId;
  final double grams;
  Json toJson() => {'foodId': foodId, 'grams': _number(grams)};
  DishToScoreLine copyWith({String? foodId, double? grams}) => DishToScoreLine(foodId: foodId ?? this.foodId, grams: grams ?? this.grams);
}

final class RecipeInput {
  const RecipeInput({required this.name, required this.ingredients, required this.steps, required this.minutes, required this.cookedG, required this.servings, this.pictureId});
  factory RecipeInput.fromJson(Json json) => RecipeInput(name: json['name'] as String, ingredients: [for (final item in json['ingredients'] as List) RecipeIngredientInput.fromJson(item as Json)], steps: [for (final item in json['steps'] as List) RecipeStep.fromJson(item as Json)], minutes: json['minutes'] == null ? null : (json['minutes'] as num).toInt(), cookedG: json['cookedG'] == null ? null : (json['cookedG'] as num).toDouble(), servings: (json['servings'] as num).toInt(), pictureId: json['pictureId'] == null ? null : json['pictureId'] as String);
  final String name;
  final List<RecipeIngredientInput> ingredients;
  final List<RecipeStep> steps;
  final int? minutes;
  final double? cookedG;
  final int servings;
  final String? pictureId;
  Json toJson() => {'name': name, 'ingredients': [for (final item in ingredients) item.toJson()], 'steps': [for (final item in steps) item.toJson()], 'minutes': minutes, 'cookedG': cookedG == null ? null : _number(cookedG!), 'servings': servings, if (pictureId != null) 'pictureId': pictureId};
  RecipeInput copyWith({String? name, List<RecipeIngredientInput>? ingredients, List<RecipeStep>? steps, Object? minutes = _keep, Object? cookedG = _keep, int? servings, Object? pictureId = _keep}) => RecipeInput(name: name ?? this.name, ingredients: ingredients ?? this.ingredients, steps: steps ?? this.steps, minutes: identical(minutes, _keep) ? this.minutes : minutes as int?, cookedG: identical(cookedG, _keep) ? this.cookedG : (cookedG as num?)?.toDouble(), servings: servings ?? this.servings, pictureId: identical(pictureId, _keep) ? this.pictureId : pictureId as String?);
}

final class RecipeIngredientInput {
  const RecipeIngredientInput({required this.foodId, required this.grams, required this.measure});
  factory RecipeIngredientInput.fromJson(Json json) => RecipeIngredientInput(foodId: json['foodId'] as String, grams: (json['grams'] as num).toDouble(), measure: json['measure'] == null ? null : KitchenMeasure.fromJson(json['measure'] as Json));
  final String foodId;
  final double grams;
  final KitchenMeasure? measure;
  Json toJson() => {'foodId': foodId, 'grams': _number(grams), 'measure': measure == null ? null : measure!.toJson()};
  RecipeIngredientInput copyWith({String? foodId, double? grams, Object? measure = _keep}) => RecipeIngredientInput(foodId: foodId ?? this.foodId, grams: grams ?? this.grams, measure: identical(measure, _keep) ? this.measure : measure as KitchenMeasure?);
}

final class Expenditure {
  const Expenditure({required this.kcal, required this.diaryDays, required this.weighings, required this.eatenKcal, required this.perWeekKg});
  factory Expenditure.fromJson(Json json) => Expenditure(kcal: json['kcal'] == null ? null : (json['kcal'] as num).toDouble(), diaryDays: (json['diaryDays'] as num).toInt(), weighings: (json['weighings'] as num).toInt(), eatenKcal: json['eatenKcal'] == null ? null : (json['eatenKcal'] as num).toDouble(), perWeekKg: json['perWeekKg'] == null ? null : (json['perWeekKg'] as num).toDouble());
  final double? kcal;
  final int diaryDays;
  final int weighings;
  final double? eatenKcal;
  final double? perWeekKg;
  Json toJson() => {'kcal': kcal == null ? null : _number(kcal!), 'diaryDays': diaryDays, 'weighings': weighings, 'eatenKcal': eatenKcal == null ? null : _number(eatenKcal!), 'perWeekKg': perWeekKg == null ? null : _number(perWeekKg!)};
  Expenditure copyWith({Object? kcal = _keep, int? diaryDays, int? weighings, Object? eatenKcal = _keep, Object? perWeekKg = _keep}) => Expenditure(kcal: identical(kcal, _keep) ? this.kcal : (kcal as num?)?.toDouble(), diaryDays: diaryDays ?? this.diaryDays, weighings: weighings ?? this.weighings, eatenKcal: identical(eatenKcal, _keep) ? this.eatenKcal : (eatenKcal as num?)?.toDouble(), perWeekKg: identical(perWeekKg, _keep) ? this.perWeekKg : (perWeekKg as num?)?.toDouble());
}

final class DiaryEntrySaved {
  const DiaryEntrySaved({required this.entry, required this.day, required this.xpGained, required this.progress});
  factory DiaryEntrySaved.fromJson(Json json) => DiaryEntrySaved(entry: DiaryEntry.fromJson(json['entry'] as Json), day: NutritionDay.fromJson(json['day'] as Json), xpGained: (json['xpGained'] as num).toInt(), progress: Progress.fromJson(json['progress'] as Json));
  final DiaryEntry entry;
  final NutritionDay day;
  final int xpGained;
  final Progress progress;
  Json toJson() => {'entry': entry.toJson(), 'day': day.toJson(), 'xpGained': xpGained, 'progress': progress.toJson()};
  DiaryEntrySaved copyWith({DiaryEntry? entry, NutritionDay? day, int? xpGained, Progress? progress}) => DiaryEntrySaved(entry: entry ?? this.entry, day: day ?? this.day, xpGained: xpGained ?? this.xpGained, progress: progress ?? this.progress);
}

final class DiaryEntryInputFood extends DiaryEntryInput {
  const DiaryEntryInputFood({required this.date, required this.meal, required this.foodId, required this.grams});
  factory DiaryEntryInputFood.fromJson(Json json) => DiaryEntryInputFood(date: json['date'] as String, meal: MealSlot.of(json['meal']), foodId: json['foodId'] as String, grams: (json['grams'] as num).toDouble());
  final String date;
  final MealSlot meal;
  final String foodId;
  final double grams;
  @override
  Json toJson() => {'kind': 'food', 'date': date, 'meal': meal.wire, 'foodId': foodId, 'grams': _number(grams)};
  DiaryEntryInputFood copyWith({String? date, MealSlot? meal, String? foodId, double? grams}) => DiaryEntryInputFood(date: date ?? this.date, meal: meal ?? this.meal, foodId: foodId ?? this.foodId, grams: grams ?? this.grams);
}

final class DiaryEntryInputQuick extends DiaryEntryInput {
  const DiaryEntryInputQuick({required this.date, required this.meal, required this.name, required this.kcal, required this.proteinG, required this.fatG, required this.carbsG});
  factory DiaryEntryInputQuick.fromJson(Json json) => DiaryEntryInputQuick(date: json['date'] as String, meal: MealSlot.of(json['meal']), name: json['name'] as String, kcal: (json['kcal'] as num).toDouble(), proteinG: json['proteinG'] == null ? null : (json['proteinG'] as num).toDouble(), fatG: json['fatG'] == null ? null : (json['fatG'] as num).toDouble(), carbsG: json['carbsG'] == null ? null : (json['carbsG'] as num).toDouble());
  final String date;
  final MealSlot meal;
  final String name;
  final double kcal;
  final double? proteinG;
  final double? fatG;
  final double? carbsG;
  @override
  Json toJson() => {'kind': 'quick', 'date': date, 'meal': meal.wire, 'name': name, 'kcal': _number(kcal), 'proteinG': proteinG == null ? null : _number(proteinG!), 'fatG': fatG == null ? null : _number(fatG!), 'carbsG': carbsG == null ? null : _number(carbsG!)};
  DiaryEntryInputQuick copyWith({String? date, MealSlot? meal, String? name, double? kcal, Object? proteinG = _keep, Object? fatG = _keep, Object? carbsG = _keep}) => DiaryEntryInputQuick(date: date ?? this.date, meal: meal ?? this.meal, name: name ?? this.name, kcal: kcal ?? this.kcal, proteinG: identical(proteinG, _keep) ? this.proteinG : (proteinG as num?)?.toDouble(), fatG: identical(fatG, _keep) ? this.fatG : (fatG as num?)?.toDouble(), carbsG: identical(carbsG, _keep) ? this.carbsG : (carbsG as num?)?.toDouble());
}

final class NutritionTargetsState {
  const NutritionTargetsState({required this.targets});
  factory NutritionTargetsState.fromJson(Json json) => NutritionTargetsState(targets: json['targets'] == null ? null : NutritionTargets.fromJson(json['targets'] as Json));
  final NutritionTargets? targets;
  Json toJson() => {'targets': targets == null ? null : targets!.toJson()};
  NutritionTargetsState copyWith({Object? targets = _keep}) => NutritionTargetsState(targets: identical(targets, _keep) ? this.targets : targets as NutritionTargets?);
}

final class NutritionTargetsInput {
  const NutritionTargetsInput({required this.kcal, required this.proteinG, required this.fatG, required this.carbsG, required this.fiberG, required this.method, required this.effectiveFrom});
  factory NutritionTargetsInput.fromJson(Json json) => NutritionTargetsInput(kcal: (json['kcal'] as num).toInt(), proteinG: (json['proteinG'] as num).toInt(), fatG: (json['fatG'] as num).toInt(), carbsG: (json['carbsG'] as num).toInt(), fiberG: (json['fiberG'] as num).toInt(), method: json['method'] == null ? null : TargetMethod.fromJson(json['method'] as Json), effectiveFrom: json['effectiveFrom'] as String);
  final int kcal;
  final int proteinG;
  final int fatG;
  final int carbsG;
  final int fiberG;
  final TargetMethod? method;
  final String effectiveFrom;
  Json toJson() => {'kcal': kcal, 'proteinG': proteinG, 'fatG': fatG, 'carbsG': carbsG, 'fiberG': fiberG, 'method': method == null ? null : method!.toJson(), 'effectiveFrom': effectiveFrom};
  NutritionTargetsInput copyWith({int? kcal, int? proteinG, int? fatG, int? carbsG, int? fiberG, Object? method = _keep, String? effectiveFrom}) => NutritionTargetsInput(kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG, fiberG: fiberG ?? this.fiberG, method: identical(method, _keep) ? this.method : method as TargetMethod?, effectiveFrom: effectiveFrom ?? this.effectiveFrom);
}

final class MealPlanList {
  const MealPlanList({required this.items});
  factory MealPlanList.fromJson(Json json) => MealPlanList(items: [for (final item in json['items'] as List) MealPlan.fromJson(item as Json)]);
  final List<MealPlan> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  MealPlanList copyWith({List<MealPlan>? items}) => MealPlanList(items: items ?? this.items);
}

final class MealPlan {
  const MealPlan({required this.id, required this.rev, required this.name, required this.days, required this.score, required this.updatedAt});
  factory MealPlan.fromJson(Json json) => MealPlan(id: json['id'] as String, rev: (json['rev'] as num).toInt(), name: json['name'] as String, days: [for (final item in json['days'] as List) MealPlanDay.fromJson(item as Json)], score: json['score'] == null ? null : PlanScore.fromJson(json['score'] as Json), updatedAt: json['updatedAt'] as String);
  final String id;
  final int rev;
  final String name;
  final List<MealPlanDay> days;
  final PlanScore? score;
  final String updatedAt;
  Json toJson() => {'id': id, 'rev': rev, 'name': name, 'days': [for (final item in days) item.toJson()], 'score': score == null ? null : score!.toJson(), 'updatedAt': updatedAt};
  MealPlan copyWith({String? id, int? rev, String? name, List<MealPlanDay>? days, Object? score = _keep, String? updatedAt}) => MealPlan(id: id ?? this.id, rev: rev ?? this.rev, name: name ?? this.name, days: days ?? this.days, score: identical(score, _keep) ? this.score : score as PlanScore?, updatedAt: updatedAt ?? this.updatedAt);
}

final class MealPlanDay {
  const MealPlanDay({required this.id, required this.items});
  factory MealPlanDay.fromJson(Json json) => MealPlanDay(id: json['id'] as String, items: [for (final item in json['items'] as List) MealPlanItem.fromJson(item as Json)]);
  final String id;
  final List<MealPlanItem> items;
  Json toJson() => {'id': id, 'items': [for (final item in items) item.toJson()]};
  MealPlanDay copyWith({String? id, List<MealPlanItem>? items}) => MealPlanDay(id: id ?? this.id, items: items ?? this.items);
}

final class MealPlanItem {
  const MealPlanItem({required this.id, required this.meal, required this.foodId, required this.name, required this.portions, required this.grams, required this.macros});
  factory MealPlanItem.fromJson(Json json) => MealPlanItem(id: json['id'] as String, meal: MealSlot.of(json['meal']), foodId: json['foodId'] as String, name: json['name'] as String, portions: json['portions'] == null ? null : (json['portions'] as num).toDouble(), grams: (json['grams'] as num).toDouble(), macros: Macros.fromJson(json['macros'] as Json));
  final String id;
  final MealSlot meal;
  final String foodId;
  final String name;
  final double? portions;
  final double grams;
  final Macros macros;
  Json toJson() => {'id': id, 'meal': meal.wire, 'foodId': foodId, 'name': name, 'portions': portions == null ? null : _number(portions!), 'grams': _number(grams), 'macros': macros.toJson()};
  MealPlanItem copyWith({String? id, MealSlot? meal, String? foodId, String? name, Object? portions = _keep, double? grams, Macros? macros}) => MealPlanItem(id: id ?? this.id, meal: meal ?? this.meal, foodId: foodId ?? this.foodId, name: name ?? this.name, portions: identical(portions, _keep) ? this.portions : (portions as num?)?.toDouble(), grams: grams ?? this.grams, macros: macros ?? this.macros);
}

final class PlanScore {
  const PlanScore({required this.value, required this.raisedBy, required this.loweredBy, required this.leftOut, required this.estimated});
  factory PlanScore.fromJson(Json json) => PlanScore(value: (json['value'] as num).toInt(), raisedBy: [for (final item in json['raisedBy'] as List) item as String], loweredBy: [for (final item in json['loweredBy'] as List) item as String], leftOut: [for (final item in json['leftOut'] as List) item as String], estimated: json['estimated'] as bool);
  final int value;
  final List<String> raisedBy;
  final List<String> loweredBy;
  final List<String> leftOut;
  final bool estimated;
  Json toJson() => {'value': value, 'raisedBy': raisedBy, 'loweredBy': loweredBy, 'leftOut': leftOut, 'estimated': estimated};
  PlanScore copyWith({int? value, List<String>? raisedBy, List<String>? loweredBy, List<String>? leftOut, bool? estimated}) => PlanScore(value: value ?? this.value, raisedBy: raisedBy ?? this.raisedBy, loweredBy: loweredBy ?? this.loweredBy, leftOut: leftOut ?? this.leftOut, estimated: estimated ?? this.estimated);
}

final class MealPlanRating {
  const MealPlanRating({required this.score, required this.days, required this.targets, required this.nutrients});
  factory MealPlanRating.fromJson(Json json) => MealPlanRating(score: json['score'] == null ? null : PlanScore.fromJson(json['score'] as Json), days: [for (final item in json['days'] as List) MealPlanDayRating.fromJson(item as Json)], targets: json['targets'] == null ? null : NutritionTargets.fromJson(json['targets'] as Json), nutrients: json['nutrients'] == null ? null : PlanNutrients.fromJson(json['nutrients'] as Json));
  final PlanScore? score;
  final List<MealPlanDayRating> days;
  final NutritionTargets? targets;
  final PlanNutrients? nutrients;
  Json toJson() => {'score': score == null ? null : score!.toJson(), 'days': [for (final item in days) item.toJson()], 'targets': targets == null ? null : targets!.toJson(), 'nutrients': nutrients == null ? null : nutrients!.toJson()};
  MealPlanRating copyWith({Object? score = _keep, List<MealPlanDayRating>? days, Object? targets = _keep, Object? nutrients = _keep}) => MealPlanRating(score: identical(score, _keep) ? this.score : score as PlanScore?, days: days ?? this.days, targets: identical(targets, _keep) ? this.targets : targets as NutritionTargets?, nutrients: identical(nutrients, _keep) ? this.nutrients : nutrients as PlanNutrients?);
}

final class MealPlanDayRating {
  const MealPlanDayRating({required this.id, required this.totals, required this.score});
  factory MealPlanDayRating.fromJson(Json json) => MealPlanDayRating(id: json['id'] as String, totals: Macros.fromJson(json['totals'] as Json), score: json['score'] == null ? null : PlanScore.fromJson(json['score'] as Json));
  final String id;
  final Macros totals;
  final PlanScore? score;
  Json toJson() => {'id': id, 'totals': totals.toJson(), 'score': score == null ? null : score!.toJson()};
  MealPlanDayRating copyWith({String? id, Macros? totals, Object? score = _keep}) => MealPlanDayRating(id: id ?? this.id, totals: totals ?? this.totals, score: identical(score, _keep) ? this.score : score as PlanScore?);
}

final class PlanNutrients {
  const PlanNutrients({required this.low, required this.enough, required this.unknown, required this.leftOut});
  factory PlanNutrients.fromJson(Json json) => PlanNutrients(low: [for (final item in json['low'] as List) PlanLowNutrient.fromJson(item as Json)], enough: (json['enough'] as num).toInt(), unknown: [for (final item in json['unknown'] as List) ReferenceKey.of(item)], leftOut: [for (final item in json['leftOut'] as List) item as String]);
  final List<PlanLowNutrient> low;
  final int enough;
  final List<ReferenceKey> unknown;
  final List<String> leftOut;
  Json toJson() => {'low': [for (final item in low) item.toJson()], 'enough': enough, 'unknown': [for (final item in unknown) item.wire], 'leftOut': leftOut};
  PlanNutrients copyWith({List<PlanLowNutrient>? low, int? enough, List<ReferenceKey>? unknown, List<String>? leftOut}) => PlanNutrients(low: low ?? this.low, enough: enough ?? this.enough, unknown: unknown ?? this.unknown, leftOut: leftOut ?? this.leftOut);
}

final class PlanLowNutrient {
  const PlanLowNutrient({required this.key, required this.amount, required this.reference, required this.richIn});
  factory PlanLowNutrient.fromJson(Json json) => PlanLowNutrient(key: ReferenceKey.of(json['key']), amount: (json['amount'] as num).toDouble(), reference: (json['reference'] as num).toDouble(), richIn: [for (final item in json['richIn'] as List) PlanRichFood.fromJson(item as Json)]);
  final ReferenceKey key;
  final double amount;
  final double reference;
  final List<PlanRichFood> richIn;
  Json toJson() => {'key': key.wire, 'amount': _number(amount), 'reference': _number(reference), 'richIn': [for (final item in richIn) item.toJson()]};
  PlanLowNutrient copyWith({ReferenceKey? key, double? amount, double? reference, List<PlanRichFood>? richIn}) => PlanLowNutrient(key: key ?? this.key, amount: amount ?? this.amount, reference: reference ?? this.reference, richIn: richIn ?? this.richIn);
}

final class PlanRichFood {
  const PlanRichFood({required this.name, required this.grams, required this.amount});
  factory PlanRichFood.fromJson(Json json) => PlanRichFood(name: json['name'] as String, grams: (json['grams'] as num).toDouble(), amount: (json['amount'] as num).toDouble());
  final String name;
  final double grams;
  final double amount;
  Json toJson() => {'name': name, 'grams': _number(grams), 'amount': _number(amount)};
  PlanRichFood copyWith({String? name, double? grams, double? amount}) => PlanRichFood(name: name ?? this.name, grams: grams ?? this.grams, amount: amount ?? this.amount);
}

final class MealPlanDays {
  const MealPlanDays({required this.date, required this.days});
  factory MealPlanDays.fromJson(Json json) => MealPlanDays(date: json['date'] as String, days: [for (final item in json['days'] as List) MealPlanDayInput.fromJson(item as Json)]);
  final String date;
  final List<MealPlanDayInput> days;
  Json toJson() => {'date': date, 'days': [for (final item in days) item.toJson()]};
  MealPlanDays copyWith({String? date, List<MealPlanDayInput>? days}) => MealPlanDays(date: date ?? this.date, days: days ?? this.days);
}

final class MealPlanDayInput {
  const MealPlanDayInput({required this.id, required this.items});
  factory MealPlanDayInput.fromJson(Json json) => MealPlanDayInput(id: json['id'] as String, items: [for (final item in json['items'] as List) MealPlanItemInput.fromJson(item as Json)]);
  final String id;
  final List<MealPlanItemInput> items;
  Json toJson() => {'id': id, 'items': [for (final item in items) item.toJson()]};
  MealPlanDayInput copyWith({String? id, List<MealPlanItemInput>? items}) => MealPlanDayInput(id: id ?? this.id, items: items ?? this.items);
}

final class MealPlanItemInput {
  const MealPlanItemInput({required this.id, required this.meal, required this.foodId, required this.portions, required this.grams});
  factory MealPlanItemInput.fromJson(Json json) => MealPlanItemInput(id: json['id'] as String, meal: MealSlot.of(json['meal']), foodId: json['foodId'] as String, portions: json['portions'] == null ? null : (json['portions'] as num).toDouble(), grams: json['grams'] == null ? null : (json['grams'] as num).toDouble());
  final String id;
  final MealSlot meal;
  final String foodId;
  final double? portions;
  final double? grams;
  Json toJson() => {'id': id, 'meal': meal.wire, 'foodId': foodId, 'portions': portions == null ? null : _number(portions!), 'grams': grams == null ? null : _number(grams!)};
  MealPlanItemInput copyWith({String? id, MealSlot? meal, String? foodId, Object? portions = _keep, Object? grams = _keep}) => MealPlanItemInput(id: id ?? this.id, meal: meal ?? this.meal, foodId: foodId ?? this.foodId, portions: identical(portions, _keep) ? this.portions : (portions as num?)?.toDouble(), grams: identical(grams, _keep) ? this.grams : (grams as num?)?.toDouble());
}

final class MealPlanProposal {
  const MealPlanProposal({required this.days, required this.kcal, required this.ownTargets});
  factory MealPlanProposal.fromJson(Json json) => MealPlanProposal(days: [for (final item in json['days'] as List) MealPlanDay.fromJson(item as Json)], kcal: (json['kcal'] as num).toDouble(), ownTargets: json['ownTargets'] as bool);
  final List<MealPlanDay> days;
  final double kcal;
  final bool ownTargets;
  Json toJson() => {'days': [for (final item in days) item.toJson()], 'kcal': _number(kcal), 'ownTargets': ownTargets};
  MealPlanProposal copyWith({List<MealPlanDay>? days, double? kcal, bool? ownTargets}) => MealPlanProposal(days: days ?? this.days, kcal: kcal ?? this.kcal, ownTargets: ownTargets ?? this.ownTargets);
}

final class MealPlanProposalInput {
  const MealPlanProposalInput({required this.date, required this.days, required this.meatless, required this.seed});
  factory MealPlanProposalInput.fromJson(Json json) => MealPlanProposalInput(date: json['date'] as String, days: [for (final item in json['days'] as List) MealPlanDayInput.fromJson(item as Json)], meatless: json['meatless'] as bool, seed: (json['seed'] as num).toInt());
  final String date;
  final List<MealPlanDayInput> days;
  final bool meatless;
  final int seed;
  Json toJson() => {'date': date, 'days': [for (final item in days) item.toJson()], 'meatless': meatless, 'seed': seed};
  MealPlanProposalInput copyWith({String? date, List<MealPlanDayInput>? days, bool? meatless, int? seed}) => MealPlanProposalInput(date: date ?? this.date, days: days ?? this.days, meatless: meatless ?? this.meatless, seed: seed ?? this.seed);
}

final class MealPlanIngredients {
  const MealPlanIngredients({required this.days});
  factory MealPlanIngredients.fromJson(Json json) => MealPlanIngredients(days: [for (final item in json['days'] as List) PlanDayIngredients.fromJson(item as Json)]);
  final List<PlanDayIngredients> days;
  Json toJson() => {'days': [for (final item in days) item.toJson()]};
  MealPlanIngredients copyWith({List<PlanDayIngredients>? days}) => MealPlanIngredients(days: days ?? this.days);
}

final class PlanDayIngredients {
  const PlanDayIngredients({required this.id, required this.lines});
  factory PlanDayIngredients.fromJson(Json json) => PlanDayIngredients(id: json['id'] as String, lines: [for (final item in json['lines'] as List) PlanIngredient.fromJson(item as Json)]);
  final String id;
  final List<PlanIngredient> lines;
  Json toJson() => {'id': id, 'lines': [for (final item in lines) item.toJson()]};
  PlanDayIngredients copyWith({String? id, List<PlanIngredient>? lines}) => PlanDayIngredients(id: id ?? this.id, lines: lines ?? this.lines);
}

final class PlanIngredient {
  const PlanIngredient({required this.foodId, required this.name, required this.category, required this.grams, required this.measure, required this.factor});
  factory PlanIngredient.fromJson(Json json) => PlanIngredient(foodId: json['foodId'] as String, name: json['name'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), grams: (json['grams'] as num).toDouble(), measure: json['measure'] == null ? null : KitchenMeasure.fromJson(json['measure'] as Json), factor: (json['factor'] as num).toDouble());
  final String foodId;
  final String name;
  final FoodCategory? category;
  final double grams;
  final KitchenMeasure? measure;
  final double factor;
  Json toJson() => {'foodId': foodId, 'name': name, 'category': category == null ? null : category!.wire, 'grams': _number(grams), 'measure': measure == null ? null : measure!.toJson(), 'factor': _number(factor)};
  PlanIngredient copyWith({String? foodId, String? name, Object? category = _keep, double? grams, Object? measure = _keep, double? factor}) => PlanIngredient(foodId: foodId ?? this.foodId, name: name ?? this.name, category: identical(category, _keep) ? this.category : category as FoodCategory?, grams: grams ?? this.grams, measure: identical(measure, _keep) ? this.measure : measure as KitchenMeasure?, factor: factor ?? this.factor);
}

final class MealPlanInput {
  const MealPlanInput({required this.rev, required this.name, required this.days});
  factory MealPlanInput.fromJson(Json json) => MealPlanInput(rev: (json['rev'] as num).toInt(), name: json['name'] as String, days: [for (final item in json['days'] as List) MealPlanDayInput.fromJson(item as Json)]);
  final int rev;
  final String name;
  final List<MealPlanDayInput> days;
  Json toJson() => {'rev': rev, 'name': name, 'days': [for (final item in days) item.toJson()]};
  MealPlanInput copyWith({int? rev, String? name, List<MealPlanDayInput>? days}) => MealPlanInput(rev: rev ?? this.rev, name: name ?? this.name, days: days ?? this.days);
}

final class Shopping {
  const Shopping({required this.lists, required this.items});
  factory Shopping.fromJson(Json json) => Shopping(lists: [for (final item in json['lists'] as List) NamedList.fromJson(item as Json)], items: [for (final item in json['items'] as List) ShoppingItem.fromJson(item as Json)]);
  final List<NamedList> lists;
  final List<ShoppingItem> items;
  Json toJson() => {'lists': [for (final item in lists) item.toJson()], 'items': [for (final item in items) item.toJson()]};
  Shopping copyWith({List<NamedList>? lists, List<ShoppingItem>? items}) => Shopping(lists: lists ?? this.lists, items: items ?? this.items);
}

final class NamedList {
  const NamedList({required this.id, required this.name, required this.createdAt, required this.updatedAt});
  factory NamedList.fromJson(Json json) => NamedList(id: json['id'] as String, name: json['name'] as String, createdAt: json['createdAt'] as String, updatedAt: json['updatedAt'] as String);
  final String id;
  final String name;
  final String createdAt;
  final String updatedAt;
  Json toJson() => {'id': id, 'name': name, 'createdAt': createdAt, 'updatedAt': updatedAt};
  NamedList copyWith({String? id, String? name, String? createdAt, String? updatedAt}) => NamedList(id: id ?? this.id, name: name ?? this.name, createdAt: createdAt ?? this.createdAt, updatedAt: updatedAt ?? this.updatedAt);
}

final class ShoppingItem {
  const ShoppingItem({required this.id, required this.listId, required this.name, required this.foodId, required this.category, required this.grams, required this.measure, required this.done, required this.createdAt, required this.updatedAt});
  factory ShoppingItem.fromJson(Json json) => ShoppingItem(id: json['id'] as String, listId: json['listId'] == null ? null : json['listId'] as String, name: json['name'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), grams: json['grams'] == null ? null : (json['grams'] as num).toDouble(), measure: json['measure'] == null ? null : KitchenMeasure.fromJson(json['measure'] as Json), done: json['done'] as bool, createdAt: json['createdAt'] as String, updatedAt: json['updatedAt'] as String);
  final String id;
  final String? listId;
  final String name;
  final String? foodId;
  final FoodCategory? category;
  final double? grams;
  final KitchenMeasure? measure;
  final bool done;
  final String createdAt;
  final String updatedAt;
  Json toJson() => {'id': id, 'listId': listId, 'name': name, 'foodId': foodId, 'category': category == null ? null : category!.wire, 'grams': grams == null ? null : _number(grams!), 'measure': measure == null ? null : measure!.toJson(), 'done': done, 'createdAt': createdAt, 'updatedAt': updatedAt};
  ShoppingItem copyWith({String? id, Object? listId = _keep, String? name, Object? foodId = _keep, Object? category = _keep, Object? grams = _keep, Object? measure = _keep, bool? done, String? createdAt, String? updatedAt}) => ShoppingItem(id: id ?? this.id, listId: identical(listId, _keep) ? this.listId : listId as String?, name: name ?? this.name, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, category: identical(category, _keep) ? this.category : category as FoodCategory?, grams: identical(grams, _keep) ? this.grams : (grams as num?)?.toDouble(), measure: identical(measure, _keep) ? this.measure : measure as KitchenMeasure?, done: done ?? this.done, createdAt: createdAt ?? this.createdAt, updatedAt: updatedAt ?? this.updatedAt);
}

final class NamedListInput {
  const NamedListInput({required this.name});
  factory NamedListInput.fromJson(Json json) => NamedListInput(name: json['name'] as String);
  final String name;
  Json toJson() => {'name': name};
  NamedListInput copyWith({String? name}) => NamedListInput(name: name ?? this.name);
}

final class ShoppingList {
  const ShoppingList({required this.items});
  factory ShoppingList.fromJson(Json json) => ShoppingList(items: [for (final item in json['items'] as List) ShoppingItem.fromJson(item as Json)]);
  final List<ShoppingItem> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ShoppingList copyWith({List<ShoppingItem>? items}) => ShoppingList(items: items ?? this.items);
}

final class ShoppingItemInput {
  const ShoppingItemInput({required this.name, required this.foodId, required this.category, required this.grams, required this.measure, required this.done, this.listId});
  factory ShoppingItemInput.fromJson(Json json) => ShoppingItemInput(name: json['name'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), grams: json['grams'] == null ? null : (json['grams'] as num).toDouble(), measure: json['measure'] == null ? null : KitchenMeasure.fromJson(json['measure'] as Json), done: json['done'] as bool, listId: json['listId'] == null ? null : json['listId'] as String);
  final String name;
  final String? foodId;
  final FoodCategory? category;
  final double? grams;
  final KitchenMeasure? measure;
  final bool done;
  final String? listId;
  Json toJson() => {'name': name, 'foodId': foodId, 'category': category == null ? null : category!.wire, 'grams': grams == null ? null : _number(grams!), 'measure': measure == null ? null : measure!.toJson(), 'done': done, if (listId != null) 'listId': listId};
  ShoppingItemInput copyWith({String? name, Object? foodId = _keep, Object? category = _keep, Object? grams = _keep, Object? measure = _keep, bool? done, Object? listId = _keep}) => ShoppingItemInput(name: name ?? this.name, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, category: identical(category, _keep) ? this.category : category as FoodCategory?, grams: identical(grams, _keep) ? this.grams : (grams as num?)?.toDouble(), measure: identical(measure, _keep) ? this.measure : measure as KitchenMeasure?, done: done ?? this.done, listId: identical(listId, _keep) ? this.listId : listId as String?);
}

final class Picture {
  const Picture({required this.id});
  factory Picture.fromJson(Json json) => Picture(id: json['id'] as String);
  final String id;
  Json toJson() => {'id': id};
  Picture copyWith({String? id}) => Picture(id: id ?? this.id);
}

final class PictureInput {
  const PictureInput({required this.image});
  factory PictureInput.fromJson(Json json) => PictureInput(image: json['image'] as String);
  final String image;
  Json toJson() => {'image': image};
  PictureInput copyWith({String? image}) => PictureInput(image: image ?? this.image);
}

final class PlaceList {
  const PlaceList({required this.places});
  factory PlaceList.fromJson(Json json) => PlaceList(places: [for (final item in json['places'] as List) Place.fromJson(item as Json)]);
  final List<Place> places;
  Json toJson() => {'places': [for (final item in places) item.toJson()]};
  PlaceList copyWith({List<Place>? places}) => PlaceList(places: places ?? this.places);
}

final class Place {
  const Place({required this.label, required this.lat, required this.lon});
  factory Place.fromJson(Json json) => Place(label: json['label'] as String, lat: (json['lat'] as num).toDouble(), lon: (json['lon'] as num).toDouble());
  final String label;
  final double lat;
  final double lon;
  Json toJson() => {'label': label, 'lat': _number(lat), 'lon': _number(lon)};
  Place copyWith({String? label, double? lat, double? lon}) => Place(label: label ?? this.label, lat: lat ?? this.lat, lon: lon ?? this.lon);
}

final class PlaceQuery {
  const PlaceQuery({required this.query});
  factory PlaceQuery.fromJson(Json json) => PlaceQuery(query: json['query'] as String);
  final String query;
  Json toJson() => {'query': query};
  PlaceQuery copyWith({String? query}) => PlaceQuery(query: query ?? this.query);
}

final class NearbyShops {
  const NearbyShops({required this.items, required this.asOf});
  factory NearbyShops.fromJson(Json json) => NearbyShops(items: [for (final item in json['items'] as List) NearbyShop.fromJson(item as Json)], asOf: json['asOf'] as String);
  final List<NearbyShop> items;
  final String asOf;
  Json toJson() => {'items': [for (final item in items) item.toJson()], 'asOf': asOf};
  NearbyShops copyWith({List<NearbyShop>? items, String? asOf}) => NearbyShops(items: items ?? this.items, asOf: asOf ?? this.asOf);
}

final class NearbyShop {
  const NearbyShop({required this.sourceId, required this.name, required this.chain, required this.address, required this.lat, required this.lon, required this.openingHours, required this.kind, required this.distanceM});
  factory NearbyShop.fromJson(Json json) => NearbyShop(sourceId: json['sourceId'] as String, name: json['name'] as String, chain: json['chain'] as String, address: json['address'] == null ? null : json['address'] as String, lat: (json['lat'] as num).toDouble(), lon: (json['lon'] as num).toDouble(), openingHours: json['openingHours'] == null ? null : json['openingHours'] as String, kind: ShopKind.of(json['kind']), distanceM: (json['distanceM'] as num).toInt());
  final String sourceId;
  final String name;
  final String chain;
  final String? address;
  final double lat;
  final double lon;
  final String? openingHours;
  final ShopKind kind;
  final int distanceM;
  Json toJson() => {'sourceId': sourceId, 'name': name, 'chain': chain, 'address': address, 'lat': _number(lat), 'lon': _number(lon), 'openingHours': openingHours, 'kind': kind.wire, 'distanceM': distanceM};
  NearbyShop copyWith({String? sourceId, String? name, String? chain, Object? address = _keep, double? lat, double? lon, Object? openingHours = _keep, ShopKind? kind, int? distanceM}) => NearbyShop(sourceId: sourceId ?? this.sourceId, name: name ?? this.name, chain: chain ?? this.chain, address: identical(address, _keep) ? this.address : address as String?, lat: lat ?? this.lat, lon: lon ?? this.lon, openingHours: identical(openingHours, _keep) ? this.openingHours : openingHours as String?, kind: kind ?? this.kind, distanceM: distanceM ?? this.distanceM);
}

final class NearbyQuery {
  const NearbyQuery({required this.lat, required this.lon, required this.radiusM});
  factory NearbyQuery.fromJson(Json json) => NearbyQuery(lat: (json['lat'] as num).toDouble(), lon: (json['lon'] as num).toDouble(), radiusM: (json['radiusM'] as num).toInt());
  final double lat;
  final double lon;
  final int radiusM;
  Json toJson() => {'lat': _number(lat), 'lon': _number(lon), 'radiusM': radiusM};
  NearbyQuery copyWith({double? lat, double? lon, int? radiusM}) => NearbyQuery(lat: lat ?? this.lat, lon: lon ?? this.lon, radiusM: radiusM ?? this.radiusM);
}

final class ShopList {
  const ShopList({required this.items});
  factory ShopList.fromJson(Json json) => ShopList(items: [for (final item in json['items'] as List) Shop.fromJson(item as Json)]);
  final List<Shop> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ShopList copyWith({List<Shop>? items}) => ShopList(items: items ?? this.items);
}

final class Shop {
  const Shop({required this.id, required this.sourceId, required this.name, required this.chain, required this.address, required this.lat, required this.lon, required this.openingHours, required this.createdAt});
  factory Shop.fromJson(Json json) => Shop(id: json['id'] as String, sourceId: json['sourceId'] as String, name: json['name'] as String, chain: json['chain'] as String, address: json['address'] == null ? null : json['address'] as String, lat: (json['lat'] as num).toDouble(), lon: (json['lon'] as num).toDouble(), openingHours: json['openingHours'] == null ? null : json['openingHours'] as String, createdAt: json['createdAt'] as String);
  final String id;
  final String sourceId;
  final String name;
  final String chain;
  final String? address;
  final double lat;
  final double lon;
  final String? openingHours;
  final String createdAt;
  Json toJson() => {'id': id, 'sourceId': sourceId, 'name': name, 'chain': chain, 'address': address, 'lat': _number(lat), 'lon': _number(lon), 'openingHours': openingHours, 'createdAt': createdAt};
  Shop copyWith({String? id, String? sourceId, String? name, String? chain, Object? address = _keep, double? lat, double? lon, Object? openingHours = _keep, String? createdAt}) => Shop(id: id ?? this.id, sourceId: sourceId ?? this.sourceId, name: name ?? this.name, chain: chain ?? this.chain, address: identical(address, _keep) ? this.address : address as String?, lat: lat ?? this.lat, lon: lon ?? this.lon, openingHours: identical(openingHours, _keep) ? this.openingHours : openingHours as String?, createdAt: createdAt ?? this.createdAt);
}

final class ShopInput {
  const ShopInput({required this.sourceId});
  factory ShopInput.fromJson(Json json) => ShopInput(sourceId: json['sourceId'] as String);
  final String sourceId;
  Json toJson() => {'sourceId': sourceId};
  ShopInput copyWith({String? sourceId}) => ShopInput(sourceId: sourceId ?? this.sourceId);
}

final class PriceList {
  const PriceList({required this.items, required this.openPricesAsOf});
  factory PriceList.fromJson(Json json) => PriceList(items: [for (final item in json['items'] as List) Price.fromJson(item as Json)], openPricesAsOf: json['openPricesAsOf'] == null ? null : json['openPricesAsOf'] as String);
  final List<Price> items;
  final String? openPricesAsOf;
  Json toJson() => {'items': [for (final item in items) item.toJson()], 'openPricesAsOf': openPricesAsOf};
  PriceList copyWith({List<Price>? items, Object? openPricesAsOf = _keep}) => PriceList(items: items ?? this.items, openPricesAsOf: identical(openPricesAsOf, _keep) ? this.openPricesAsOf : openPricesAsOf as String?);
}

final class Price {
  const Price({required this.id, required this.chain, required this.name, required this.priceGr, required this.amount, required this.unit, required this.loose, required this.product, required this.foodId, required this.source, required this.seenOn, required this.shopId});
  factory Price.fromJson(Json json) => Price(id: json['id'] as String, chain: json['chain'] as String, name: json['name'] as String, priceGr: (json['priceGr'] as num).toInt(), amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), unit: json['unit'] == null ? null : OfferUnit.of(json['unit']), loose: json['loose'] as bool, product: json['product'] == null ? null : json['product'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String, source: PriceSource.of(json['source']), seenOn: json['seenOn'] as String, shopId: json['shopId'] == null ? null : json['shopId'] as String);
  final String id;
  final String chain;
  final String name;
  final int priceGr;
  final double? amount;
  final OfferUnit? unit;
  final bool loose;
  final String? product;
  final String? foodId;
  final PriceSource source;
  final String seenOn;
  final String? shopId;
  Json toJson() => {'id': id, 'chain': chain, 'name': name, 'priceGr': priceGr, 'amount': amount == null ? null : _number(amount!), 'unit': unit == null ? null : unit!.wire, 'loose': loose, 'product': product, 'foodId': foodId, 'source': source.wire, 'seenOn': seenOn, 'shopId': shopId};
  Price copyWith({String? id, String? chain, String? name, int? priceGr, Object? amount = _keep, Object? unit = _keep, bool? loose, Object? product = _keep, Object? foodId = _keep, PriceSource? source, String? seenOn, Object? shopId = _keep}) => Price(id: id ?? this.id, chain: chain ?? this.chain, name: name ?? this.name, priceGr: priceGr ?? this.priceGr, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), unit: identical(unit, _keep) ? this.unit : unit as OfferUnit?, loose: loose ?? this.loose, product: identical(product, _keep) ? this.product : product as String?, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, source: source ?? this.source, seenOn: seenOn ?? this.seenOn, shopId: identical(shopId, _keep) ? this.shopId : shopId as String?);
}

final class SitePrices {
  const SitePrices({required this.items});
  factory SitePrices.fromJson(Json json) => SitePrices(items: [for (final item in json['items'] as List) SitePrice.fromJson(item as Json)]);
  final List<SitePrice> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  SitePrices copyWith({List<SitePrice>? items}) => SitePrices(items: items ?? this.items);
}

final class SitePrice {
  const SitePrice({required this.id, required this.chain, required this.name, required this.priceGr, required this.amount, required this.unit, required this.loose, required this.product, required this.foodId, required this.source, required this.seenOn, required this.shopId, required this.askedAs});
  factory SitePrice.fromJson(Json json) => SitePrice(id: json['id'] as String, chain: json['chain'] as String, name: json['name'] as String, priceGr: (json['priceGr'] as num).toInt(), amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), unit: json['unit'] == null ? null : OfferUnit.of(json['unit']), loose: json['loose'] as bool, product: json['product'] == null ? null : json['product'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String, source: PriceSource.of(json['source']), seenOn: json['seenOn'] as String, shopId: json['shopId'] == null ? null : json['shopId'] as String, askedAs: json['askedAs'] as String);
  final String id;
  final String chain;
  final String name;
  final int priceGr;
  final double? amount;
  final OfferUnit? unit;
  final bool loose;
  final String? product;
  final String? foodId;
  final PriceSource source;
  final String seenOn;
  final String? shopId;
  final String askedAs;
  Json toJson() => {'id': id, 'chain': chain, 'name': name, 'priceGr': priceGr, 'amount': amount == null ? null : _number(amount!), 'unit': unit == null ? null : unit!.wire, 'loose': loose, 'product': product, 'foodId': foodId, 'source': source.wire, 'seenOn': seenOn, 'shopId': shopId, 'askedAs': askedAs};
  SitePrice copyWith({String? id, String? chain, String? name, int? priceGr, Object? amount = _keep, Object? unit = _keep, bool? loose, Object? product = _keep, Object? foodId = _keep, PriceSource? source, String? seenOn, Object? shopId = _keep, String? askedAs}) => SitePrice(id: id ?? this.id, chain: chain ?? this.chain, name: name ?? this.name, priceGr: priceGr ?? this.priceGr, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), unit: identical(unit, _keep) ? this.unit : unit as OfferUnit?, loose: loose ?? this.loose, product: identical(product, _keep) ? this.product : product as String?, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, source: source ?? this.source, seenOn: seenOn ?? this.seenOn, shopId: identical(shopId, _keep) ? this.shopId : shopId as String?, askedAs: askedAs ?? this.askedAs);
}

final class NamesToPrice {
  const NamesToPrice({required this.date, required this.names});
  factory NamesToPrice.fromJson(Json json) => NamesToPrice(date: json['date'] as String, names: [for (final item in json['names'] as List) item as String]);
  final String date;
  final List<String> names;
  Json toJson() => {'date': date, 'names': names};
  NamesToPrice copyWith({String? date, List<String>? names}) => NamesToPrice(date: date ?? this.date, names: names ?? this.names);
}

final class PriceHistory {
  const PriceHistory({required this.items});
  factory PriceHistory.fromJson(Json json) => PriceHistory(items: [for (final item in json['items'] as List) PastPrice.fromJson(item as Json)]);
  final List<PastPrice> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  PriceHistory copyWith({List<PastPrice>? items}) => PriceHistory(items: items ?? this.items);
}

final class PastPrice {
  const PastPrice({required this.id, required this.source, required this.priceGr, required this.amount, required this.unit, required this.loose, required this.from, required this.to, required this.condition});
  factory PastPrice.fromJson(Json json) => PastPrice(id: json['id'] as String, source: PastPriceSource.of(json['source']), priceGr: (json['priceGr'] as num).toInt(), amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), unit: json['unit'] == null ? null : OfferUnit.of(json['unit']), loose: json['loose'] as bool, from: json['from'] as String, to: json['to'] as String, condition: json['condition'] == null ? null : json['condition'] as String);
  final String id;
  final PastPriceSource source;
  final int priceGr;
  final double? amount;
  final OfferUnit? unit;
  final bool loose;
  final String from;
  final String to;
  final String? condition;
  Json toJson() => {'id': id, 'source': source.wire, 'priceGr': priceGr, 'amount': amount == null ? null : _number(amount!), 'unit': unit == null ? null : unit!.wire, 'loose': loose, 'from': from, 'to': to, 'condition': condition};
  PastPrice copyWith({String? id, PastPriceSource? source, int? priceGr, Object? amount = _keep, Object? unit = _keep, bool? loose, String? from, String? to, Object? condition = _keep}) => PastPrice(id: id ?? this.id, source: source ?? this.source, priceGr: priceGr ?? this.priceGr, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), unit: identical(unit, _keep) ? this.unit : unit as OfferUnit?, loose: loose ?? this.loose, from: from ?? this.from, to: to ?? this.to, condition: identical(condition, _keep) ? this.condition : condition as String?);
}

final class PriceInput {
  const PriceInput({required this.chain, required this.name, required this.priceGr, required this.amount, required this.unit, required this.loose, this.product, required this.foodId, required this.paidOn});
  factory PriceInput.fromJson(Json json) => PriceInput(chain: json['chain'] as String, name: json['name'] as String, priceGr: (json['priceGr'] as num).toInt(), amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), unit: json['unit'] == null ? null : OfferUnit.of(json['unit']), loose: json['loose'] as bool, product: json['product'] == null ? null : json['product'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String, paidOn: json['paidOn'] as String);
  final String chain;
  final String name;
  final int priceGr;
  final double? amount;
  final OfferUnit? unit;
  final bool loose;
  final String? product;
  final String? foodId;
  final String paidOn;
  Json toJson() => {'chain': chain, 'name': name, 'priceGr': priceGr, 'amount': amount == null ? null : _number(amount!), 'unit': unit == null ? null : unit!.wire, 'loose': loose, if (product != null) 'product': product, 'foodId': foodId, 'paidOn': paidOn};
  PriceInput copyWith({String? chain, String? name, int? priceGr, Object? amount = _keep, Object? unit = _keep, bool? loose, Object? product = _keep, Object? foodId = _keep, String? paidOn}) => PriceInput(chain: chain ?? this.chain, name: name ?? this.name, priceGr: priceGr ?? this.priceGr, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), unit: identical(unit, _keep) ? this.unit : unit as OfferUnit?, loose: loose ?? this.loose, product: identical(product, _keep) ? this.product : product as String?, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, paidOn: paidOn ?? this.paidOn);
}

final class ShopProductList {
  const ShopProductList({required this.items, required this.total});
  factory ShopProductList.fromJson(Json json) => ShopProductList(items: [for (final item in json['items'] as List) ShopProduct.fromJson(item as Json)], total: (json['total'] as num).toInt());
  final List<ShopProduct> items;
  final int total;
  Json toJson() => {'items': [for (final item in items) item.toJson()], 'total': total};
  ShopProductList copyWith({List<ShopProduct>? items, int? total}) => ShopProductList(items: items ?? this.items, total: total ?? this.total);
}

final class ShopProduct {
  const ShopProduct({required this.id, required this.sameAs, required this.chain, required this.shop, required this.listedBy, required this.photographedOn, required this.name, required this.brand, required this.url, required this.category, required this.aisle, required this.amount, required this.unit, required this.loose, required this.barcode, required this.chains, required this.priceGr, required this.pricedBy, required this.pricedOn, required this.priceFrom, required this.priceTo, required this.readOn, required this.hasPicture, required this.pictureFrom, required this.foodId, required this.liquid, required this.per100, required this.per100From, required this.per100Page, required this.ingredients, required this.ingredientsFrom, required this.ingredientsPage, required this.score});
  factory ShopProduct.fromJson(Json json) => ShopProduct(id: json['id'] as String, sameAs: [for (final item in json['sameAs'] as List) ShopProductTwin.fromJson(item as Json)], chain: json['chain'] as String, shop: json['shop'] == null ? null : json['shop'] as String, listedBy: ListedBy.of(json['listedBy']), photographedOn: json['photographedOn'] == null ? null : json['photographedOn'] as String, name: json['name'] as String, brand: json['brand'] == null ? null : json['brand'] as String, url: json['url'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), aisle: ShopAisle.of(json['aisle']), amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), unit: json['unit'] == null ? null : OfferUnit.of(json['unit']), loose: json['loose'] as bool, barcode: json['barcode'] == null ? null : json['barcode'] as String, chains: (json['chains'] as num).toInt(), priceGr: json['priceGr'] == null ? null : (json['priceGr'] as num).toInt(), pricedBy: json['pricedBy'] == null ? null : PricedBy.of(json['pricedBy']), pricedOn: json['pricedOn'] == null ? null : json['pricedOn'] as String, priceFrom: json['priceFrom'] == null ? null : json['priceFrom'] as String, priceTo: json['priceTo'] == null ? null : json['priceTo'] as String, readOn: json['readOn'] as String, hasPicture: json['hasPicture'] as bool, pictureFrom: json['pictureFrom'] == null ? null : PictureFrom.of(json['pictureFrom']), foodId: json['foodId'] == null ? null : json['foodId'] as String, liquid: json['liquid'] as bool, per100: json['per100'] == null ? null : Macros.fromJson(json['per100'] as Json), per100From: json['per100From'] == null ? null : ValuesFrom.of(json['per100From']), per100Page: json['per100Page'] == null ? null : SourcePage.fromJson(json['per100Page'] as Json), ingredients: json['ingredients'] == null ? null : json['ingredients'] as String, ingredientsFrom: json['ingredientsFrom'] == null ? null : IngredientsFrom.of(json['ingredientsFrom']), ingredientsPage: json['ingredientsPage'] == null ? null : SourcePage.fromJson(json['ingredientsPage'] as Json), score: json['score'] == null ? null : FoodScore.fromJson(json['score'] as Json));
  final String id;
  final List<ShopProductTwin> sameAs;
  final String chain;
  final String? shop;
  final ListedBy listedBy;
  final String? photographedOn;
  final String name;
  final String? brand;
  final String url;
  final FoodCategory? category;
  final ShopAisle aisle;
  final double? amount;
  final OfferUnit? unit;
  final bool loose;
  final String? barcode;
  final int chains;
  final int? priceGr;
  final PricedBy? pricedBy;
  final String? pricedOn;
  final String? priceFrom;
  final String? priceTo;
  final String readOn;
  final bool hasPicture;
  final PictureFrom? pictureFrom;
  final String? foodId;
  final bool liquid;
  final Macros? per100;
  final ValuesFrom? per100From;
  final SourcePage? per100Page;
  final String? ingredients;
  final IngredientsFrom? ingredientsFrom;
  final SourcePage? ingredientsPage;
  final FoodScore? score;
  Json toJson() => {'id': id, 'sameAs': [for (final item in sameAs) item.toJson()], 'chain': chain, 'shop': shop, 'listedBy': listedBy.wire, 'photographedOn': photographedOn, 'name': name, 'brand': brand, 'url': url, 'category': category == null ? null : category!.wire, 'aisle': aisle.wire, 'amount': amount == null ? null : _number(amount!), 'unit': unit == null ? null : unit!.wire, 'loose': loose, 'barcode': barcode, 'chains': chains, 'priceGr': priceGr, 'pricedBy': pricedBy == null ? null : pricedBy!.wire, 'pricedOn': pricedOn, 'priceFrom': priceFrom, 'priceTo': priceTo, 'readOn': readOn, 'hasPicture': hasPicture, 'pictureFrom': pictureFrom == null ? null : pictureFrom!.wire, 'foodId': foodId, 'liquid': liquid, 'per100': per100 == null ? null : per100!.toJson(), 'per100From': per100From == null ? null : per100From!.wire, 'per100Page': per100Page == null ? null : per100Page!.toJson(), 'ingredients': ingredients, 'ingredientsFrom': ingredientsFrom == null ? null : ingredientsFrom!.wire, 'ingredientsPage': ingredientsPage == null ? null : ingredientsPage!.toJson(), 'score': score == null ? null : score!.toJson()};
  ShopProduct copyWith({String? id, List<ShopProductTwin>? sameAs, String? chain, Object? shop = _keep, ListedBy? listedBy, Object? photographedOn = _keep, String? name, Object? brand = _keep, String? url, Object? category = _keep, ShopAisle? aisle, Object? amount = _keep, Object? unit = _keep, bool? loose, Object? barcode = _keep, int? chains, Object? priceGr = _keep, Object? pricedBy = _keep, Object? pricedOn = _keep, Object? priceFrom = _keep, Object? priceTo = _keep, String? readOn, bool? hasPicture, Object? pictureFrom = _keep, Object? foodId = _keep, bool? liquid, Object? per100 = _keep, Object? per100From = _keep, Object? per100Page = _keep, Object? ingredients = _keep, Object? ingredientsFrom = _keep, Object? ingredientsPage = _keep, Object? score = _keep}) => ShopProduct(id: id ?? this.id, sameAs: sameAs ?? this.sameAs, chain: chain ?? this.chain, shop: identical(shop, _keep) ? this.shop : shop as String?, listedBy: listedBy ?? this.listedBy, photographedOn: identical(photographedOn, _keep) ? this.photographedOn : photographedOn as String?, name: name ?? this.name, brand: identical(brand, _keep) ? this.brand : brand as String?, url: url ?? this.url, category: identical(category, _keep) ? this.category : category as FoodCategory?, aisle: aisle ?? this.aisle, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), unit: identical(unit, _keep) ? this.unit : unit as OfferUnit?, loose: loose ?? this.loose, barcode: identical(barcode, _keep) ? this.barcode : barcode as String?, chains: chains ?? this.chains, priceGr: identical(priceGr, _keep) ? this.priceGr : priceGr as int?, pricedBy: identical(pricedBy, _keep) ? this.pricedBy : pricedBy as PricedBy?, pricedOn: identical(pricedOn, _keep) ? this.pricedOn : pricedOn as String?, priceFrom: identical(priceFrom, _keep) ? this.priceFrom : priceFrom as String?, priceTo: identical(priceTo, _keep) ? this.priceTo : priceTo as String?, readOn: readOn ?? this.readOn, hasPicture: hasPicture ?? this.hasPicture, pictureFrom: identical(pictureFrom, _keep) ? this.pictureFrom : pictureFrom as PictureFrom?, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, liquid: liquid ?? this.liquid, per100: identical(per100, _keep) ? this.per100 : per100 as Macros?, per100From: identical(per100From, _keep) ? this.per100From : per100From as ValuesFrom?, per100Page: identical(per100Page, _keep) ? this.per100Page : per100Page as SourcePage?, ingredients: identical(ingredients, _keep) ? this.ingredients : ingredients as String?, ingredientsFrom: identical(ingredientsFrom, _keep) ? this.ingredientsFrom : ingredientsFrom as IngredientsFrom?, ingredientsPage: identical(ingredientsPage, _keep) ? this.ingredientsPage : ingredientsPage as SourcePage?, score: identical(score, _keep) ? this.score : score as FoodScore?);
}

final class ShopProductTwin {
  const ShopProductTwin({required this.id, required this.name, required this.brand, required this.url, required this.foodId});
  factory ShopProductTwin.fromJson(Json json) => ShopProductTwin(id: json['id'] as String, name: json['name'] as String, brand: json['brand'] == null ? null : json['brand'] as String, url: json['url'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String);
  final String id;
  final String name;
  final String? brand;
  final String url;
  final String? foodId;
  Json toJson() => {'id': id, 'name': name, 'brand': brand, 'url': url, 'foodId': foodId};
  ShopProductTwin copyWith({String? id, String? name, Object? brand = _keep, String? url, Object? foodId = _keep}) => ShopProductTwin(id: id ?? this.id, name: name ?? this.name, brand: identical(brand, _keep) ? this.brand : brand as String?, url: url ?? this.url, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?);
}

final class SourcePage {
  const SourcePage({required this.name, required this.url});
  factory SourcePage.fromJson(Json json) => SourcePage(name: json['name'] as String, url: json['url'] as String);
  final String name;
  final String url;
  Json toJson() => {'name': name, 'url': url};
  SourcePage copyWith({String? name, String? url}) => SourcePage(name: name ?? this.name, url: url ?? this.url);
}

final class FoodScore {
  const FoodScore({required this.value, required this.raises, required this.lowers, required this.industrial, required this.basis});
  factory FoodScore.fromJson(Json json) => FoodScore(value: (json['value'] as num).toInt(), raises: [for (final item in json['raises'] as List) ScoreReason.of(item)], lowers: [for (final item in json['lowers'] as List) ScoreReason.of(item)], industrial: [for (final item in json['industrial'] as List) item as String], basis: ScoreBasis.of(json['basis']));
  final int value;
  final List<ScoreReason> raises;
  final List<ScoreReason> lowers;
  final List<String> industrial;
  final ScoreBasis basis;
  Json toJson() => {'value': value, 'raises': [for (final item in raises) item.wire], 'lowers': [for (final item in lowers) item.wire], 'industrial': industrial, 'basis': basis.wire};
  FoodScore copyWith({int? value, List<ScoreReason>? raises, List<ScoreReason>? lowers, List<String>? industrial, ScoreBasis? basis}) => FoodScore(value: value ?? this.value, raises: raises ?? this.raises, lowers: lowers ?? this.lowers, industrial: industrial ?? this.industrial, basis: basis ?? this.basis);
}

final class ShopChainList {
  const ShopChainList({required this.items});
  factory ShopChainList.fromJson(Json json) => ShopChainList(items: [for (final item in json['items'] as List) ShopChain.fromJson(item as Json)]);
  final List<ShopChain> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ShopChainList copyWith({List<ShopChain>? items}) => ShopChainList(items: items ?? this.items);
}

final class ShopChain {
  const ShopChain({required this.chain, required this.products, required this.asOf});
  factory ShopChain.fromJson(Json json) => ShopChain(chain: json['chain'] as String, products: (json['products'] as num).toInt(), asOf: json['asOf'] == null ? null : json['asOf'] as String);
  final String chain;
  final int products;
  final String? asOf;
  Json toJson() => {'chain': chain, 'products': products, 'asOf': asOf};
  ShopChain copyWith({String? chain, int? products, Object? asOf = _keep}) => ShopChain(chain: chain ?? this.chain, products: products ?? this.products, asOf: identical(asOf, _keep) ? this.asOf : asOf as String?);
}

final class ShopProducts {
  const ShopProducts({required this.items});
  factory ShopProducts.fromJson(Json json) => ShopProducts(items: [for (final item in json['items'] as List) ShopProduct.fromJson(item as Json)]);
  final List<ShopProduct> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ShopProducts copyWith({List<ShopProduct>? items}) => ShopProducts(items: items ?? this.items);
}

final class ShopProductsLike {
  const ShopProductsLike({required this.same, required this.namesakes, required this.alike, required this.words});
  factory ShopProductsLike.fromJson(Json json) => ShopProductsLike(same: [for (final item in json['same'] as List) ShopProduct.fromJson(item as Json)], namesakes: [for (final item in json['namesakes'] as List) ShopProduct.fromJson(item as Json)], alike: [for (final item in json['alike'] as List) ShopProduct.fromJson(item as Json)], words: WordCounts.fromJson(json['words'] as Json));
  final List<ShopProduct> same;
  final List<ShopProduct> namesakes;
  final List<ShopProduct> alike;
  final WordCounts words;
  Json toJson() => {'same': [for (final item in same) item.toJson()], 'namesakes': [for (final item in namesakes) item.toJson()], 'alike': [for (final item in alike) item.toJson()], 'words': words.toJson()};
  ShopProductsLike copyWith({List<ShopProduct>? same, List<ShopProduct>? namesakes, List<ShopProduct>? alike, WordCounts? words}) => ShopProductsLike(same: same ?? this.same, namesakes: namesakes ?? this.namesakes, alike: alike ?? this.alike, words: words ?? this.words);
}

final class WordCounts {
  const WordCounts({required this.of, required this.holders, required this.firsts});
  factory WordCounts.fromJson(Json json) => WordCounts(of: (json['of'] as num).toInt(), holders: {for (final entry in (json['holders'] as Json).entries) entry.key: (entry.value as num).toInt()}, firsts: {for (final entry in (json['firsts'] as Json).entries) entry.key: (entry.value as num).toInt()});
  final int of;
  final Map<String, int> holders;
  final Map<String, int> firsts;
  Json toJson() => {'of': of, 'holders': holders, 'firsts': firsts};
  WordCounts copyWith({int? of, Map<String, int>? holders, Map<String, int>? firsts}) => WordCounts(of: of ?? this.of, holders: holders ?? this.holders, firsts: firsts ?? this.firsts);
}

final class FoodIds {
  const FoodIds({required this.foodIds});
  factory FoodIds.fromJson(Json json) => FoodIds(foodIds: [for (final item in json['foodIds'] as List) item as String]);
  final List<String> foodIds;
  Json toJson() => {'foodIds': foodIds};
  FoodIds copyWith({List<String>? foodIds}) => FoodIds(foodIds: foodIds ?? this.foodIds);
}

final class SimilarProductList {
  const SimilarProductList({required this.items, required this.asOf});
  factory SimilarProductList.fromJson(Json json) => SimilarProductList(items: [for (final item in json['items'] as List) ProductFacts.fromJson(item as Json)], asOf: json['asOf'] as String);
  final List<ProductFacts> items;
  final String asOf;
  Json toJson() => {'items': [for (final item in items) item.toJson()], 'asOf': asOf};
  SimilarProductList copyWith({List<ProductFacts>? items, String? asOf}) => SimilarProductList(items: items ?? this.items, asOf: asOf ?? this.asOf);
}

final class ProductFacts {
  const ProductFacts({required this.barcode, required this.foodId, required this.name, required this.brand, required this.quantity, required this.hasPicture, required this.liquid, required this.per100, required this.score});
  factory ProductFacts.fromJson(Json json) => ProductFacts(barcode: json['barcode'] == null ? null : json['barcode'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String, name: json['name'] as String, brand: json['brand'] == null ? null : json['brand'] as String, quantity: json['quantity'] == null ? null : json['quantity'] as String, hasPicture: json['hasPicture'] as bool, liquid: json['liquid'] as bool, per100: Macros.fromJson(json['per100'] as Json), score: json['score'] == null ? null : FoodScore.fromJson(json['score'] as Json));
  final String? barcode;
  final String? foodId;
  final String name;
  final String? brand;
  final String? quantity;
  final bool hasPicture;
  final bool liquid;
  final Macros per100;
  final FoodScore? score;
  Json toJson() => {'barcode': barcode, 'foodId': foodId, 'name': name, 'brand': brand, 'quantity': quantity, 'hasPicture': hasPicture, 'liquid': liquid, 'per100': per100.toJson(), 'score': score == null ? null : score!.toJson()};
  ProductFacts copyWith({Object? barcode = _keep, Object? foodId = _keep, String? name, Object? brand = _keep, Object? quantity = _keep, bool? hasPicture, bool? liquid, Macros? per100, Object? score = _keep}) => ProductFacts(barcode: identical(barcode, _keep) ? this.barcode : barcode as String?, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, name: name ?? this.name, brand: identical(brand, _keep) ? this.brand : brand as String?, quantity: identical(quantity, _keep) ? this.quantity : quantity as String?, hasPicture: hasPicture ?? this.hasPicture, liquid: liquid ?? this.liquid, per100: per100 ?? this.per100, score: identical(score, _keep) ? this.score : score as FoodScore?);
}

final class LeafletPage {
  const LeafletPage({required this.offers});
  factory LeafletPage.fromJson(Json json) => LeafletPage(offers: [for (final item in json['offers'] as List) OfferDraft.fromJson(item as Json)]);
  final List<OfferDraft> offers;
  Json toJson() => {'offers': [for (final item in offers) item.toJson()]};
  LeafletPage copyWith({List<OfferDraft>? offers}) => LeafletPage(offers: offers ?? this.offers);
}

final class OfferDraft {
  const OfferDraft({required this.name, required this.product, required this.category, required this.amount, required this.unit, required this.priceGr, required this.regularPriceGr, required this.condition, required this.validFrom, required this.validTo});
  factory OfferDraft.fromJson(Json json) => OfferDraft(name: json['name'] as String, product: json['product'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), unit: json['unit'] == null ? null : OfferUnit.of(json['unit']), priceGr: json['priceGr'] == null ? null : (json['priceGr'] as num).toInt(), regularPriceGr: json['regularPriceGr'] == null ? null : (json['regularPriceGr'] as num).toInt(), condition: json['condition'] == null ? null : json['condition'] as String, validFrom: json['validFrom'] == null ? null : json['validFrom'] as String, validTo: json['validTo'] == null ? null : json['validTo'] as String);
  final String name;
  final String product;
  final FoodCategory? category;
  final double? amount;
  final OfferUnit? unit;
  final int? priceGr;
  final int? regularPriceGr;
  final String? condition;
  final String? validFrom;
  final String? validTo;
  Json toJson() => {'name': name, 'product': product, 'category': category == null ? null : category!.wire, 'amount': amount == null ? null : _number(amount!), 'unit': unit == null ? null : unit!.wire, 'priceGr': priceGr, 'regularPriceGr': regularPriceGr, 'condition': condition, 'validFrom': validFrom, 'validTo': validTo};
  OfferDraft copyWith({String? name, String? product, Object? category = _keep, Object? amount = _keep, Object? unit = _keep, Object? priceGr = _keep, Object? regularPriceGr = _keep, Object? condition = _keep, Object? validFrom = _keep, Object? validTo = _keep}) => OfferDraft(name: name ?? this.name, product: product ?? this.product, category: identical(category, _keep) ? this.category : category as FoodCategory?, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), unit: identical(unit, _keep) ? this.unit : unit as OfferUnit?, priceGr: identical(priceGr, _keep) ? this.priceGr : priceGr as int?, regularPriceGr: identical(regularPriceGr, _keep) ? this.regularPriceGr : regularPriceGr as int?, condition: identical(condition, _keep) ? this.condition : condition as String?, validFrom: identical(validFrom, _keep) ? this.validFrom : validFrom as String?, validTo: identical(validTo, _keep) ? this.validTo : validTo as String?);
}

final class LeafletPageInput {
  const LeafletPageInput({required this.jpeg, required this.date});
  factory LeafletPageInput.fromJson(Json json) => LeafletPageInput(jpeg: json['jpeg'] as String, date: json['date'] as String);
  final String jpeg;
  final String date;
  Json toJson() => {'jpeg': jpeg, 'date': date};
  LeafletPageInput copyWith({String? jpeg, String? date}) => LeafletPageInput(jpeg: jpeg ?? this.jpeg, date: date ?? this.date);
}

final class OfferList {
  const OfferList({required this.items});
  factory OfferList.fromJson(Json json) => OfferList(items: [for (final item in json['items'] as List) Offer.fromJson(item as Json)]);
  final List<Offer> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  OfferList copyWith({List<Offer>? items}) => OfferList(items: items ?? this.items);
}

final class Offer {
  const Offer({required this.id, required this.chain, required this.name, required this.product, required this.category, required this.amount, required this.unit, required this.priceGr, required this.regularPriceGr, required this.condition, required this.validFrom, required this.validTo, required this.leafletUrl, required this.productUrl, required this.hasPicture, required this.matched, required this.known, required this.createdAt});
  factory Offer.fromJson(Json json) => Offer(id: json['id'] as String, chain: json['chain'] as String, name: json['name'] as String, product: json['product'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), unit: json['unit'] == null ? null : OfferUnit.of(json['unit']), priceGr: json['priceGr'] == null ? null : (json['priceGr'] as num).toInt(), regularPriceGr: json['regularPriceGr'] == null ? null : (json['regularPriceGr'] as num).toInt(), condition: json['condition'] == null ? null : json['condition'] as String, validFrom: json['validFrom'] as String, validTo: json['validTo'] as String, leafletUrl: json['leafletUrl'] == null ? null : json['leafletUrl'] as String, productUrl: json['productUrl'] == null ? null : json['productUrl'] as String, hasPicture: json['hasPicture'] as bool, matched: json['matched'] == null ? null : OfferProduct.fromJson(json['matched'] as Json), known: json['known'] == null ? null : OfferKnown.fromJson(json['known'] as Json), createdAt: json['createdAt'] as String);
  final String id;
  final String chain;
  final String name;
  final String product;
  final FoodCategory? category;
  final double? amount;
  final OfferUnit? unit;
  final int? priceGr;
  final int? regularPriceGr;
  final String? condition;
  final String validFrom;
  final String validTo;
  final String? leafletUrl;
  final String? productUrl;
  final bool hasPicture;
  final OfferProduct? matched;
  final OfferKnown? known;
  final String createdAt;
  Json toJson() => {'id': id, 'chain': chain, 'name': name, 'product': product, 'category': category == null ? null : category!.wire, 'amount': amount == null ? null : _number(amount!), 'unit': unit == null ? null : unit!.wire, 'priceGr': priceGr, 'regularPriceGr': regularPriceGr, 'condition': condition, 'validFrom': validFrom, 'validTo': validTo, 'leafletUrl': leafletUrl, 'productUrl': productUrl, 'hasPicture': hasPicture, 'matched': matched == null ? null : matched!.toJson(), 'known': known == null ? null : known!.toJson(), 'createdAt': createdAt};
  Offer copyWith({String? id, String? chain, String? name, String? product, Object? category = _keep, Object? amount = _keep, Object? unit = _keep, Object? priceGr = _keep, Object? regularPriceGr = _keep, Object? condition = _keep, String? validFrom, String? validTo, Object? leafletUrl = _keep, Object? productUrl = _keep, bool? hasPicture, Object? matched = _keep, Object? known = _keep, String? createdAt}) => Offer(id: id ?? this.id, chain: chain ?? this.chain, name: name ?? this.name, product: product ?? this.product, category: identical(category, _keep) ? this.category : category as FoodCategory?, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), unit: identical(unit, _keep) ? this.unit : unit as OfferUnit?, priceGr: identical(priceGr, _keep) ? this.priceGr : priceGr as int?, regularPriceGr: identical(regularPriceGr, _keep) ? this.regularPriceGr : regularPriceGr as int?, condition: identical(condition, _keep) ? this.condition : condition as String?, validFrom: validFrom ?? this.validFrom, validTo: validTo ?? this.validTo, leafletUrl: identical(leafletUrl, _keep) ? this.leafletUrl : leafletUrl as String?, productUrl: identical(productUrl, _keep) ? this.productUrl : productUrl as String?, hasPicture: hasPicture ?? this.hasPicture, matched: identical(matched, _keep) ? this.matched : matched as OfferProduct?, known: identical(known, _keep) ? this.known : known as OfferKnown?, createdAt: createdAt ?? this.createdAt);
}

final class OfferProduct {
  const OfferProduct({required this.barcode, required this.foodId, required this.name, required this.brand, required this.quantity, required this.hasPicture, required this.liquid, required this.per100, required this.score, required this.by, required this.ingredients});
  factory OfferProduct.fromJson(Json json) => OfferProduct(barcode: json['barcode'] == null ? null : json['barcode'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String, name: json['name'] as String, brand: json['brand'] == null ? null : json['brand'] as String, quantity: json['quantity'] == null ? null : json['quantity'] as String, hasPicture: json['hasPicture'] as bool, liquid: json['liquid'] as bool, per100: Macros.fromJson(json['per100'] as Json), score: json['score'] == null ? null : FoodScore.fromJson(json['score'] as Json), by: OfferProductSource.of(json['by']), ingredients: json['ingredients'] == null ? null : json['ingredients'] as String);
  final String? barcode;
  final String? foodId;
  final String name;
  final String? brand;
  final String? quantity;
  final bool hasPicture;
  final bool liquid;
  final Macros per100;
  final FoodScore? score;
  final OfferProductSource by;
  final String? ingredients;
  Json toJson() => {'barcode': barcode, 'foodId': foodId, 'name': name, 'brand': brand, 'quantity': quantity, 'hasPicture': hasPicture, 'liquid': liquid, 'per100': per100.toJson(), 'score': score == null ? null : score!.toJson(), 'by': by.wire, 'ingredients': ingredients};
  OfferProduct copyWith({Object? barcode = _keep, Object? foodId = _keep, String? name, Object? brand = _keep, Object? quantity = _keep, bool? hasPicture, bool? liquid, Macros? per100, Object? score = _keep, OfferProductSource? by, Object? ingredients = _keep}) => OfferProduct(barcode: identical(barcode, _keep) ? this.barcode : barcode as String?, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, name: name ?? this.name, brand: identical(brand, _keep) ? this.brand : brand as String?, quantity: identical(quantity, _keep) ? this.quantity : quantity as String?, hasPicture: hasPicture ?? this.hasPicture, liquid: liquid ?? this.liquid, per100: per100 ?? this.per100, score: identical(score, _keep) ? this.score : score as FoodScore?, by: by ?? this.by, ingredients: identical(ingredients, _keep) ? this.ingredients : ingredients as String?);
}

final class OfferKnown {
  const OfferKnown({required this.liquid, required this.per100, required this.per100From, required this.per100Page, required this.ingredients, required this.ingredientsFrom, required this.ingredientsPage, required this.score});
  factory OfferKnown.fromJson(Json json) => OfferKnown(liquid: json['liquid'] as bool, per100: json['per100'] == null ? null : Macros.fromJson(json['per100'] as Json), per100From: json['per100From'] == null ? null : ValuesFrom.of(json['per100From']), per100Page: json['per100Page'] == null ? null : SourcePage.fromJson(json['per100Page'] as Json), ingredients: json['ingredients'] == null ? null : json['ingredients'] as String, ingredientsFrom: json['ingredientsFrom'] == null ? null : IngredientsFrom.of(json['ingredientsFrom']), ingredientsPage: json['ingredientsPage'] == null ? null : SourcePage.fromJson(json['ingredientsPage'] as Json), score: json['score'] == null ? null : FoodScore.fromJson(json['score'] as Json));
  final bool liquid;
  final Macros? per100;
  final ValuesFrom? per100From;
  final SourcePage? per100Page;
  final String? ingredients;
  final IngredientsFrom? ingredientsFrom;
  final SourcePage? ingredientsPage;
  final FoodScore? score;
  Json toJson() => {'liquid': liquid, 'per100': per100 == null ? null : per100!.toJson(), 'per100From': per100From == null ? null : per100From!.wire, 'per100Page': per100Page == null ? null : per100Page!.toJson(), 'ingredients': ingredients, 'ingredientsFrom': ingredientsFrom == null ? null : ingredientsFrom!.wire, 'ingredientsPage': ingredientsPage == null ? null : ingredientsPage!.toJson(), 'score': score == null ? null : score!.toJson()};
  OfferKnown copyWith({bool? liquid, Object? per100 = _keep, Object? per100From = _keep, Object? per100Page = _keep, Object? ingredients = _keep, Object? ingredientsFrom = _keep, Object? ingredientsPage = _keep, Object? score = _keep}) => OfferKnown(liquid: liquid ?? this.liquid, per100: identical(per100, _keep) ? this.per100 : per100 as Macros?, per100From: identical(per100From, _keep) ? this.per100From : per100From as ValuesFrom?, per100Page: identical(per100Page, _keep) ? this.per100Page : per100Page as SourcePage?, ingredients: identical(ingredients, _keep) ? this.ingredients : ingredients as String?, ingredientsFrom: identical(ingredientsFrom, _keep) ? this.ingredientsFrom : ingredientsFrom as IngredientsFrom?, ingredientsPage: identical(ingredientsPage, _keep) ? this.ingredientsPage : ingredientsPage as SourcePage?, score: identical(score, _keep) ? this.score : score as FoodScore?);
}

final class EndedOffers {
  const EndedOffers({required this.items, required this.earlier});
  factory EndedOffers.fromJson(Json json) => EndedOffers(items: [for (final item in json['items'] as List) Offer.fromJson(item as Json)], earlier: [for (final item in json['earlier'] as List) EarlierOffers.fromJson(item as Json)]);
  final List<Offer> items;
  final List<EarlierOffers> earlier;
  Json toJson() => {'items': [for (final item in items) item.toJson()], 'earlier': [for (final item in earlier) item.toJson()]};
  EndedOffers copyWith({List<Offer>? items, List<EarlierOffers>? earlier}) => EndedOffers(items: items ?? this.items, earlier: earlier ?? this.earlier);
}

final class EarlierOffers {
  const EarlierOffers({required this.last, required this.ids});
  factory EarlierOffers.fromJson(Json json) => EarlierOffers(last: json['last'] as String, ids: [for (final item in json['ids'] as List) item as String]);
  final String last;
  final List<String> ids;
  Json toJson() => {'last': last, 'ids': ids};
  EarlierOffers copyWith({String? last, List<String>? ids}) => EarlierOffers(last: last ?? this.last, ids: ids ?? this.ids);
}

final class OfferProductInput {
  const OfferProductInput({required this.barcode, required this.foodId});
  factory OfferProductInput.fromJson(Json json) => OfferProductInput(barcode: json['barcode'] == null ? null : json['barcode'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String);
  final String? barcode;
  final String? foodId;
  Json toJson() => {'barcode': barcode, 'foodId': foodId};
  OfferProductInput copyWith({Object? barcode = _keep, Object? foodId = _keep}) => OfferProductInput(barcode: identical(barcode, _keep) ? this.barcode : barcode as String?, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?);
}

final class OffersInput {
  const OffersInput({required this.items});
  factory OffersInput.fromJson(Json json) => OffersInput(items: [for (final item in json['items'] as List) OfferEntry.fromJson(item as Json)]);
  final List<OfferEntry> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  OffersInput copyWith({List<OfferEntry>? items}) => OffersInput(items: items ?? this.items);
}

final class OfferEntry {
  const OfferEntry({required this.id, required this.offer});
  factory OfferEntry.fromJson(Json json) => OfferEntry(id: json['id'] as String, offer: OfferInput.fromJson(json['offer'] as Json));
  final String id;
  final OfferInput offer;
  Json toJson() => {'id': id, 'offer': offer.toJson()};
  OfferEntry copyWith({String? id, OfferInput? offer}) => OfferEntry(id: id ?? this.id, offer: offer ?? this.offer);
}

final class OfferInput {
  const OfferInput({required this.chain, required this.name, required this.product, required this.category, required this.amount, required this.unit, required this.priceGr, required this.regularPriceGr, required this.condition, required this.validFrom, required this.validTo});
  factory OfferInput.fromJson(Json json) => OfferInput(chain: json['chain'] as String, name: json['name'] as String, product: json['product'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), amount: json['amount'] == null ? null : (json['amount'] as num).toDouble(), unit: json['unit'] == null ? null : OfferUnit.of(json['unit']), priceGr: json['priceGr'] == null ? null : (json['priceGr'] as num).toInt(), regularPriceGr: json['regularPriceGr'] == null ? null : (json['regularPriceGr'] as num).toInt(), condition: json['condition'] == null ? null : json['condition'] as String, validFrom: json['validFrom'] as String, validTo: json['validTo'] as String);
  final String chain;
  final String name;
  final String product;
  final FoodCategory? category;
  final double? amount;
  final OfferUnit? unit;
  final int? priceGr;
  final int? regularPriceGr;
  final String? condition;
  final String validFrom;
  final String validTo;
  Json toJson() => {'chain': chain, 'name': name, 'product': product, 'category': category == null ? null : category!.wire, 'amount': amount == null ? null : _number(amount!), 'unit': unit == null ? null : unit!.wire, 'priceGr': priceGr, 'regularPriceGr': regularPriceGr, 'condition': condition, 'validFrom': validFrom, 'validTo': validTo};
  OfferInput copyWith({String? chain, String? name, String? product, Object? category = _keep, Object? amount = _keep, Object? unit = _keep, Object? priceGr = _keep, Object? regularPriceGr = _keep, Object? condition = _keep, String? validFrom, String? validTo}) => OfferInput(chain: chain ?? this.chain, name: name ?? this.name, product: product ?? this.product, category: identical(category, _keep) ? this.category : category as FoodCategory?, amount: identical(amount, _keep) ? this.amount : (amount as num?)?.toDouble(), unit: identical(unit, _keep) ? this.unit : unit as OfferUnit?, priceGr: identical(priceGr, _keep) ? this.priceGr : priceGr as int?, regularPriceGr: identical(regularPriceGr, _keep) ? this.regularPriceGr : regularPriceGr as int?, condition: identical(condition, _keep) ? this.condition : condition as String?, validFrom: validFrom ?? this.validFrom, validTo: validTo ?? this.validTo);
}

final class Leaflets {
  const Leaflets({required this.available, required this.settings, required this.working, required this.lastAt, required this.nextAt, required this.problem, required this.unreachable, required this.spentUsd, required this.limitUsd, required this.items});
  factory Leaflets.fromJson(Json json) => Leaflets(available: json['available'] as bool, settings: LeafletSettings.fromJson(json['settings'] as Json), working: json['working'] as bool, lastAt: json['lastAt'] == null ? null : json['lastAt'] as String, nextAt: json['nextAt'] == null ? null : json['nextAt'] as String, problem: json['problem'] == null ? null : LeafletProblem.of(json['problem']), unreachable: [for (final item in json['unreachable'] as List) item as String], spentUsd: (json['spentUsd'] as num).toDouble(), limitUsd: (json['limitUsd'] as num).toDouble(), items: [for (final item in json['items'] as List) LoadedLeaflet.fromJson(item as Json)]);
  final bool available;
  final LeafletSettings settings;
  final bool working;
  final String? lastAt;
  final String? nextAt;
  final LeafletProblem? problem;
  final List<String> unreachable;
  final double spentUsd;
  final double limitUsd;
  final List<LoadedLeaflet> items;
  Json toJson() => {'available': available, 'settings': settings.toJson(), 'working': working, 'lastAt': lastAt, 'nextAt': nextAt, 'problem': problem == null ? null : problem!.wire, 'unreachable': unreachable, 'spentUsd': _number(spentUsd), 'limitUsd': _number(limitUsd), 'items': [for (final item in items) item.toJson()]};
  Leaflets copyWith({bool? available, LeafletSettings? settings, bool? working, Object? lastAt = _keep, Object? nextAt = _keep, Object? problem = _keep, List<String>? unreachable, double? spentUsd, double? limitUsd, List<LoadedLeaflet>? items}) => Leaflets(available: available ?? this.available, settings: settings ?? this.settings, working: working ?? this.working, lastAt: identical(lastAt, _keep) ? this.lastAt : lastAt as String?, nextAt: identical(nextAt, _keep) ? this.nextAt : nextAt as String?, problem: identical(problem, _keep) ? this.problem : problem as LeafletProblem?, unreachable: unreachable ?? this.unreachable, spentUsd: spentUsd ?? this.spentUsd, limitUsd: limitUsd ?? this.limitUsd, items: items ?? this.items);
}

final class LeafletSettings {
  const LeafletSettings({required this.on, required this.everyDays, required this.chains});
  factory LeafletSettings.fromJson(Json json) => LeafletSettings(on: json['on'] as bool, everyDays: (json['everyDays'] as num).toInt(), chains: [for (final item in json['chains'] as List) LeafletChain.of(item)]);
  final bool on;
  final int everyDays;
  final List<LeafletChain> chains;
  Json toJson() => {'on': on, 'everyDays': everyDays, 'chains': [for (final item in chains) item.wire]};
  LeafletSettings copyWith({bool? on, int? everyDays, List<LeafletChain>? chains}) => LeafletSettings(on: on ?? this.on, everyDays: everyDays ?? this.everyDays, chains: chains ?? this.chains);
}

final class LoadedLeaflet {
  const LoadedLeaflet({required this.id, required this.chain, required this.title, required this.url, required this.validFrom, required this.validTo, required this.pages, required this.pagesDone, required this.pagesFailed, required this.offers});
  factory LoadedLeaflet.fromJson(Json json) => LoadedLeaflet(id: json['id'] as String, chain: json['chain'] as String, title: json['title'] as String, url: json['url'] as String, validFrom: json['validFrom'] == null ? null : json['validFrom'] as String, validTo: json['validTo'] == null ? null : json['validTo'] as String, pages: (json['pages'] as num).toInt(), pagesDone: (json['pagesDone'] as num).toInt(), pagesFailed: (json['pagesFailed'] as num).toInt(), offers: (json['offers'] as num).toInt());
  final String id;
  final String chain;
  final String title;
  final String url;
  final String? validFrom;
  final String? validTo;
  final int pages;
  final int pagesDone;
  final int pagesFailed;
  final int offers;
  Json toJson() => {'id': id, 'chain': chain, 'title': title, 'url': url, 'validFrom': validFrom, 'validTo': validTo, 'pages': pages, 'pagesDone': pagesDone, 'pagesFailed': pagesFailed, 'offers': offers};
  LoadedLeaflet copyWith({String? id, String? chain, String? title, String? url, Object? validFrom = _keep, Object? validTo = _keep, int? pages, int? pagesDone, int? pagesFailed, int? offers}) => LoadedLeaflet(id: id ?? this.id, chain: chain ?? this.chain, title: title ?? this.title, url: url ?? this.url, validFrom: identical(validFrom, _keep) ? this.validFrom : validFrom as String?, validTo: identical(validTo, _keep) ? this.validTo : validTo as String?, pages: pages ?? this.pages, pagesDone: pagesDone ?? this.pagesDone, pagesFailed: pagesFailed ?? this.pagesFailed, offers: offers ?? this.offers);
}

final class PlannerList {
  const PlannerList({required this.items});
  factory PlannerList.fromJson(Json json) => PlannerList(items: [for (final item in json['items'] as List) PlannerItem.fromJson(item as Json)]);
  final List<PlannerItem> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  PlannerList copyWith({List<PlannerItem>? items}) => PlannerList(items: items ?? this.items);
}

final class PlannerItem {
  const PlannerItem({required this.id, required this.kind, required this.title, required this.notes, required this.date, required this.time, required this.durationMin, required this.priority, required this.energy, required this.repeat, required this.doneDate, required this.activity, required this.seriesId, required this.doneAt, required this.createdAt, required this.updatedAt});
  factory PlannerItem.fromJson(Json json) => PlannerItem(id: json['id'] as String, kind: PlannerKind.of(json['kind']), title: json['title'] as String, notes: json['notes'] as String, date: json['date'] == null ? null : json['date'] as String, time: json['time'] == null ? null : json['time'] as String, durationMin: json['durationMin'] == null ? null : (json['durationMin'] as num).toInt(), priority: Priority.of(json['priority']), energy: json['energy'] == null ? null : EnergyLevel.of(json['energy']), repeat: json['repeat'] == null ? null : Repeat.fromJson(json['repeat'] as Json), doneDate: json['doneDate'] == null ? null : json['doneDate'] as String, activity: json['activity'] == null ? null : ActivityRating.fromJson(json['activity'] as Json), seriesId: json['seriesId'] == null ? null : json['seriesId'] as String, doneAt: json['doneAt'] == null ? null : json['doneAt'] as String, createdAt: json['createdAt'] as String, updatedAt: json['updatedAt'] as String);
  final String id;
  final PlannerKind kind;
  final String title;
  final String notes;
  final String? date;
  final String? time;
  final int? durationMin;
  final Priority priority;
  final EnergyLevel? energy;
  final Repeat? repeat;
  final String? doneDate;
  final ActivityRating? activity;
  final String? seriesId;
  final String? doneAt;
  final String createdAt;
  final String updatedAt;
  Json toJson() => {'id': id, 'kind': kind.wire, 'title': title, 'notes': notes, 'date': date, 'time': time, 'durationMin': durationMin, 'priority': priority.wire, 'energy': energy == null ? null : energy!.wire, 'repeat': repeat == null ? null : repeat!.toJson(), 'doneDate': doneDate, 'activity': activity == null ? null : activity!.toJson(), 'seriesId': seriesId, 'doneAt': doneAt, 'createdAt': createdAt, 'updatedAt': updatedAt};
  PlannerItem copyWith({String? id, PlannerKind? kind, String? title, String? notes, Object? date = _keep, Object? time = _keep, Object? durationMin = _keep, Priority? priority, Object? energy = _keep, Object? repeat = _keep, Object? doneDate = _keep, Object? activity = _keep, Object? seriesId = _keep, Object? doneAt = _keep, String? createdAt, String? updatedAt}) => PlannerItem(id: id ?? this.id, kind: kind ?? this.kind, title: title ?? this.title, notes: notes ?? this.notes, date: identical(date, _keep) ? this.date : date as String?, time: identical(time, _keep) ? this.time : time as String?, durationMin: identical(durationMin, _keep) ? this.durationMin : durationMin as int?, priority: priority ?? this.priority, energy: identical(energy, _keep) ? this.energy : energy as EnergyLevel?, repeat: identical(repeat, _keep) ? this.repeat : repeat as Repeat?, doneDate: identical(doneDate, _keep) ? this.doneDate : doneDate as String?, activity: identical(activity, _keep) ? this.activity : activity as ActivityRating?, seriesId: identical(seriesId, _keep) ? this.seriesId : seriesId as String?, doneAt: identical(doneAt, _keep) ? this.doneAt : doneAt as String?, createdAt: createdAt ?? this.createdAt, updatedAt: updatedAt ?? this.updatedAt);
}

final class Repeat {
  const Repeat({required this.every, required this.interval, required this.weekdays, required this.until});
  factory Repeat.fromJson(Json json) => Repeat(every: RepeatUnit.of(json['every']), interval: (json['interval'] as num).toInt(), weekdays: [for (final item in json['weekdays'] as List) (item as num).toInt()], until: json['until'] == null ? null : json['until'] as String);
  final RepeatUnit every;
  final int interval;
  final List<int> weekdays;
  final String? until;
  Json toJson() => {'every': every.wire, 'interval': interval, 'weekdays': weekdays, 'until': until};
  Repeat copyWith({RepeatUnit? every, int? interval, List<int>? weekdays, Object? until = _keep}) => Repeat(every: every ?? this.every, interval: interval ?? this.interval, weekdays: weekdays ?? this.weekdays, until: identical(until, _keep) ? this.until : until as String?);
}

final class ActivityRating {
  const ActivityRating({required this.expectPleasure, required this.expectMastery, required this.gotPleasure, required this.gotMastery});
  factory ActivityRating.fromJson(Json json) => ActivityRating(expectPleasure: json['expectPleasure'] == null ? null : (json['expectPleasure'] as num).toInt(), expectMastery: json['expectMastery'] == null ? null : (json['expectMastery'] as num).toInt(), gotPleasure: json['gotPleasure'] == null ? null : (json['gotPleasure'] as num).toInt(), gotMastery: json['gotMastery'] == null ? null : (json['gotMastery'] as num).toInt());
  final int? expectPleasure;
  final int? expectMastery;
  final int? gotPleasure;
  final int? gotMastery;
  Json toJson() => {'expectPleasure': expectPleasure, 'expectMastery': expectMastery, 'gotPleasure': gotPleasure, 'gotMastery': gotMastery};
  ActivityRating copyWith({Object? expectPleasure = _keep, Object? expectMastery = _keep, Object? gotPleasure = _keep, Object? gotMastery = _keep}) => ActivityRating(expectPleasure: identical(expectPleasure, _keep) ? this.expectPleasure : expectPleasure as int?, expectMastery: identical(expectMastery, _keep) ? this.expectMastery : expectMastery as int?, gotPleasure: identical(gotPleasure, _keep) ? this.gotPleasure : gotPleasure as int?, gotMastery: identical(gotMastery, _keep) ? this.gotMastery : gotMastery as int?);
}

final class PlannerItemSaved {
  const PlannerItemSaved({required this.item, required this.next, required this.removedId, required this.xpGained, required this.progress});
  factory PlannerItemSaved.fromJson(Json json) => PlannerItemSaved(item: PlannerItem.fromJson(json['item'] as Json), next: json['next'] == null ? null : PlannerItem.fromJson(json['next'] as Json), removedId: json['removedId'] == null ? null : json['removedId'] as String, xpGained: (json['xpGained'] as num).toInt(), progress: Progress.fromJson(json['progress'] as Json));
  final PlannerItem item;
  final PlannerItem? next;
  final String? removedId;
  final int xpGained;
  final Progress progress;
  Json toJson() => {'item': item.toJson(), 'next': next == null ? null : next!.toJson(), 'removedId': removedId, 'xpGained': xpGained, 'progress': progress.toJson()};
  PlannerItemSaved copyWith({PlannerItem? item, Object? next = _keep, Object? removedId = _keep, int? xpGained, Progress? progress}) => PlannerItemSaved(item: item ?? this.item, next: identical(next, _keep) ? this.next : next as PlannerItem?, removedId: identical(removedId, _keep) ? this.removedId : removedId as String?, xpGained: xpGained ?? this.xpGained, progress: progress ?? this.progress);
}

final class PlannerItemInput {
  const PlannerItemInput({required this.kind, required this.title, required this.notes, required this.date, required this.time, required this.durationMin, required this.priority, required this.energy, required this.repeat, required this.doneDate, required this.activity});
  factory PlannerItemInput.fromJson(Json json) => PlannerItemInput(kind: PlannerKind.of(json['kind']), title: json['title'] as String, notes: json['notes'] as String, date: json['date'] == null ? null : json['date'] as String, time: json['time'] == null ? null : json['time'] as String, durationMin: json['durationMin'] == null ? null : (json['durationMin'] as num).toInt(), priority: Priority.of(json['priority']), energy: json['energy'] == null ? null : EnergyLevel.of(json['energy']), repeat: json['repeat'] == null ? null : Repeat.fromJson(json['repeat'] as Json), doneDate: json['doneDate'] == null ? null : json['doneDate'] as String, activity: json['activity'] == null ? null : ActivityRating.fromJson(json['activity'] as Json));
  final PlannerKind kind;
  final String title;
  final String notes;
  final String? date;
  final String? time;
  final int? durationMin;
  final Priority priority;
  final EnergyLevel? energy;
  final Repeat? repeat;
  final String? doneDate;
  final ActivityRating? activity;
  Json toJson() => {'kind': kind.wire, 'title': title, 'notes': notes, 'date': date, 'time': time, 'durationMin': durationMin, 'priority': priority.wire, 'energy': energy == null ? null : energy!.wire, 'repeat': repeat == null ? null : repeat!.toJson(), 'doneDate': doneDate, 'activity': activity == null ? null : activity!.toJson()};
  PlannerItemInput copyWith({PlannerKind? kind, String? title, String? notes, Object? date = _keep, Object? time = _keep, Object? durationMin = _keep, Priority? priority, Object? energy = _keep, Object? repeat = _keep, Object? doneDate = _keep, Object? activity = _keep}) => PlannerItemInput(kind: kind ?? this.kind, title: title ?? this.title, notes: notes ?? this.notes, date: identical(date, _keep) ? this.date : date as String?, time: identical(time, _keep) ? this.time : time as String?, durationMin: identical(durationMin, _keep) ? this.durationMin : durationMin as int?, priority: priority ?? this.priority, energy: identical(energy, _keep) ? this.energy : energy as EnergyLevel?, repeat: identical(repeat, _keep) ? this.repeat : repeat as Repeat?, doneDate: identical(doneDate, _keep) ? this.doneDate : doneDate as String?, activity: identical(activity, _keep) ? this.activity : activity as ActivityRating?);
}

final class PlannerLayers {
  const PlannerLayers({required this.workouts});
  factory PlannerLayers.fromJson(Json json) => PlannerLayers(workouts: [for (final item in json['workouts'] as List) PlannedWorkout.fromJson(item as Json)]);
  final List<PlannedWorkout> workouts;
  Json toJson() => {'workouts': [for (final item in workouts) item.toJson()]};
  PlannerLayers copyWith({List<PlannedWorkout>? workouts}) => PlannerLayers(workouts: workouts ?? this.workouts);
}

final class PlannedWorkout {
  const PlannedWorkout({required this.date, required this.name, required this.done, required this.workoutId});
  factory PlannedWorkout.fromJson(Json json) => PlannedWorkout(date: json['date'] as String, name: json['name'] as String, done: json['done'] as bool, workoutId: json['workoutId'] == null ? null : json['workoutId'] as String);
  final String date;
  final String name;
  final bool done;
  final String? workoutId;
  Json toJson() => {'date': date, 'name': name, 'done': done, 'workoutId': workoutId};
  PlannedWorkout copyWith({String? date, String? name, bool? done, Object? workoutId = _keep}) => PlannedWorkout(date: date ?? this.date, name: name ?? this.name, done: done ?? this.done, workoutId: identical(workoutId, _keep) ? this.workoutId : workoutId as String?);
}

final class AssistantState {
  const AssistantState({required this.available, required this.enabled, required this.allow, required this.model, required this.spentUsd, required this.budgetUsd, required this.weekly});
  factory AssistantState.fromJson(Json json) => AssistantState(available: json['available'] as bool, enabled: json['enabled'] as bool, allow: AssistantAllow.fromJson(json['allow'] as Json), model: json['model'] == null ? null : json['model'] as String, spentUsd: (json['spentUsd'] as num).toDouble(), budgetUsd: (json['budgetUsd'] as num).toDouble(), weekly: AssistantWeekly.fromJson(json['weekly'] as Json));
  final bool available;
  final bool enabled;
  final AssistantAllow allow;
  final String? model;
  final double spentUsd;
  final double budgetUsd;
  final AssistantWeekly weekly;
  Json toJson() => {'available': available, 'enabled': enabled, 'allow': allow.toJson(), 'model': model, 'spentUsd': _number(spentUsd), 'budgetUsd': _number(budgetUsd), 'weekly': weekly.toJson()};
  AssistantState copyWith({bool? available, bool? enabled, AssistantAllow? allow, Object? model = _keep, double? spentUsd, double? budgetUsd, AssistantWeekly? weekly}) => AssistantState(available: available ?? this.available, enabled: enabled ?? this.enabled, allow: allow ?? this.allow, model: identical(model, _keep) ? this.model : model as String?, spentUsd: spentUsd ?? this.spentUsd, budgetUsd: budgetUsd ?? this.budgetUsd, weekly: weekly ?? this.weekly);
}

final class AssistantAllow {
  const AssistantAllow({required this.plan, required this.habits, required this.training, required this.nutrition, required this.shopping, required this.mood, required this.journal, required this.body, required this.screen, required this.coding});
  factory AssistantAllow.fromJson(Json json) => AssistantAllow(plan: json['plan'] as bool, habits: json['habits'] as bool, training: json['training'] as bool, nutrition: json['nutrition'] as bool, shopping: json['shopping'] as bool, mood: json['mood'] as bool, journal: json['journal'] as bool, body: json['body'] as bool, screen: json['screen'] as bool, coding: json['coding'] as bool);
  final bool plan;
  final bool habits;
  final bool training;
  final bool nutrition;
  final bool shopping;
  final bool mood;
  final bool journal;
  final bool body;
  final bool screen;
  final bool coding;
  Json toJson() => {'plan': plan, 'habits': habits, 'training': training, 'nutrition': nutrition, 'shopping': shopping, 'mood': mood, 'journal': journal, 'body': body, 'screen': screen, 'coding': coding};
  AssistantAllow copyWith({bool? plan, bool? habits, bool? training, bool? nutrition, bool? shopping, bool? mood, bool? journal, bool? body, bool? screen, bool? coding}) => AssistantAllow(plan: plan ?? this.plan, habits: habits ?? this.habits, training: training ?? this.training, nutrition: nutrition ?? this.nutrition, shopping: shopping ?? this.shopping, mood: mood ?? this.mood, journal: journal ?? this.journal, body: body ?? this.body, screen: screen ?? this.screen, coding: coding ?? this.coding);
}

final class AssistantWeekly {
  const AssistantWeekly({required this.on, required this.time});
  factory AssistantWeekly.fromJson(Json json) => AssistantWeekly(on: json['on'] as bool, time: json['time'] as String);
  final bool on;
  final String time;
  Json toJson() => {'on': on, 'time': time};
  AssistantWeekly copyWith({bool? on, String? time}) => AssistantWeekly(on: on ?? this.on, time: time ?? this.time);
}

final class AssistantSettingsInput {
  const AssistantSettingsInput({required this.enabled, required this.allow});
  factory AssistantSettingsInput.fromJson(Json json) => AssistantSettingsInput(enabled: json['enabled'] as bool, allow: AssistantAllowInput.fromJson(json['allow'] as Json));
  final bool enabled;
  final AssistantAllowInput allow;
  Json toJson() => {'enabled': enabled, 'allow': allow.toJson()};
  AssistantSettingsInput copyWith({bool? enabled, AssistantAllowInput? allow}) => AssistantSettingsInput(enabled: enabled ?? this.enabled, allow: allow ?? this.allow);
}

final class AssistantAllowInput {
  const AssistantAllowInput({required this.plan, required this.habits, required this.training, required this.nutrition, required this.shopping, required this.mood, required this.journal, this.body, this.screen, this.coding});
  factory AssistantAllowInput.fromJson(Json json) => AssistantAllowInput(plan: json['plan'] as bool, habits: json['habits'] as bool, training: json['training'] as bool, nutrition: json['nutrition'] as bool, shopping: json['shopping'] as bool, mood: json['mood'] as bool, journal: json['journal'] as bool, body: json['body'] == null ? null : json['body'] as bool, screen: json['screen'] == null ? null : json['screen'] as bool, coding: json['coding'] == null ? null : json['coding'] as bool);
  final bool plan;
  final bool habits;
  final bool training;
  final bool nutrition;
  final bool shopping;
  final bool mood;
  final bool journal;
  final bool? body;
  final bool? screen;
  final bool? coding;
  Json toJson() => {'plan': plan, 'habits': habits, 'training': training, 'nutrition': nutrition, 'shopping': shopping, 'mood': mood, 'journal': journal, if (body != null) 'body': body, if (screen != null) 'screen': screen, if (coding != null) 'coding': coding};
  AssistantAllowInput copyWith({bool? plan, bool? habits, bool? training, bool? nutrition, bool? shopping, bool? mood, bool? journal, Object? body = _keep, Object? screen = _keep, Object? coding = _keep}) => AssistantAllowInput(plan: plan ?? this.plan, habits: habits ?? this.habits, training: training ?? this.training, nutrition: nutrition ?? this.nutrition, shopping: shopping ?? this.shopping, mood: mood ?? this.mood, journal: journal ?? this.journal, body: identical(body, _keep) ? this.body : body as bool?, screen: identical(screen, _keep) ? this.screen : screen as bool?, coding: identical(coding, _keep) ? this.coding : coding as bool?);
}

final class ConversationList {
  const ConversationList({required this.items});
  factory ConversationList.fromJson(Json json) => ConversationList(items: [for (final item in json['items'] as List) Conversation.fromJson(item as Json)]);
  final List<Conversation> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ConversationList copyWith({List<Conversation>? items}) => ConversationList(items: items ?? this.items);
}

final class Conversation {
  const Conversation({required this.id, required this.title, required this.open, required this.createdAt, required this.lastMessageAt});
  factory Conversation.fromJson(Json json) => Conversation(id: json['id'] as String, title: json['title'] as String, open: json['open'] as bool, createdAt: json['createdAt'] as String, lastMessageAt: json['lastMessageAt'] as String);
  final String id;
  final String title;
  final bool open;
  final String createdAt;
  final String lastMessageAt;
  Json toJson() => {'id': id, 'title': title, 'open': open, 'createdAt': createdAt, 'lastMessageAt': lastMessageAt};
  Conversation copyWith({String? id, String? title, bool? open, String? createdAt, String? lastMessageAt}) => Conversation(id: id ?? this.id, title: title ?? this.title, open: open ?? this.open, createdAt: createdAt ?? this.createdAt, lastMessageAt: lastMessageAt ?? this.lastMessageAt);
}

final class ConversationView {
  const ConversationView({required this.conversation, required this.messages, required this.running});
  factory ConversationView.fromJson(Json json) => ConversationView(conversation: Conversation.fromJson(json['conversation'] as Json), messages: [for (final item in json['messages'] as List) AssistantMessage.fromJson(item as Json)], running: json['running'] as bool);
  final Conversation conversation;
  final List<AssistantMessage> messages;
  final bool running;
  Json toJson() => {'conversation': conversation.toJson(), 'messages': [for (final item in messages) item.toJson()], 'running': running};
  ConversationView copyWith({Conversation? conversation, List<AssistantMessage>? messages, bool? running}) => ConversationView(conversation: conversation ?? this.conversation, messages: messages ?? this.messages, running: running ?? this.running);
}

final class AssistantMessage {
  const AssistantMessage({required this.id, required this.role, required this.text, required this.actions, required this.crisis, required this.stopped, required this.createdAt});
  factory AssistantMessage.fromJson(Json json) => AssistantMessage(id: json['id'] as String, role: MessageRole.of(json['role']), text: json['text'] as String, actions: [for (final item in json['actions'] as List) AssistantAction.fromJson(item as Json)], crisis: json['crisis'] as bool, stopped: json['stopped'] == null ? null : StoppedReason.of(json['stopped']), createdAt: json['createdAt'] as String);
  final String id;
  final MessageRole role;
  final String text;
  final List<AssistantAction> actions;
  final bool crisis;
  final StoppedReason? stopped;
  final String createdAt;
  Json toJson() => {'id': id, 'role': role.wire, 'text': text, 'actions': [for (final item in actions) item.toJson()], 'crisis': crisis, 'stopped': stopped == null ? null : stopped!.wire, 'createdAt': createdAt};
  AssistantMessage copyWith({String? id, MessageRole? role, String? text, List<AssistantAction>? actions, bool? crisis, Object? stopped = _keep, String? createdAt}) => AssistantMessage(id: id ?? this.id, role: role ?? this.role, text: text ?? this.text, actions: actions ?? this.actions, crisis: crisis ?? this.crisis, stopped: identical(stopped, _keep) ? this.stopped : stopped as StoppedReason?, createdAt: createdAt ?? this.createdAt);
}

final class AssistantAction {
  const AssistantAction({required this.id, required this.proposal, required this.status, required this.createdAt, required this.decidedAt});
  factory AssistantAction.fromJson(Json json) => AssistantAction(id: json['id'] as String, proposal: AssistantProposal.fromJson(json['proposal'] as Json), status: ActionStatus.of(json['status']), createdAt: json['createdAt'] as String, decidedAt: json['decidedAt'] == null ? null : json['decidedAt'] as String);
  final String id;
  final AssistantProposal proposal;
  final ActionStatus status;
  final String createdAt;
  final String? decidedAt;
  Json toJson() => {'id': id, 'proposal': proposal.toJson(), 'status': status.wire, 'createdAt': createdAt, 'decidedAt': decidedAt};
  AssistantAction copyWith({String? id, AssistantProposal? proposal, ActionStatus? status, String? createdAt, Object? decidedAt = _keep}) => AssistantAction(id: id ?? this.id, proposal: proposal ?? this.proposal, status: status ?? this.status, createdAt: createdAt ?? this.createdAt, decidedAt: identical(decidedAt, _keep) ? this.decidedAt : decidedAt as String?);
}

final class AssistantProposalPlan extends AssistantProposal {
  const AssistantProposalPlan({required this.items});
  factory AssistantProposalPlan.fromJson(Json json) => AssistantProposalPlan(items: [for (final item in json['items'] as List) PlannerItemInput.fromJson(item as Json)]);
  final List<PlannerItemInput> items;
  @override
  Json toJson() => {'kind': 'plan', 'items': [for (final item in items) item.toJson()]};
  AssistantProposalPlan copyWith({List<PlannerItemInput>? items}) => AssistantProposalPlan(items: items ?? this.items);
}

final class AssistantProposalHabit extends AssistantProposal {
  const AssistantProposalHabit({required this.habit});
  factory AssistantProposalHabit.fromJson(Json json) => AssistantProposalHabit(habit: ProposedHabit.fromJson(json['habit'] as Json));
  final ProposedHabit habit;
  @override
  Json toJson() => {'kind': 'habit', 'habit': habit.toJson()};
  AssistantProposalHabit copyWith({ProposedHabit? habit}) => AssistantProposalHabit(habit: habit ?? this.habit);
}

final class AssistantProposalMeal extends AssistantProposal {
  const AssistantProposalMeal({required this.date, required this.meal, required this.foods});
  factory AssistantProposalMeal.fromJson(Json json) => AssistantProposalMeal(date: json['date'] as String, meal: MealSlot.of(json['meal']), foods: [for (final item in json['foods'] as List) ProposedFood.fromJson(item as Json)]);
  final String date;
  final MealSlot meal;
  final List<ProposedFood> foods;
  @override
  Json toJson() => {'kind': 'meal', 'date': date, 'meal': meal.wire, 'foods': [for (final item in foods) item.toJson()]};
  AssistantProposalMeal copyWith({String? date, MealSlot? meal, List<ProposedFood>? foods}) => AssistantProposalMeal(date: date ?? this.date, meal: meal ?? this.meal, foods: foods ?? this.foods);
}

final class AssistantProposalShopping extends AssistantProposal {
  const AssistantProposalShopping({required this.items});
  factory AssistantProposalShopping.fromJson(Json json) => AssistantProposalShopping(items: [for (final item in json['items'] as List) ProposedShoppingItem.fromJson(item as Json)]);
  final List<ProposedShoppingItem> items;
  @override
  Json toJson() => {'kind': 'shopping', 'items': [for (final item in items) item.toJson()]};
  AssistantProposalShopping copyWith({List<ProposedShoppingItem>? items}) => AssistantProposalShopping(items: items ?? this.items);
}

final class AssistantProposalExercise extends AssistantProposal {
  const AssistantProposalExercise({required this.exercise});
  factory AssistantProposalExercise.fromJson(Json json) => AssistantProposalExercise(exercise: ExerciseInput.fromJson(json['exercise'] as Json));
  final ExerciseInput exercise;
  @override
  Json toJson() => {'kind': 'exercise', 'exercise': exercise.toJson()};
  AssistantProposalExercise copyWith({ExerciseInput? exercise}) => AssistantProposalExercise(exercise: exercise ?? this.exercise);
}

final class AssistantProposalProgram extends AssistantProposal {
  const AssistantProposalProgram({required this.program});
  factory AssistantProposalProgram.fromJson(Json json) => AssistantProposalProgram(program: ProposedProgram.fromJson(json['program'] as Json));
  final ProposedProgram program;
  @override
  Json toJson() => {'kind': 'program', 'program': program.toJson()};
  AssistantProposalProgram copyWith({ProposedProgram? program}) => AssistantProposalProgram(program: program ?? this.program);
}

final class AssistantProposalRecipe extends AssistantProposal {
  const AssistantProposalRecipe({required this.recipe});
  factory AssistantProposalRecipe.fromJson(Json json) => AssistantProposalRecipe(recipe: ProposedRecipe.fromJson(json['recipe'] as Json));
  final ProposedRecipe recipe;
  @override
  Json toJson() => {'kind': 'recipe', 'recipe': recipe.toJson()};
  AssistantProposalRecipe copyWith({ProposedRecipe? recipe}) => AssistantProposalRecipe(recipe: recipe ?? this.recipe);
}

final class ProposedHabit {
  const ProposedHabit({required this.name, required this.kind, required this.area, required this.unit, required this.target, required this.minimalTarget, required this.cue, required this.minimalLabel, required this.schedule});
  factory ProposedHabit.fromJson(Json json) => ProposedHabit(name: json['name'] as String, kind: HabitKind.of(json['kind']), area: Area.of(json['area']), unit: json['unit'] == null ? null : json['unit'] as String, target: json['target'] == null ? null : (json['target'] as num).toDouble(), minimalTarget: json['minimalTarget'] == null ? null : (json['minimalTarget'] as num).toDouble(), cue: json['cue'] == null ? null : json['cue'] as String, minimalLabel: json['minimalLabel'] == null ? null : json['minimalLabel'] as String, schedule: HabitSchedule.fromJson(json['schedule'] as Json));
  final String name;
  final HabitKind kind;
  final Area area;
  final String? unit;
  final double? target;
  final double? minimalTarget;
  final String? cue;
  final String? minimalLabel;
  final HabitSchedule schedule;
  Json toJson() => {'name': name, 'kind': kind.wire, 'area': area.wire, 'unit': unit, 'target': target == null ? null : _number(target!), 'minimalTarget': minimalTarget == null ? null : _number(minimalTarget!), 'cue': cue, 'minimalLabel': minimalLabel, 'schedule': schedule.toJson()};
  ProposedHabit copyWith({String? name, HabitKind? kind, Area? area, Object? unit = _keep, Object? target = _keep, Object? minimalTarget = _keep, Object? cue = _keep, Object? minimalLabel = _keep, HabitSchedule? schedule}) => ProposedHabit(name: name ?? this.name, kind: kind ?? this.kind, area: area ?? this.area, unit: identical(unit, _keep) ? this.unit : unit as String?, target: identical(target, _keep) ? this.target : (target as num?)?.toDouble(), minimalTarget: identical(minimalTarget, _keep) ? this.minimalTarget : (minimalTarget as num?)?.toDouble(), cue: identical(cue, _keep) ? this.cue : cue as String?, minimalLabel: identical(minimalLabel, _keep) ? this.minimalLabel : minimalLabel as String?, schedule: schedule ?? this.schedule);
}

final class ProposedFood {
  const ProposedFood({required this.foodId, required this.name, required this.grams, required this.kcal, required this.proteinG, required this.fatG, required this.carbsG});
  factory ProposedFood.fromJson(Json json) => ProposedFood(foodId: json['foodId'] == null ? null : json['foodId'] as String, name: json['name'] as String, grams: json['grams'] == null ? null : (json['grams'] as num).toDouble(), kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), fatG: (json['fatG'] as num).toDouble(), carbsG: (json['carbsG'] as num).toDouble());
  final String? foodId;
  final String name;
  final double? grams;
  final double kcal;
  final double proteinG;
  final double fatG;
  final double carbsG;
  Json toJson() => {'foodId': foodId, 'name': name, 'grams': grams == null ? null : _number(grams!), 'kcal': _number(kcal), 'proteinG': _number(proteinG), 'fatG': _number(fatG), 'carbsG': _number(carbsG)};
  ProposedFood copyWith({Object? foodId = _keep, String? name, Object? grams = _keep, double? kcal, double? proteinG, double? fatG, double? carbsG}) => ProposedFood(foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, name: name ?? this.name, grams: identical(grams, _keep) ? this.grams : (grams as num?)?.toDouble(), kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, fatG: fatG ?? this.fatG, carbsG: carbsG ?? this.carbsG);
}

final class ProposedShoppingItem {
  const ProposedShoppingItem({required this.name, required this.foodId, required this.category, required this.grams, required this.measure});
  factory ProposedShoppingItem.fromJson(Json json) => ProposedShoppingItem(name: json['name'] as String, foodId: json['foodId'] == null ? null : json['foodId'] as String, category: json['category'] == null ? null : FoodCategory.of(json['category']), grams: json['grams'] == null ? null : (json['grams'] as num).toDouble(), measure: json['measure'] == null ? null : KitchenMeasure.fromJson(json['measure'] as Json));
  final String name;
  final String? foodId;
  final FoodCategory? category;
  final double? grams;
  final KitchenMeasure? measure;
  Json toJson() => {'name': name, 'foodId': foodId, 'category': category == null ? null : category!.wire, 'grams': grams == null ? null : _number(grams!), 'measure': measure == null ? null : measure!.toJson()};
  ProposedShoppingItem copyWith({String? name, Object? foodId = _keep, Object? category = _keep, Object? grams = _keep, Object? measure = _keep}) => ProposedShoppingItem(name: name ?? this.name, foodId: identical(foodId, _keep) ? this.foodId : foodId as String?, category: identical(category, _keep) ? this.category : category as FoodCategory?, grams: identical(grams, _keep) ? this.grams : (grams as num?)?.toDouble(), measure: identical(measure, _keep) ? this.measure : measure as KitchenMeasure?);
}

final class ProposedProgram {
  const ProposedProgram({required this.name, required this.note, required this.days});
  factory ProposedProgram.fromJson(Json json) => ProposedProgram(name: json['name'] as String, note: json['note'] == null ? null : json['note'] as String, days: [for (final item in json['days'] as List) ProposedProgramDay.fromJson(item as Json)]);
  final String name;
  final String? note;
  final List<ProposedProgramDay> days;
  Json toJson() => {'name': name, 'note': note, 'days': [for (final item in days) item.toJson()]};
  ProposedProgram copyWith({String? name, Object? note = _keep, List<ProposedProgramDay>? days}) => ProposedProgram(name: name ?? this.name, note: identical(note, _keep) ? this.note : note as String?, days: days ?? this.days);
}

final class ProposedProgramDay {
  const ProposedProgramDay({required this.name, required this.weekdays, required this.exercises});
  factory ProposedProgramDay.fromJson(Json json) => ProposedProgramDay(name: json['name'] as String, weekdays: [for (final item in json['weekdays'] as List) (item as num).toInt()], exercises: [for (final item in json['exercises'] as List) ProposedProgramExercise.fromJson(item as Json)]);
  final String name;
  final List<int> weekdays;
  final List<ProposedProgramExercise> exercises;
  Json toJson() => {'name': name, 'weekdays': weekdays, 'exercises': [for (final item in exercises) item.toJson()]};
  ProposedProgramDay copyWith({String? name, List<int>? weekdays, List<ProposedProgramExercise>? exercises}) => ProposedProgramDay(name: name ?? this.name, weekdays: weekdays ?? this.weekdays, exercises: exercises ?? this.exercises);
}

final class ProposedProgramExercise {
  const ProposedProgramExercise({required this.exerciseId, required this.name, required this.tracking, required this.supersetGroup, required this.note, required this.sets, required this.repMin, required this.repMax, required this.targetRir, required this.restSec, required this.progression});
  factory ProposedProgramExercise.fromJson(Json json) => ProposedProgramExercise(exerciseId: json['exerciseId'] as String, name: json['name'] as String, tracking: Tracking.of(json['tracking']), supersetGroup: json['supersetGroup'] == null ? null : (json['supersetGroup'] as num).toInt(), note: json['note'] == null ? null : json['note'] as String, sets: (json['sets'] as num).toInt(), repMin: (json['repMin'] as num).toInt(), repMax: (json['repMax'] as num).toInt(), targetRir: json['targetRir'] == null ? null : (json['targetRir'] as num).toInt(), restSec: json['restSec'] == null ? null : (json['restSec'] as num).toInt(), progression: Progression.fromJson(json['progression'] as Json));
  final String exerciseId;
  final String name;
  final Tracking tracking;
  final int? supersetGroup;
  final String? note;
  final int sets;
  final int repMin;
  final int repMax;
  final int? targetRir;
  final int? restSec;
  final Progression progression;
  Json toJson() => {'exerciseId': exerciseId, 'name': name, 'tracking': tracking.wire, 'supersetGroup': supersetGroup, 'note': note, 'sets': sets, 'repMin': repMin, 'repMax': repMax, 'targetRir': targetRir, 'restSec': restSec, 'progression': progression.toJson()};
  ProposedProgramExercise copyWith({String? exerciseId, String? name, Tracking? tracking, Object? supersetGroup = _keep, Object? note = _keep, int? sets, int? repMin, int? repMax, Object? targetRir = _keep, Object? restSec = _keep, Progression? progression}) => ProposedProgramExercise(exerciseId: exerciseId ?? this.exerciseId, name: name ?? this.name, tracking: tracking ?? this.tracking, supersetGroup: identical(supersetGroup, _keep) ? this.supersetGroup : supersetGroup as int?, note: identical(note, _keep) ? this.note : note as String?, sets: sets ?? this.sets, repMin: repMin ?? this.repMin, repMax: repMax ?? this.repMax, targetRir: identical(targetRir, _keep) ? this.targetRir : targetRir as int?, restSec: identical(restSec, _keep) ? this.restSec : restSec as int?, progression: progression ?? this.progression);
}

final class ProposedRecipe {
  const ProposedRecipe({required this.name, required this.ingredients, required this.steps, required this.minutes, required this.servings, required this.portion});
  factory ProposedRecipe.fromJson(Json json) => ProposedRecipe(name: json['name'] as String, ingredients: [for (final item in json['ingredients'] as List) ProposedIngredient.fromJson(item as Json)], steps: [for (final item in json['steps'] as List) RecipeStep.fromJson(item as Json)], minutes: json['minutes'] == null ? null : (json['minutes'] as num).toInt(), servings: (json['servings'] as num).toInt(), portion: ProposedPortion.fromJson(json['portion'] as Json));
  final String name;
  final List<ProposedIngredient> ingredients;
  final List<RecipeStep> steps;
  final int? minutes;
  final int servings;
  final ProposedPortion portion;
  Json toJson() => {'name': name, 'ingredients': [for (final item in ingredients) item.toJson()], 'steps': [for (final item in steps) item.toJson()], 'minutes': minutes, 'servings': servings, 'portion': portion.toJson()};
  ProposedRecipe copyWith({String? name, List<ProposedIngredient>? ingredients, List<RecipeStep>? steps, Object? minutes = _keep, int? servings, ProposedPortion? portion}) => ProposedRecipe(name: name ?? this.name, ingredients: ingredients ?? this.ingredients, steps: steps ?? this.steps, minutes: identical(minutes, _keep) ? this.minutes : minutes as int?, servings: servings ?? this.servings, portion: portion ?? this.portion);
}

final class ProposedIngredient {
  const ProposedIngredient({required this.foodId, required this.name, required this.grams, required this.measure});
  factory ProposedIngredient.fromJson(Json json) => ProposedIngredient(foodId: json['foodId'] as String, name: json['name'] as String, grams: (json['grams'] as num).toDouble(), measure: json['measure'] == null ? null : KitchenMeasure.fromJson(json['measure'] as Json));
  final String foodId;
  final String name;
  final double grams;
  final KitchenMeasure? measure;
  Json toJson() => {'foodId': foodId, 'name': name, 'grams': _number(grams), 'measure': measure == null ? null : measure!.toJson()};
  ProposedIngredient copyWith({String? foodId, String? name, double? grams, Object? measure = _keep}) => ProposedIngredient(foodId: foodId ?? this.foodId, name: name ?? this.name, grams: grams ?? this.grams, measure: identical(measure, _keep) ? this.measure : measure as KitchenMeasure?);
}

final class AssistantEventText extends AssistantEvent {
  const AssistantEventText({required this.text});
  factory AssistantEventText.fromJson(Json json) => AssistantEventText(text: json['text'] as String);
  final String text;
  @override
  Json toJson() => {'type': 'text', 'text': text};
  AssistantEventText copyWith({String? text}) => AssistantEventText(text: text ?? this.text);
}

final class AssistantEventTool extends AssistantEvent {
  const AssistantEventTool({required this.name});
  factory AssistantEventTool.fromJson(Json json) => AssistantEventTool(name: json['name'] as String);
  final String name;
  @override
  Json toJson() => {'type': 'tool', 'name': name};
  AssistantEventTool copyWith({String? name}) => AssistantEventTool(name: name ?? this.name);
}

final class AssistantEventAction extends AssistantEvent {
  const AssistantEventAction({required this.action});
  factory AssistantEventAction.fromJson(Json json) => AssistantEventAction(action: AssistantAction.fromJson(json['action'] as Json));
  final AssistantAction action;
  @override
  Json toJson() => {'type': 'action', 'action': action.toJson()};
  AssistantEventAction copyWith({AssistantAction? action}) => AssistantEventAction(action: action ?? this.action);
}

final class AssistantEventCrisis extends AssistantEvent {
  const AssistantEventCrisis();
  factory AssistantEventCrisis.fromJson(Json json) => const AssistantEventCrisis();
  @override
  Json toJson() => {'type': 'crisis'};
}

final class AssistantEventDone extends AssistantEvent {
  const AssistantEventDone({required this.message});
  factory AssistantEventDone.fromJson(Json json) => AssistantEventDone(message: AssistantMessage.fromJson(json['message'] as Json));
  final AssistantMessage message;
  @override
  Json toJson() => {'type': 'done', 'message': message.toJson()};
  AssistantEventDone copyWith({AssistantMessage? message}) => AssistantEventDone(message: message ?? this.message);
}

final class AssistantEventFailed extends AssistantEvent {
  const AssistantEventFailed({required this.code});
  factory AssistantEventFailed.fromJson(Json json) => AssistantEventFailed(code: ErrorCode.of(json['code']));
  final ErrorCode code;
  @override
  Json toJson() => {'type': 'failed', 'code': code.wire};
  AssistantEventFailed copyWith({ErrorCode? code}) => AssistantEventFailed(code: code ?? this.code);
}

final class AssistantAsk {
  const AssistantAsk({required this.id, required this.text, required this.date});
  factory AssistantAsk.fromJson(Json json) => AssistantAsk(id: json['id'] as String, text: json['text'] as String, date: json['date'] as String);
  final String id;
  final String text;
  final String date;
  Json toJson() => {'id': id, 'text': text, 'date': date};
  AssistantAsk copyWith({String? id, String? text, String? date}) => AssistantAsk(id: id ?? this.id, text: text ?? this.text, date: date ?? this.date);
}

final class ActionDecision {
  const ActionDecision({required this.accept, required this.date});
  factory ActionDecision.fromJson(Json json) => ActionDecision(accept: json['accept'] as bool, date: json['date'] as String);
  final bool accept;
  final String date;
  Json toJson() => {'accept': accept, 'date': date};
  ActionDecision copyWith({bool? accept, String? date}) => ActionDecision(accept: accept ?? this.accept, date: date ?? this.date);
}

final class AssistantSummaries {
  const AssistantSummaries({required this.day, required this.week});
  factory AssistantSummaries.fromJson(Json json) => AssistantSummaries(day: json['day'] == null ? null : AssistantSummary.fromJson(json['day'] as Json), week: json['week'] == null ? null : AssistantSummary.fromJson(json['week'] as Json));
  final AssistantSummary? day;
  final AssistantSummary? week;
  Json toJson() => {'day': day == null ? null : day!.toJson(), 'week': week == null ? null : week!.toJson()};
  AssistantSummaries copyWith({Object? day = _keep, Object? week = _keep}) => AssistantSummaries(day: identical(day, _keep) ? this.day : day as AssistantSummary?, week: identical(week, _keep) ? this.week : week as AssistantSummary?);
}

final class AssistantSummary {
  const AssistantSummary({required this.kind, required this.headline, required this.good, required this.noticed, required this.suggestions, required this.facts, required this.createdAt});
  factory AssistantSummary.fromJson(Json json) => AssistantSummary(kind: SummaryKind.of(json['kind']), headline: json['headline'] as String, good: [for (final item in json['good'] as List) item as String], noticed: [for (final item in json['noticed'] as List) item as String], suggestions: [for (final item in json['suggestions'] as List) item as String], facts: PeriodFacts.fromJson(json['facts'] as Json), createdAt: json['createdAt'] as String);
  final SummaryKind kind;
  final String headline;
  final List<String> good;
  final List<String> noticed;
  final List<String> suggestions;
  final PeriodFacts facts;
  final String createdAt;
  Json toJson() => {'kind': kind.wire, 'headline': headline, 'good': good, 'noticed': noticed, 'suggestions': suggestions, 'facts': facts.toJson(), 'createdAt': createdAt};
  AssistantSummary copyWith({SummaryKind? kind, String? headline, List<String>? good, List<String>? noticed, List<String>? suggestions, PeriodFacts? facts, String? createdAt}) => AssistantSummary(kind: kind ?? this.kind, headline: headline ?? this.headline, good: good ?? this.good, noticed: noticed ?? this.noticed, suggestions: suggestions ?? this.suggestions, facts: facts ?? this.facts, createdAt: createdAt ?? this.createdAt);
}

final class PeriodFacts {
  const PeriodFacts({required this.from, required this.to, required this.habits, required this.tasks, required this.training, required this.weight, required this.nutrition, required this.mood, required this.journal, required this.sleep, required this.steps});
  factory PeriodFacts.fromJson(Json json) => PeriodFacts(from: json['from'] as String, to: json['to'] as String, habits: json['habits'] == null ? null : HabitFacts.fromJson(json['habits'] as Json), tasks: json['tasks'] == null ? null : TaskFacts.fromJson(json['tasks'] as Json), training: json['training'] == null ? null : TrainingFacts.fromJson(json['training'] as Json), weight: json['weight'] == null ? null : WeightFacts.fromJson(json['weight'] as Json), nutrition: json['nutrition'] == null ? null : NutritionFacts.fromJson(json['nutrition'] as Json), mood: json['mood'] == null ? null : MoodFacts.fromJson(json['mood'] as Json), journal: json['journal'] == null ? null : JournalFacts.fromJson(json['journal'] as Json), sleep: json['sleep'] == null ? null : SleepFacts.fromJson(json['sleep'] as Json), steps: json['steps'] == null ? null : StepFacts.fromJson(json['steps'] as Json));
  final String from;
  final String to;
  final HabitFacts? habits;
  final TaskFacts? tasks;
  final TrainingFacts? training;
  final WeightFacts? weight;
  final NutritionFacts? nutrition;
  final MoodFacts? mood;
  final JournalFacts? journal;
  final SleepFacts? sleep;
  final StepFacts? steps;
  Json toJson() => {'from': from, 'to': to, 'habits': habits == null ? null : habits!.toJson(), 'tasks': tasks == null ? null : tasks!.toJson(), 'training': training == null ? null : training!.toJson(), 'weight': weight == null ? null : weight!.toJson(), 'nutrition': nutrition == null ? null : nutrition!.toJson(), 'mood': mood == null ? null : mood!.toJson(), 'journal': journal == null ? null : journal!.toJson(), 'sleep': sleep == null ? null : sleep!.toJson(), 'steps': steps == null ? null : steps!.toJson()};
  PeriodFacts copyWith({String? from, String? to, Object? habits = _keep, Object? tasks = _keep, Object? training = _keep, Object? weight = _keep, Object? nutrition = _keep, Object? mood = _keep, Object? journal = _keep, Object? sleep = _keep, Object? steps = _keep}) => PeriodFacts(from: from ?? this.from, to: to ?? this.to, habits: identical(habits, _keep) ? this.habits : habits as HabitFacts?, tasks: identical(tasks, _keep) ? this.tasks : tasks as TaskFacts?, training: identical(training, _keep) ? this.training : training as TrainingFacts?, weight: identical(weight, _keep) ? this.weight : weight as WeightFacts?, nutrition: identical(nutrition, _keep) ? this.nutrition : nutrition as NutritionFacts?, mood: identical(mood, _keep) ? this.mood : mood as MoodFacts?, journal: identical(journal, _keep) ? this.journal : journal as JournalFacts?, sleep: identical(sleep, _keep) ? this.sleep : sleep as SleepFacts?, steps: identical(steps, _keep) ? this.steps : steps as StepFacts?);
}

final class HabitFacts {
  const HabitFacts({required this.kept, required this.expected});
  factory HabitFacts.fromJson(Json json) => HabitFacts(kept: (json['kept'] as num).toInt(), expected: (json['expected'] as num).toInt());
  final int kept;
  final int expected;
  Json toJson() => {'kept': kept, 'expected': expected};
  HabitFacts copyWith({int? kept, int? expected}) => HabitFacts(kept: kept ?? this.kept, expected: expected ?? this.expected);
}

final class TaskFacts {
  const TaskFacts({required this.done, required this.open});
  factory TaskFacts.fromJson(Json json) => TaskFacts(done: (json['done'] as num).toInt(), open: (json['open'] as num).toInt());
  final int done;
  final int open;
  Json toJson() => {'done': done, 'open': open};
  TaskFacts copyWith({int? done, int? open}) => TaskFacts(done: done ?? this.done, open: open ?? this.open);
}

final class TrainingFacts {
  const TrainingFacts({required this.workouts, required this.sets, required this.volumeKg});
  factory TrainingFacts.fromJson(Json json) => TrainingFacts(workouts: (json['workouts'] as num).toInt(), sets: (json['sets'] as num).toInt(), volumeKg: (json['volumeKg'] as num).toDouble());
  final int workouts;
  final int sets;
  final double volumeKg;
  Json toJson() => {'workouts': workouts, 'sets': sets, 'volumeKg': _number(volumeKg)};
  TrainingFacts copyWith({int? workouts, int? sets, double? volumeKg}) => TrainingFacts(workouts: workouts ?? this.workouts, sets: sets ?? this.sets, volumeKg: volumeKg ?? this.volumeKg);
}

final class WeightFacts {
  const WeightFacts({required this.trendKg, required this.perWeekKg});
  factory WeightFacts.fromJson(Json json) => WeightFacts(trendKg: (json['trendKg'] as num).toDouble(), perWeekKg: json['perWeekKg'] == null ? null : (json['perWeekKg'] as num).toDouble());
  final double trendKg;
  final double? perWeekKg;
  Json toJson() => {'trendKg': _number(trendKg), 'perWeekKg': perWeekKg == null ? null : _number(perWeekKg!)};
  WeightFacts copyWith({double? trendKg, Object? perWeekKg = _keep}) => WeightFacts(trendKg: trendKg ?? this.trendKg, perWeekKg: identical(perWeekKg, _keep) ? this.perWeekKg : (perWeekKg as num?)?.toDouble());
}

final class NutritionFacts {
  const NutritionFacts({required this.days, required this.kcal, required this.proteinG, required this.targetKcal, required this.targetProteinG});
  factory NutritionFacts.fromJson(Json json) => NutritionFacts(days: (json['days'] as num).toInt(), kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), targetKcal: json['targetKcal'] == null ? null : (json['targetKcal'] as num).toDouble(), targetProteinG: json['targetProteinG'] == null ? null : (json['targetProteinG'] as num).toDouble());
  final int days;
  final double kcal;
  final double proteinG;
  final double? targetKcal;
  final double? targetProteinG;
  Json toJson() => {'days': days, 'kcal': _number(kcal), 'proteinG': _number(proteinG), 'targetKcal': targetKcal == null ? null : _number(targetKcal!), 'targetProteinG': targetProteinG == null ? null : _number(targetProteinG!)};
  NutritionFacts copyWith({int? days, double? kcal, double? proteinG, Object? targetKcal = _keep, Object? targetProteinG = _keep}) => NutritionFacts(days: days ?? this.days, kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, targetKcal: identical(targetKcal, _keep) ? this.targetKcal : (targetKcal as num?)?.toDouble(), targetProteinG: identical(targetProteinG, _keep) ? this.targetProteinG : (targetProteinG as num?)?.toDouble());
}

final class MoodFacts {
  const MoodFacts({required this.checkins, required this.mood, required this.energy, required this.stress, required this.sleepHours});
  factory MoodFacts.fromJson(Json json) => MoodFacts(checkins: (json['checkins'] as num).toInt(), mood: (json['mood'] as num).toDouble(), energy: json['energy'] == null ? null : (json['energy'] as num).toDouble(), stress: json['stress'] == null ? null : (json['stress'] as num).toDouble(), sleepHours: json['sleepHours'] == null ? null : (json['sleepHours'] as num).toDouble());
  final int checkins;
  final double mood;
  final double? energy;
  final double? stress;
  final double? sleepHours;
  Json toJson() => {'checkins': checkins, 'mood': _number(mood), 'energy': energy == null ? null : _number(energy!), 'stress': stress == null ? null : _number(stress!), 'sleepHours': sleepHours == null ? null : _number(sleepHours!)};
  MoodFacts copyWith({int? checkins, double? mood, Object? energy = _keep, Object? stress = _keep, Object? sleepHours = _keep}) => MoodFacts(checkins: checkins ?? this.checkins, mood: mood ?? this.mood, energy: identical(energy, _keep) ? this.energy : (energy as num?)?.toDouble(), stress: identical(stress, _keep) ? this.stress : (stress as num?)?.toDouble(), sleepHours: identical(sleepHours, _keep) ? this.sleepHours : (sleepHours as num?)?.toDouble());
}

final class JournalFacts {
  const JournalFacts({required this.entries});
  factory JournalFacts.fromJson(Json json) => JournalFacts(entries: (json['entries'] as num).toInt());
  final int entries;
  Json toJson() => {'entries': entries};
  JournalFacts copyWith({int? entries}) => JournalFacts(entries: entries ?? this.entries);
}

final class SleepFacts {
  const SleepFacts({required this.nights, required this.hours, required this.usual});
  factory SleepFacts.fromJson(Json json) => SleepFacts(nights: (json['nights'] as num).toInt(), hours: (json['hours'] as num).toDouble(), usual: json['usual'] == null ? null : UsualHours.fromJson(json['usual'] as Json));
  final int nights;
  final double hours;
  final UsualHours? usual;
  Json toJson() => {'nights': nights, 'hours': _number(hours), 'usual': usual == null ? null : usual!.toJson()};
  SleepFacts copyWith({int? nights, double? hours, Object? usual = _keep}) => SleepFacts(nights: nights ?? this.nights, hours: hours ?? this.hours, usual: identical(usual, _keep) ? this.usual : usual as UsualHours?);
}

final class UsualHours {
  const UsualHours({required this.low, required this.high});
  factory UsualHours.fromJson(Json json) => UsualHours(low: (json['low'] as num).toDouble(), high: (json['high'] as num).toDouble());
  final double low;
  final double high;
  Json toJson() => {'low': _number(low), 'high': _number(high)};
  UsualHours copyWith({double? low, double? high}) => UsualHours(low: low ?? this.low, high: high ?? this.high);
}

final class StepFacts {
  const StepFacts({required this.days, required this.perDay});
  factory StepFacts.fromJson(Json json) => StepFacts(days: (json['days'] as num).toInt(), perDay: (json['perDay'] as num).toInt());
  final int days;
  final int perDay;
  Json toJson() => {'days': days, 'perDay': perDay};
  StepFacts copyWith({int? days, int? perDay}) => StepFacts(days: days ?? this.days, perDay: perDay ?? this.perDay);
}

final class WeekList {
  const WeekList({required this.items});
  factory WeekList.fromJson(Json json) => WeekList(items: [for (final item in json['items'] as List) WeekListed.fromJson(item as Json)]);
  final List<WeekListed> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  WeekList copyWith({List<WeekListed>? items}) => WeekList(items: items ?? this.items);
}

final class WeekListed {
  const WeekListed({required this.monday, required this.headline, required this.createdAt});
  factory WeekListed.fromJson(Json json) => WeekListed(monday: json['monday'] as String, headline: json['headline'] as String, createdAt: json['createdAt'] as String);
  final String monday;
  final String headline;
  final String createdAt;
  Json toJson() => {'monday': monday, 'headline': headline, 'createdAt': createdAt};
  WeekListed copyWith({String? monday, String? headline, String? createdAt}) => WeekListed(monday: monday ?? this.monday, headline: headline ?? this.headline, createdAt: createdAt ?? this.createdAt);
}

final class WeekReview {
  const WeekReview({required this.monday, required this.headline, required this.overview, required this.sections, required this.good, required this.noticed, required this.suggestions, this.time, required this.facts, required this.crisis, required this.createdAt});
  factory WeekReview.fromJson(Json json) => WeekReview(monday: json['monday'] as String, headline: json['headline'] as String, overview: json['overview'] as String, sections: [for (final item in json['sections'] as List) WeekSection.fromJson(item as Json)], good: [for (final item in json['good'] as List) item as String], noticed: [for (final item in json['noticed'] as List) item as String], suggestions: [for (final item in json['suggestions'] as List) item as String], time: json['time'] == null ? null : json['time'] as String, facts: WeekFacts.fromJson(json['facts'] as Json), crisis: json['crisis'] as bool, createdAt: json['createdAt'] as String);
  final String monday;
  final String headline;
  final String overview;
  final List<WeekSection> sections;
  final List<String> good;
  final List<String> noticed;
  final List<String> suggestions;
  final String? time;
  final WeekFacts facts;
  final bool crisis;
  final String createdAt;
  Json toJson() => {'monday': monday, 'headline': headline, 'overview': overview, 'sections': [for (final item in sections) item.toJson()], 'good': good, 'noticed': noticed, 'suggestions': suggestions, if (time != null) 'time': time, 'facts': facts.toJson(), 'crisis': crisis, 'createdAt': createdAt};
  WeekReview copyWith({String? monday, String? headline, String? overview, List<WeekSection>? sections, List<String>? good, List<String>? noticed, List<String>? suggestions, Object? time = _keep, WeekFacts? facts, bool? crisis, String? createdAt}) => WeekReview(monday: monday ?? this.monday, headline: headline ?? this.headline, overview: overview ?? this.overview, sections: sections ?? this.sections, good: good ?? this.good, noticed: noticed ?? this.noticed, suggestions: suggestions ?? this.suggestions, time: identical(time, _keep) ? this.time : time as String?, facts: facts ?? this.facts, crisis: crisis ?? this.crisis, createdAt: createdAt ?? this.createdAt);
}

final class WeekSection {
  const WeekSection({required this.area, required this.text});
  factory WeekSection.fromJson(Json json) => WeekSection(area: WeekArea.of(json['area']), text: json['text'] as String);
  final WeekArea area;
  final String text;
  Json toJson() => {'area': area.wire, 'text': text};
  WeekSection copyWith({WeekArea? area, String? text}) => WeekSection(area: area ?? this.area, text: text ?? this.text);
}

final class WeekFacts {
  const WeekFacts({required this.from, required this.to, required this.over, required this.habits, required this.tasks, required this.training, required this.weight, required this.nutrition, required this.sleep, required this.steps, required this.mood, required this.journal, required this.before, this.time});
  factory WeekFacts.fromJson(Json json) => WeekFacts(from: json['from'] as String, to: json['to'] as String, over: json['over'] as bool, habits: json['habits'] == null ? null : WeekHabits.fromJson(json['habits'] as Json), tasks: json['tasks'] == null ? null : TaskFacts.fromJson(json['tasks'] as Json), training: json['training'] == null ? null : WeekTraining.fromJson(json['training'] as Json), weight: json['weight'] == null ? null : WeightFacts.fromJson(json['weight'] as Json), nutrition: json['nutrition'] == null ? null : WeekNutrition.fromJson(json['nutrition'] as Json), sleep: json['sleep'] == null ? null : WeekSleep.fromJson(json['sleep'] as Json), steps: json['steps'] == null ? null : WeekSteps.fromJson(json['steps'] as Json), mood: json['mood'] == null ? null : WeekMood.fromJson(json['mood'] as Json), journal: json['journal'] == null ? null : JournalFacts.fromJson(json['journal'] as Json), before: json['before'] == null ? null : PeriodFacts.fromJson(json['before'] as Json), time: json['time'] == null ? null : WeekTime.fromJson(json['time'] as Json));
  final String from;
  final String to;
  final bool over;
  final WeekHabits? habits;
  final TaskFacts? tasks;
  final WeekTraining? training;
  final WeightFacts? weight;
  final WeekNutrition? nutrition;
  final WeekSleep? sleep;
  final WeekSteps? steps;
  final WeekMood? mood;
  final JournalFacts? journal;
  final PeriodFacts? before;
  final WeekTime? time;
  Json toJson() => {'from': from, 'to': to, 'over': over, 'habits': habits == null ? null : habits!.toJson(), 'tasks': tasks == null ? null : tasks!.toJson(), 'training': training == null ? null : training!.toJson(), 'weight': weight == null ? null : weight!.toJson(), 'nutrition': nutrition == null ? null : nutrition!.toJson(), 'sleep': sleep == null ? null : sleep!.toJson(), 'steps': steps == null ? null : steps!.toJson(), 'mood': mood == null ? null : mood!.toJson(), 'journal': journal == null ? null : journal!.toJson(), 'before': before == null ? null : before!.toJson(), if (time != null) 'time': time == null ? null : time!.toJson()};
  WeekFacts copyWith({String? from, String? to, bool? over, Object? habits = _keep, Object? tasks = _keep, Object? training = _keep, Object? weight = _keep, Object? nutrition = _keep, Object? sleep = _keep, Object? steps = _keep, Object? mood = _keep, Object? journal = _keep, Object? before = _keep, Object? time = _keep}) => WeekFacts(from: from ?? this.from, to: to ?? this.to, over: over ?? this.over, habits: identical(habits, _keep) ? this.habits : habits as WeekHabits?, tasks: identical(tasks, _keep) ? this.tasks : tasks as TaskFacts?, training: identical(training, _keep) ? this.training : training as WeekTraining?, weight: identical(weight, _keep) ? this.weight : weight as WeightFacts?, nutrition: identical(nutrition, _keep) ? this.nutrition : nutrition as WeekNutrition?, sleep: identical(sleep, _keep) ? this.sleep : sleep as WeekSleep?, steps: identical(steps, _keep) ? this.steps : steps as WeekSteps?, mood: identical(mood, _keep) ? this.mood : mood as WeekMood?, journal: identical(journal, _keep) ? this.journal : journal as JournalFacts?, before: identical(before, _keep) ? this.before : before as PeriodFacts?, time: identical(time, _keep) ? this.time : time as WeekTime?);
}

final class WeekHabits {
  const WeekHabits({required this.kept, required this.expected, required this.each});
  factory WeekHabits.fromJson(Json json) => WeekHabits(kept: (json['kept'] as num).toInt(), expected: (json['expected'] as num).toInt(), each: [for (final item in json['each'] as List) WeekHabit.fromJson(item as Json)]);
  final int kept;
  final int expected;
  final List<WeekHabit> each;
  Json toJson() => {'kept': kept, 'expected': expected, 'each': [for (final item in each) item.toJson()]};
  WeekHabits copyWith({int? kept, int? expected, List<WeekHabit>? each}) => WeekHabits(kept: kept ?? this.kept, expected: expected ?? this.expected, each: each ?? this.each);
}

final class WeekTraining {
  const WeekTraining({required this.workouts, required this.sets, required this.volumeKg, required this.muscles, required this.records, required this.sessions});
  factory WeekTraining.fromJson(Json json) => WeekTraining(workouts: (json['workouts'] as num).toInt(), sets: (json['sets'] as num).toInt(), volumeKg: (json['volumeKg'] as num).toDouble(), muscles: [for (final item in json['muscles'] as List) MuscleSets.fromJson(item as Json)], records: (json['records'] as num).toInt(), sessions: [for (final item in json['sessions'] as List) WeekSession.fromJson(item as Json)]);
  final int workouts;
  final int sets;
  final double volumeKg;
  final List<MuscleSets> muscles;
  final int records;
  final List<WeekSession> sessions;
  Json toJson() => {'workouts': workouts, 'sets': sets, 'volumeKg': _number(volumeKg), 'muscles': [for (final item in muscles) item.toJson()], 'records': records, 'sessions': [for (final item in sessions) item.toJson()]};
  WeekTraining copyWith({int? workouts, int? sets, double? volumeKg, List<MuscleSets>? muscles, int? records, List<WeekSession>? sessions}) => WeekTraining(workouts: workouts ?? this.workouts, sets: sets ?? this.sets, volumeKg: volumeKg ?? this.volumeKg, muscles: muscles ?? this.muscles, records: records ?? this.records, sessions: sessions ?? this.sessions);
}

final class WeekSession {
  const WeekSession({required this.date, required this.name, required this.sets, required this.volumeKg});
  factory WeekSession.fromJson(Json json) => WeekSession(date: json['date'] as String, name: json['name'] as String, sets: (json['sets'] as num).toInt(), volumeKg: (json['volumeKg'] as num).toDouble());
  final String date;
  final String name;
  final int sets;
  final double volumeKg;
  Json toJson() => {'date': date, 'name': name, 'sets': sets, 'volumeKg': _number(volumeKg)};
  WeekSession copyWith({String? date, String? name, int? sets, double? volumeKg}) => WeekSession(date: date ?? this.date, name: name ?? this.name, sets: sets ?? this.sets, volumeKg: volumeKg ?? this.volumeKg);
}

final class WeekNutrition {
  const WeekNutrition({required this.days, required this.kcal, required this.proteinG, required this.targetKcal, required this.targetProteinG});
  factory WeekNutrition.fromJson(Json json) => WeekNutrition(days: [for (final item in json['days'] as List) WeekFoodDay.fromJson(item as Json)], kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble(), targetKcal: json['targetKcal'] == null ? null : (json['targetKcal'] as num).toDouble(), targetProteinG: json['targetProteinG'] == null ? null : (json['targetProteinG'] as num).toDouble());
  final List<WeekFoodDay> days;
  final double kcal;
  final double proteinG;
  final double? targetKcal;
  final double? targetProteinG;
  Json toJson() => {'days': [for (final item in days) item.toJson()], 'kcal': _number(kcal), 'proteinG': _number(proteinG), 'targetKcal': targetKcal == null ? null : _number(targetKcal!), 'targetProteinG': targetProteinG == null ? null : _number(targetProteinG!)};
  WeekNutrition copyWith({List<WeekFoodDay>? days, double? kcal, double? proteinG, Object? targetKcal = _keep, Object? targetProteinG = _keep}) => WeekNutrition(days: days ?? this.days, kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG, targetKcal: identical(targetKcal, _keep) ? this.targetKcal : (targetKcal as num?)?.toDouble(), targetProteinG: identical(targetProteinG, _keep) ? this.targetProteinG : (targetProteinG as num?)?.toDouble());
}

final class WeekFoodDay {
  const WeekFoodDay({required this.date, required this.kcal, required this.proteinG});
  factory WeekFoodDay.fromJson(Json json) => WeekFoodDay(date: json['date'] as String, kcal: (json['kcal'] as num).toDouble(), proteinG: (json['proteinG'] as num).toDouble());
  final String date;
  final double kcal;
  final double proteinG;
  Json toJson() => {'date': date, 'kcal': _number(kcal), 'proteinG': _number(proteinG)};
  WeekFoodDay copyWith({String? date, double? kcal, double? proteinG}) => WeekFoodDay(date: date ?? this.date, kcal: kcal ?? this.kcal, proteinG: proteinG ?? this.proteinG);
}

final class WeekSleep {
  const WeekSleep({required this.nights, required this.hours, required this.usual});
  factory WeekSleep.fromJson(Json json) => WeekSleep(nights: [for (final item in json['nights'] as List) WeekNight.fromJson(item as Json)], hours: (json['hours'] as num).toDouble(), usual: json['usual'] == null ? null : UsualHours.fromJson(json['usual'] as Json));
  final List<WeekNight> nights;
  final double hours;
  final UsualHours? usual;
  Json toJson() => {'nights': [for (final item in nights) item.toJson()], 'hours': _number(hours), 'usual': usual == null ? null : usual!.toJson()};
  WeekSleep copyWith({List<WeekNight>? nights, double? hours, Object? usual = _keep}) => WeekSleep(nights: nights ?? this.nights, hours: hours ?? this.hours, usual: identical(usual, _keep) ? this.usual : usual as UsualHours?);
}

final class WeekNight {
  const WeekNight({required this.date, required this.hours});
  factory WeekNight.fromJson(Json json) => WeekNight(date: json['date'] as String, hours: (json['hours'] as num).toDouble());
  final String date;
  final double hours;
  Json toJson() => {'date': date, 'hours': _number(hours)};
  WeekNight copyWith({String? date, double? hours}) => WeekNight(date: date ?? this.date, hours: hours ?? this.hours);
}

final class WeekSteps {
  const WeekSteps({required this.days, required this.perDay});
  factory WeekSteps.fromJson(Json json) => WeekSteps(days: [for (final item in json['days'] as List) WeekStepDay.fromJson(item as Json)], perDay: (json['perDay'] as num).toInt());
  final List<WeekStepDay> days;
  final int perDay;
  Json toJson() => {'days': [for (final item in days) item.toJson()], 'perDay': perDay};
  WeekSteps copyWith({List<WeekStepDay>? days, int? perDay}) => WeekSteps(days: days ?? this.days, perDay: perDay ?? this.perDay);
}

final class WeekStepDay {
  const WeekStepDay({required this.date, required this.steps});
  factory WeekStepDay.fromJson(Json json) => WeekStepDay(date: json['date'] as String, steps: (json['steps'] as num).toInt());
  final String date;
  final int steps;
  Json toJson() => {'date': date, 'steps': steps};
  WeekStepDay copyWith({String? date, int? steps}) => WeekStepDay(date: date ?? this.date, steps: steps ?? this.steps);
}

final class WeekMood {
  const WeekMood({required this.days, required this.mood, required this.energy, required this.stress, required this.sleepHours});
  factory WeekMood.fromJson(Json json) => WeekMood(days: [for (final item in json['days'] as List) WeekMoodDay.fromJson(item as Json)], mood: (json['mood'] as num).toDouble(), energy: json['energy'] == null ? null : (json['energy'] as num).toDouble(), stress: json['stress'] == null ? null : (json['stress'] as num).toDouble(), sleepHours: json['sleepHours'] == null ? null : (json['sleepHours'] as num).toDouble());
  final List<WeekMoodDay> days;
  final double mood;
  final double? energy;
  final double? stress;
  final double? sleepHours;
  Json toJson() => {'days': [for (final item in days) item.toJson()], 'mood': _number(mood), 'energy': energy == null ? null : _number(energy!), 'stress': stress == null ? null : _number(stress!), 'sleepHours': sleepHours == null ? null : _number(sleepHours!)};
  WeekMood copyWith({List<WeekMoodDay>? days, double? mood, Object? energy = _keep, Object? stress = _keep, Object? sleepHours = _keep}) => WeekMood(days: days ?? this.days, mood: mood ?? this.mood, energy: identical(energy, _keep) ? this.energy : (energy as num?)?.toDouble(), stress: identical(stress, _keep) ? this.stress : (stress as num?)?.toDouble(), sleepHours: identical(sleepHours, _keep) ? this.sleepHours : (sleepHours as num?)?.toDouble());
}

final class WeekMoodDay {
  const WeekMoodDay({required this.date, required this.mood, required this.energy, required this.stress});
  factory WeekMoodDay.fromJson(Json json) => WeekMoodDay(date: json['date'] as String, mood: (json['mood'] as num).toDouble(), energy: json['energy'] == null ? null : (json['energy'] as num).toDouble(), stress: json['stress'] == null ? null : (json['stress'] as num).toDouble());
  final String date;
  final double mood;
  final double? energy;
  final double? stress;
  Json toJson() => {'date': date, 'mood': _number(mood), 'energy': energy == null ? null : _number(energy!), 'stress': stress == null ? null : _number(stress!)};
  WeekMoodDay copyWith({String? date, double? mood, Object? energy = _keep, Object? stress = _keep}) => WeekMoodDay(date: date ?? this.date, mood: mood ?? this.mood, energy: identical(energy, _keep) ? this.energy : (energy as num?)?.toDouble(), stress: identical(stress, _keep) ? this.stress : (stress as num?)?.toDouble());
}

final class WeekHabit {
  const WeekHabit({required this.id, required this.name, required this.area, required this.kept, required this.expected, required this.days});
  factory WeekHabit.fromJson(Json json) => WeekHabit(id: json['id'] as String, name: json['name'] as String, area: Area.of(json['area']), kept: (json['kept'] as num).toInt(), expected: (json['expected'] as num).toInt(), days: [for (final item in json['days'] as List) WeekDayMark.of(item)]);
  final String id;
  final String name;
  final Area area;
  final int kept;
  final int expected;
  final List<WeekDayMark> days;
  Json toJson() => {'id': id, 'name': name, 'area': area.wire, 'kept': kept, 'expected': expected, 'days': [for (final item in days) item.wire]};
  WeekHabit copyWith({String? id, String? name, Area? area, int? kept, int? expected, List<WeekDayMark>? days}) => WeekHabit(id: id ?? this.id, name: name ?? this.name, area: area ?? this.area, kept: kept ?? this.kept, expected: expected ?? this.expected, days: days ?? this.days);
}

final class WeekTime {
  const WeekTime({required this.days, required this.screen, required this.coding});
  factory WeekTime.fromJson(Json json) => WeekTime(days: [for (final item in json['days'] as List) WeekTimeDay.fromJson(item as Json)], screen: json['screen'] == null ? null : WeekScreen.fromJson(json['screen'] as Json), coding: json['coding'] == null ? null : WeekCoding.fromJson(json['coding'] as Json));
  final List<WeekTimeDay> days;
  final WeekScreen? screen;
  final WeekCoding? coding;
  Json toJson() => {'days': [for (final item in days) item.toJson()], 'screen': screen == null ? null : screen!.toJson(), 'coding': coding == null ? null : coding!.toJson()};
  WeekTime copyWith({List<WeekTimeDay>? days, Object? screen = _keep, Object? coding = _keep}) => WeekTime(days: days ?? this.days, screen: identical(screen, _keep) ? this.screen : screen as WeekScreen?, coding: identical(coding, _keep) ? this.coding : coding as WeekCoding?);
}

final class WeekTimeDay {
  const WeekTimeDay({required this.date, required this.screenMin, required this.unlocks, required this.codingMin, required this.focusMin});
  factory WeekTimeDay.fromJson(Json json) => WeekTimeDay(date: json['date'] as String, screenMin: json['screenMin'] == null ? null : (json['screenMin'] as num).toInt(), unlocks: json['unlocks'] == null ? null : (json['unlocks'] as num).toInt(), codingMin: json['codingMin'] == null ? null : (json['codingMin'] as num).toInt(), focusMin: json['focusMin'] == null ? null : (json['focusMin'] as num).toInt());
  final String date;
  final int? screenMin;
  final int? unlocks;
  final int? codingMin;
  final int? focusMin;
  Json toJson() => {'date': date, 'screenMin': screenMin, 'unlocks': unlocks, 'codingMin': codingMin, 'focusMin': focusMin};
  WeekTimeDay copyWith({String? date, Object? screenMin = _keep, Object? unlocks = _keep, Object? codingMin = _keep, Object? focusMin = _keep}) => WeekTimeDay(date: date ?? this.date, screenMin: identical(screenMin, _keep) ? this.screenMin : screenMin as int?, unlocks: identical(unlocks, _keep) ? this.unlocks : unlocks as int?, codingMin: identical(codingMin, _keep) ? this.codingMin : codingMin as int?, focusMin: identical(focusMin, _keep) ? this.focusMin : focusMin as int?);
}

final class WeekScreen {
  const WeekScreen({required this.days, required this.perDayMin, required this.unlocksPerDay, required this.usual, required this.beforePerDayMin, required this.apps});
  factory WeekScreen.fromJson(Json json) => WeekScreen(days: (json['days'] as num).toInt(), perDayMin: (json['perDayMin'] as num).toInt(), unlocksPerDay: (json['unlocksPerDay'] as num).toInt(), usual: json['usual'] == null ? null : WeekTimeRange.fromJson(json['usual'] as Json), beforePerDayMin: json['beforePerDayMin'] == null ? null : (json['beforePerDayMin'] as num).toInt(), apps: [for (final item in json['apps'] as List) WeekTimeName.fromJson(item as Json)]);
  final int days;
  final int perDayMin;
  final int unlocksPerDay;
  final WeekTimeRange? usual;
  final int? beforePerDayMin;
  final List<WeekTimeName> apps;
  Json toJson() => {'days': days, 'perDayMin': perDayMin, 'unlocksPerDay': unlocksPerDay, 'usual': usual == null ? null : usual!.toJson(), 'beforePerDayMin': beforePerDayMin, 'apps': [for (final item in apps) item.toJson()]};
  WeekScreen copyWith({int? days, int? perDayMin, int? unlocksPerDay, Object? usual = _keep, Object? beforePerDayMin = _keep, List<WeekTimeName>? apps}) => WeekScreen(days: days ?? this.days, perDayMin: perDayMin ?? this.perDayMin, unlocksPerDay: unlocksPerDay ?? this.unlocksPerDay, usual: identical(usual, _keep) ? this.usual : usual as WeekTimeRange?, beforePerDayMin: identical(beforePerDayMin, _keep) ? this.beforePerDayMin : beforePerDayMin as int?, apps: apps ?? this.apps);
}

final class WeekTimeRange {
  const WeekTimeRange({required this.low, required this.high});
  factory WeekTimeRange.fromJson(Json json) => WeekTimeRange(low: (json['low'] as num).toDouble(), high: (json['high'] as num).toDouble());
  final double low;
  final double high;
  Json toJson() => {'low': _number(low), 'high': _number(high)};
  WeekTimeRange copyWith({double? low, double? high}) => WeekTimeRange(low: low ?? this.low, high: high ?? this.high);
}

final class WeekTimeName {
  const WeekTimeName({required this.name, required this.minutes});
  factory WeekTimeName.fromJson(Json json) => WeekTimeName(name: json['name'] as String, minutes: (json['minutes'] as num).toInt());
  final String name;
  final int minutes;
  Json toJson() => {'name': name, 'minutes': minutes};
  WeekTimeName copyWith({String? name, int? minutes}) => WeekTimeName(name: name ?? this.name, minutes: minutes ?? this.minutes);
}

final class WeekCoding {
  const WeekCoding({required this.days, required this.minutes, required this.perDayMin, required this.usual, required this.beforePerDayMin, required this.projects, required this.focusMin});
  factory WeekCoding.fromJson(Json json) => WeekCoding(days: (json['days'] as num).toInt(), minutes: (json['minutes'] as num).toInt(), perDayMin: (json['perDayMin'] as num).toInt(), usual: json['usual'] == null ? null : WeekTimeRange.fromJson(json['usual'] as Json), beforePerDayMin: json['beforePerDayMin'] == null ? null : (json['beforePerDayMin'] as num).toInt(), projects: [for (final item in json['projects'] as List) WeekTimeName.fromJson(item as Json)], focusMin: json['focusMin'] == null ? null : (json['focusMin'] as num).toInt());
  final int days;
  final int minutes;
  final int perDayMin;
  final WeekTimeRange? usual;
  final int? beforePerDayMin;
  final List<WeekTimeName> projects;
  final int? focusMin;
  Json toJson() => {'days': days, 'minutes': minutes, 'perDayMin': perDayMin, 'usual': usual == null ? null : usual!.toJson(), 'beforePerDayMin': beforePerDayMin, 'projects': [for (final item in projects) item.toJson()], 'focusMin': focusMin};
  WeekCoding copyWith({int? days, int? minutes, int? perDayMin, Object? usual = _keep, Object? beforePerDayMin = _keep, List<WeekTimeName>? projects, Object? focusMin = _keep}) => WeekCoding(days: days ?? this.days, minutes: minutes ?? this.minutes, perDayMin: perDayMin ?? this.perDayMin, usual: identical(usual, _keep) ? this.usual : usual as WeekTimeRange?, beforePerDayMin: identical(beforePerDayMin, _keep) ? this.beforePerDayMin : beforePerDayMin as int?, projects: projects ?? this.projects, focusMin: identical(focusMin, _keep) ? this.focusMin : focusMin as int?);
}

final class ConnectionList {
  const ConnectionList({required this.items});
  factory ConnectionList.fromJson(Json json) => ConnectionList(items: [for (final item in json['items'] as List) Connection.fromJson(item as Json)]);
  final List<Connection> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ConnectionList copyWith({List<Connection>? items}) => ConnectionList(items: items ?? this.items);
}

final class Connection {
  const Connection({required this.id, required this.name, required this.allow, required this.mayWrite, required this.mayEdit, required this.usedAt, required this.createdAt});
  factory Connection.fromJson(Json json) => Connection(id: json['id'] as String, name: json['name'] as String, allow: ConnectionAllow.fromJson(json['allow'] as Json), mayWrite: json['mayWrite'] as bool, mayEdit: json['mayEdit'] as bool, usedAt: json['usedAt'] == null ? null : json['usedAt'] as String, createdAt: json['createdAt'] as String);
  final String id;
  final String name;
  final ConnectionAllow allow;
  final bool mayWrite;
  final bool mayEdit;
  final String? usedAt;
  final String createdAt;
  Json toJson() => {'id': id, 'name': name, 'allow': allow.toJson(), 'mayWrite': mayWrite, 'mayEdit': mayEdit, 'usedAt': usedAt, 'createdAt': createdAt};
  Connection copyWith({String? id, String? name, ConnectionAllow? allow, bool? mayWrite, bool? mayEdit, Object? usedAt = _keep, String? createdAt}) => Connection(id: id ?? this.id, name: name ?? this.name, allow: allow ?? this.allow, mayWrite: mayWrite ?? this.mayWrite, mayEdit: mayEdit ?? this.mayEdit, usedAt: identical(usedAt, _keep) ? this.usedAt : usedAt as String?, createdAt: createdAt ?? this.createdAt);
}

final class ConnectionAllow {
  const ConnectionAllow({required this.plan, required this.habits, required this.training, required this.nutrition, required this.shopping, required this.mood, required this.journal, required this.sleep, required this.signals, required this.body, required this.measurements, required this.screen, required this.coding});
  factory ConnectionAllow.fromJson(Json json) => ConnectionAllow(plan: json['plan'] as bool, habits: json['habits'] as bool, training: json['training'] as bool, nutrition: json['nutrition'] as bool, shopping: json['shopping'] as bool, mood: json['mood'] as bool, journal: json['journal'] as bool, sleep: json['sleep'] as bool, signals: json['signals'] as bool, body: json['body'] as bool, measurements: json['measurements'] as bool, screen: json['screen'] as bool, coding: json['coding'] as bool);
  final bool plan;
  final bool habits;
  final bool training;
  final bool nutrition;
  final bool shopping;
  final bool mood;
  final bool journal;
  final bool sleep;
  final bool signals;
  final bool body;
  final bool measurements;
  final bool screen;
  final bool coding;
  Json toJson() => {'plan': plan, 'habits': habits, 'training': training, 'nutrition': nutrition, 'shopping': shopping, 'mood': mood, 'journal': journal, 'sleep': sleep, 'signals': signals, 'body': body, 'measurements': measurements, 'screen': screen, 'coding': coding};
  ConnectionAllow copyWith({bool? plan, bool? habits, bool? training, bool? nutrition, bool? shopping, bool? mood, bool? journal, bool? sleep, bool? signals, bool? body, bool? measurements, bool? screen, bool? coding}) => ConnectionAllow(plan: plan ?? this.plan, habits: habits ?? this.habits, training: training ?? this.training, nutrition: nutrition ?? this.nutrition, shopping: shopping ?? this.shopping, mood: mood ?? this.mood, journal: journal ?? this.journal, sleep: sleep ?? this.sleep, signals: signals ?? this.signals, body: body ?? this.body, measurements: measurements ?? this.measurements, screen: screen ?? this.screen, coding: coding ?? this.coding);
}

final class ConnectionKey {
  const ConnectionKey({required this.connection, required this.key});
  factory ConnectionKey.fromJson(Json json) => ConnectionKey(connection: Connection.fromJson(json['connection'] as Json), key: json['key'] as String);
  final Connection connection;
  final String key;
  Json toJson() => {'connection': connection.toJson(), 'key': key};
  ConnectionKey copyWith({Connection? connection, String? key}) => ConnectionKey(connection: connection ?? this.connection, key: key ?? this.key);
}

final class NewConnection {
  const NewConnection({required this.id, required this.name, required this.allow, required this.mayWrite, required this.mayEdit});
  factory NewConnection.fromJson(Json json) => NewConnection(id: json['id'] as String, name: json['name'] as String, allow: ConnectionAllowInput.fromJson(json['allow'] as Json), mayWrite: json['mayWrite'] as bool, mayEdit: json['mayEdit'] as bool);
  final String id;
  final String name;
  final ConnectionAllowInput allow;
  final bool mayWrite;
  final bool mayEdit;
  Json toJson() => {'id': id, 'name': name, 'allow': allow.toJson(), 'mayWrite': mayWrite, 'mayEdit': mayEdit};
  NewConnection copyWith({String? id, String? name, ConnectionAllowInput? allow, bool? mayWrite, bool? mayEdit}) => NewConnection(id: id ?? this.id, name: name ?? this.name, allow: allow ?? this.allow, mayWrite: mayWrite ?? this.mayWrite, mayEdit: mayEdit ?? this.mayEdit);
}

final class ConnectionAllowInput {
  const ConnectionAllowInput({required this.plan, required this.habits, required this.training, required this.nutrition, required this.shopping, required this.mood, required this.journal, required this.sleep, required this.signals, required this.body, this.measurements, this.screen, this.coding});
  factory ConnectionAllowInput.fromJson(Json json) => ConnectionAllowInput(plan: json['plan'] as bool, habits: json['habits'] as bool, training: json['training'] as bool, nutrition: json['nutrition'] as bool, shopping: json['shopping'] as bool, mood: json['mood'] as bool, journal: json['journal'] as bool, sleep: json['sleep'] as bool, signals: json['signals'] as bool, body: json['body'] as bool, measurements: json['measurements'] == null ? null : json['measurements'] as bool, screen: json['screen'] == null ? null : json['screen'] as bool, coding: json['coding'] == null ? null : json['coding'] as bool);
  final bool plan;
  final bool habits;
  final bool training;
  final bool nutrition;
  final bool shopping;
  final bool mood;
  final bool journal;
  final bool sleep;
  final bool signals;
  final bool body;
  final bool? measurements;
  final bool? screen;
  final bool? coding;
  Json toJson() => {'plan': plan, 'habits': habits, 'training': training, 'nutrition': nutrition, 'shopping': shopping, 'mood': mood, 'journal': journal, 'sleep': sleep, 'signals': signals, 'body': body, if (measurements != null) 'measurements': measurements, if (screen != null) 'screen': screen, if (coding != null) 'coding': coding};
  ConnectionAllowInput copyWith({bool? plan, bool? habits, bool? training, bool? nutrition, bool? shopping, bool? mood, bool? journal, bool? sleep, bool? signals, bool? body, Object? measurements = _keep, Object? screen = _keep, Object? coding = _keep}) => ConnectionAllowInput(plan: plan ?? this.plan, habits: habits ?? this.habits, training: training ?? this.training, nutrition: nutrition ?? this.nutrition, shopping: shopping ?? this.shopping, mood: mood ?? this.mood, journal: journal ?? this.journal, sleep: sleep ?? this.sleep, signals: signals ?? this.signals, body: body ?? this.body, measurements: identical(measurements, _keep) ? this.measurements : measurements as bool?, screen: identical(screen, _keep) ? this.screen : screen as bool?, coding: identical(coding, _keep) ? this.coding : coding as bool?);
}

final class ConnectionInput {
  const ConnectionInput({required this.name, required this.allow, required this.mayWrite, required this.mayEdit});
  factory ConnectionInput.fromJson(Json json) => ConnectionInput(name: json['name'] as String, allow: ConnectionAllowInput.fromJson(json['allow'] as Json), mayWrite: json['mayWrite'] as bool, mayEdit: json['mayEdit'] as bool);
  final String name;
  final ConnectionAllowInput allow;
  final bool mayWrite;
  final bool mayEdit;
  Json toJson() => {'name': name, 'allow': allow.toJson(), 'mayWrite': mayWrite, 'mayEdit': mayEdit};
  ConnectionInput copyWith({String? name, ConnectionAllowInput? allow, bool? mayWrite, bool? mayEdit}) => ConnectionInput(name: name ?? this.name, allow: allow ?? this.allow, mayWrite: mayWrite ?? this.mayWrite, mayEdit: mayEdit ?? this.mayEdit);
}

final class ConnectionRemoved {
  const ConnectionRemoved({required this.id});
  factory ConnectionRemoved.fromJson(Json json) => ConnectionRemoved(id: json['id'] as String);
  final String id;
  Json toJson() => {'id': id};
  ConnectionRemoved copyWith({String? id}) => ConnectionRemoved(id: id ?? this.id);
}

final class ConnectionChangeList {
  const ConnectionChangeList({required this.items});
  factory ConnectionChangeList.fromJson(Json json) => ConnectionChangeList(items: [for (final item in json['items'] as List) ConnectionChange.fromJson(item as Json)]);
  final List<ConnectionChange> items;
  Json toJson() => {'items': [for (final item in items) item.toJson()]};
  ConnectionChangeList copyWith({List<ConnectionChange>? items}) => ConnectionChangeList(items: items ?? this.items);
}

final class ConnectionChange {
  const ConnectionChange({required this.id, required this.kind, required this.tool, required this.label, required this.createdAt, required this.restoredAt, required this.canRestore});
  factory ConnectionChange.fromJson(Json json) => ConnectionChange(id: json['id'] as String, kind: ChangeKind.of(json['kind']), tool: json['tool'] as String, label: json['label'] as String, createdAt: json['createdAt'] as String, restoredAt: json['restoredAt'] == null ? null : json['restoredAt'] as String, canRestore: json['canRestore'] as bool);
  final String id;
  final ChangeKind kind;
  final String tool;
  final String label;
  final String createdAt;
  final String? restoredAt;
  final bool canRestore;
  Json toJson() => {'id': id, 'kind': kind.wire, 'tool': tool, 'label': label, 'createdAt': createdAt, 'restoredAt': restoredAt, 'canRestore': canRestore};
  ConnectionChange copyWith({String? id, ChangeKind? kind, String? tool, String? label, String? createdAt, Object? restoredAt = _keep, bool? canRestore}) => ConnectionChange(id: id ?? this.id, kind: kind ?? this.kind, tool: tool ?? this.tool, label: label ?? this.label, createdAt: createdAt ?? this.createdAt, restoredAt: identical(restoredAt, _keep) ? this.restoredAt : restoredAt as String?, canRestore: canRestore ?? this.canRestore);
}

// ---- the address of every call -----------------------------------------------------------------

abstract final class ApiPath {
  static String getHealth() => '/api/health';
  static String getMe() => '/api/v1/me';
  static String putProfile() => '/api/v1/me/profile';
  static String exportAccount() => '/api/v1/me/export';
  static String deleteAccount() => '/api/v1/me/delete';
  static String checkInvite({required String token}) => _withQuery('/api/v1/invites/check', {'token': token});
  static String listInvites() => '/api/v1/invites';
  static String createInvite() => '/api/v1/invites';
  static String revokeInvite({required String id}) => '/api/v1/invites/${_segment(id)}';
  static String getProgress() => '/api/v1/progress';
  static String getProgressOverview({required String date}) => _withQuery('/api/v1/progress/overview', {'date': date});
  static String putGoal({required String id}) => '/api/v1/goals/${_segment(id)}';
  static String deleteGoal({required String id}) => '/api/v1/goals/${_segment(id)}';
  static String getReminders() => '/api/v1/reminders';
  static String putReminders() => '/api/v1/reminders/settings';
  static String putPushDevice() => '/api/v1/reminders/devices';
  static String deletePushDevice({required String endpoint}) => _withQuery('/api/v1/reminders/devices', {'endpoint': endpoint});
  static String testPush() => '/api/v1/reminders/test';
  static String putReminderMail() => '/api/v1/reminders/mail';
  static String putHabitReminders() => '/api/v1/reminders/habits';
  static String answerReminder() => '/api/v1/reminders/answer';
  static String testReminderMail() => '/api/v1/reminders/mail/test';
  static String getToday({required String date}) => _withQuery('/api/v1/today', {'date': date});
  static String putDayMode({required String date}) => '/api/v1/days/${_segment(date)}/mode';
  static String putCheckin({required String date}) => '/api/v1/checkins/${_segment(date)}';
  static String listCheckins({required String from, required String to}) => _withQuery('/api/v1/checkins', {'from': from, 'to': to});
  static String listHabits() => '/api/v1/habits';
  static String tryHabitRule() => '/api/v1/habits/try';
  static String putHabit({required String id}) => '/api/v1/habits/${_segment(id)}';
  static String deleteHabit({required String id}) => '/api/v1/habits/${_segment(id)}';
  static String getHabitHistory({required String id, required String from, required String to}) => _withQuery('/api/v1/habits/${_segment(id)}/history', {'from': from, 'to': to});
  static String putHabitLog({required String id, required String date, String? today}) => _withQuery('/api/v1/habits/${_segment(id)}/logs/${_segment(date)}', {if (today != null) 'today': today});
  static String deleteHabitLog({required String id, required String date, String? today}) => _withQuery('/api/v1/habits/${_segment(id)}/logs/${_segment(date)}', {if (today != null) 'today': today});
  static String listExercises() => '/api/v1/exercises';
  static String putExercise({required String id}) => '/api/v1/exercises/${_segment(id)}';
  static String deleteExercise({required String id}) => '/api/v1/exercises/${_segment(id)}';
  static String getExerciseProgress({required String id}) => '/api/v1/exercises/${_segment(id)}/progress';
  static String listPrograms() => '/api/v1/programs';
  static String putProgram({required String id}) => '/api/v1/programs/${_segment(id)}';
  static String deleteProgram({required String id}) => '/api/v1/programs/${_segment(id)}';
  static String listWorkouts({required String from, required String to}) => _withQuery('/api/v1/workouts', {'from': from, 'to': to});
  static String getWorkout({required String id}) => '/api/v1/workouts/${_segment(id)}';
  static String putWorkout({required String id}) => '/api/v1/workouts/${_segment(id)}';
  static String deleteWorkout({required String id}) => '/api/v1/workouts/${_segment(id)}';
  static String getTrainingPack({required String date}) => _withQuery('/api/v1/training/pack', {'date': date});
  static String getTrainingSummary({required String date, int? weeks}) => _withQuery('/api/v1/training/summary', {'date': date, if (weeks != null) 'weeks': '$weeks'});
  static String listMeasurements({required MeasurementMetric metric, required String from, required String to}) => _withQuery('/api/v1/measurements', {'metric': metric.wire, 'from': from, 'to': to});
  static String putMeasurement({required MeasurementMetric metric, required String date}) => '/api/v1/measurements/${metric.wire}/${_segment(date)}';
  static String deleteMeasurement({required MeasurementMetric metric, required String date}) => '/api/v1/measurements/${metric.wire}/${_segment(date)}';
  static String listNights({required String from, required String to}) => _withQuery('/api/v1/nights', {'from': from, 'to': to});
  static String syncNights() => '/api/v1/nights';
  static String exportNights() => '/api/v1/nights/export';
  static String getNight({required String date}) => '/api/v1/nights/${_segment(date)}';
  static String listTrackers() => '/api/v1/trackers';
  static String addTracker() => '/api/v1/trackers';
  static String renewTrackerKey({required String id}) => '/api/v1/trackers/${_segment(id)}/key';
  static String chooseTracker() => '/api/v1/trackers/main';
  static String joinTracker({required String id}) => '/api/v1/trackers/${_segment(id)}/joined';
  static String removeTracker({required String id}) => '/api/v1/trackers/${_segment(id)}';
  static String listSteps({required String from, required String to}) => _withQuery('/api/v1/steps', {'from': from, 'to': to});
  static String syncSteps() => '/api/v1/steps';
  static String syncHeart() => '/api/v1/heart';
  static String getHeart({required String date}) => '/api/v1/heart/${_segment(date)}';
  static String listLoad({required String from, required String to}) => _withQuery('/api/v1/load', {'from': from, 'to': to});
  static String listScores({required String from, required String to}) => _withQuery('/api/v1/scores', {'from': from, 'to': to});
  static String listAims({required String date}) => _withQuery('/api/v1/aims', {'date': date});
  static String putAim({required AimKind kind}) => '/api/v1/aims/${kind.wire}';
  static String getWorkoutHeart({required String id}) => '/api/v1/workouts/${_segment(id)}/heart';
  static String putWorkoutHeart({required String id}) => '/api/v1/workouts/${_segment(id)}/heart';
  static String syncScreen() => '/api/v1/screen';
  static String forgetScreen() => '/api/v1/screen';
  static String getCodingLink() => '/api/v1/coding/link';
  static String putCodingLink() => '/api/v1/coding/link';
  static String removeCodingLink({String? days}) => _withQuery('/api/v1/coding/link', {if (days != null) 'days': days});
  static String refreshCoding() => '/api/v1/coding/refresh';
  static String listTime({required String from, required String to}) => _withQuery('/api/v1/time', {'from': from, 'to': to});
  static String getTimeDay({required String date}) => '/api/v1/time/${_segment(date)}';
  static String listJournal({required String from, required String to}) => _withQuery('/api/v1/journal', {'from': from, 'to': to});
  static String getJournalEntry({required String id}) => '/api/v1/journal/${_segment(id)}';
  static String putJournalEntry({required String id}) => '/api/v1/journal/${_segment(id)}';
  static String deleteJournalEntry({required String id}) => '/api/v1/journal/${_segment(id)}';
  static String searchFoods({String? q, String? shops}) => _withQuery('/api/v1/foods', {if (q != null) 'q': q, if (shops != null) 'shops': shops});
  static String lookUpBarcode({required String barcode}) => '/api/v1/foods/barcode/${_segment(barcode)}';
  static String getProductPicture({required String barcode}) => '/api/v1/products/${_segment(barcode)}/picture';
  static String getFood({required String id}) => '/api/v1/foods/${_segment(id)}';
  static String putFood({required String id}) => '/api/v1/foods/${_segment(id)}';
  static String deleteFood({required String id}) => '/api/v1/foods/${_segment(id)}';
  static String getFoodNutrients({required String id, required String date}) => _withQuery('/api/v1/foods/${_segment(id)}/nutrients', {'date': date});
  static String getNutritionDay({required String date}) => '/api/v1/nutrition/days/${_segment(date)}';
  static String getNutrientReport({required String date, String? days}) => _withQuery('/api/v1/nutrition/nutrients', {'date': date, if (days != null) 'days': days});
  static String listRecipes() => '/api/v1/recipes';
  static String listReadyRecipes() => '/api/v1/recipes/ready';
  static String composeRecipes() => '/api/v1/recipes/ideas';
  static String scoreDish() => '/api/v1/recipes/score';
  static String getRecipe({required String id}) => '/api/v1/recipes/${_segment(id)}';
  static String putRecipe({required String id}) => '/api/v1/recipes/${_segment(id)}';
  static String getRecipeNutrients({required String id, required String date}) => _withQuery('/api/v1/recipes/${_segment(id)}/nutrients', {'date': date});
  static String getExpenditure({required String date}) => _withQuery('/api/v1/nutrition/expenditure', {'date': date});
  static String putDiaryEntry({required String id}) => '/api/v1/diary/${_segment(id)}';
  static String deleteDiaryEntry({required String id}) => '/api/v1/diary/${_segment(id)}';
  static String getNutritionTargets({required String date}) => _withQuery('/api/v1/nutrition/targets', {'date': date});
  static String putNutritionTargets() => '/api/v1/nutrition/targets';
  static String listMealPlans() => '/api/v1/meal-plans';
  static String rateMealPlan() => '/api/v1/meal-plans/rating';
  static String proposeMealPlan() => '/api/v1/meal-plans/proposal';
  static String getMealPlanIngredients() => '/api/v1/meal-plans/ingredients';
  static String putMealPlan({required String id}) => '/api/v1/meal-plans/${_segment(id)}';
  static String deleteMealPlan({required String id}) => '/api/v1/meal-plans/${_segment(id)}';
  static String getShopping() => '/api/v1/shopping';
  static String putShoppingList({required String id}) => '/api/v1/shopping/lists/${_segment(id)}';
  static String deleteShoppingList({required String id}) => '/api/v1/shopping/lists/${_segment(id)}';
  static String listShopping() => '/api/v1/shopping/items';
  static String putShoppingItem({required String id}) => '/api/v1/shopping/items/${_segment(id)}';
  static String deleteShoppingItem({required String id}) => '/api/v1/shopping/items/${_segment(id)}';
  static String putPicture({required String id}) => '/api/v1/pictures/${_segment(id)}';
  static String getPicture({required String id}) => '/api/v1/pictures/${_segment(id)}';
  static String findPlaces() => '/api/v1/shops/places';
  static String findShops() => '/api/v1/shops/nearby';
  static String listShops() => '/api/v1/shops';
  static String putShop({required String id}) => '/api/v1/shops/${_segment(id)}';
  static String deleteShop({required String id}) => '/api/v1/shops/${_segment(id)}';
  static String listPrices({required String date}) => _withQuery('/api/v1/prices', {'date': date});
  static String findSitePrices() => '/api/v1/prices/of-names';
  static String getPriceHistory({required String id, required String date}) => _withQuery('/api/v1/prices/history/${_segment(id)}', {'date': date});
  static String putPrice({required String id}) => '/api/v1/prices/${_segment(id)}';
  static String deletePrice({required String id}) => '/api/v1/prices/${_segment(id)}';
  static String listShopProducts({required String date, String? q, String? chains, ShopAisle? aisle, String? claims, String? priced, String? confirmed, String? rated, String? withList, String? once, String? order, int? offset, int? limit}) => _withQuery('/api/v1/shop-products', {'date': date, if (q != null) 'q': q, if (chains != null) 'chains': chains, if (aisle != null) 'aisle': aisle.wire, if (claims != null) 'claims': claims, if (priced != null) 'priced': priced, if (confirmed != null) 'confirmed': confirmed, if (rated != null) 'rated': rated, if (withList != null) 'withList': withList, if (once != null) 'once': once, if (order != null) 'order': order, if (offset != null) 'offset': '$offset', if (limit != null) 'limit': '$limit'});
  static String listShopChains() => '/api/v1/shop-products/chains';
  static String listMyShopProducts({required String date}) => _withQuery('/api/v1/shop-products/mine', {'date': date});
  static String listShopProductsLike({required String name, required String plain, required String chain, FoodCategory? category, String? id}) => _withQuery('/api/v1/shop-products/like', {'name': name, 'plain': plain, 'chain': chain, if (category != null) 'category': category.wire, if (id != null) 'id': id});
  static String findShopProductsOfFoods() => '/api/v1/shop-products/of-foods';
  static String listOtherProducts({String? q}) => _withQuery('/api/v1/shop-products/others', {if (q != null) 'q': q});
  static String getShopProduct({required String id}) => '/api/v1/shop-products/${_segment(id)}';
  static String getShopProductNutrients({required String id, required String date}) => _withQuery('/api/v1/shop-products/${_segment(id)}/nutrients', {'date': date});
  static String getShopProductPicture({required String id}) => '/api/v1/shop-products/${_segment(id)}/picture';
  static String readLeaflet() => '/api/v1/offers/read';
  static String listOffers({required String date}) => _withQuery('/api/v1/offers', {'date': date});
  static String putOffers() => '/api/v1/offers';
  static String listEndedOffers({required String date}) => _withQuery('/api/v1/offers/ended', {'date': date});
  static String getOfferPicture({required String id}) => '/api/v1/offers/${_segment(id)}/picture';
  static String getOfferNutrients({required String id, required String date}) => _withQuery('/api/v1/offers/${_segment(id)}/nutrients', {'date': date});
  static String listSimilarProducts({required String id}) => '/api/v1/offers/${_segment(id)}/products';
  static String chooseOfferProduct({required String id}) => '/api/v1/offers/${_segment(id)}/product';
  static String deleteOffer({required String id}) => '/api/v1/offers/${_segment(id)}';
  static String getLeaflets() => '/api/v1/leaflets';
  static String putLeaflets() => '/api/v1/leaflets';
  static String listPlanner({required String from, required String to, String? open}) => _withQuery('/api/v1/planner/items', {'from': from, 'to': to, if (open != null) 'open': open});
  static String putPlannerItem({required String id}) => '/api/v1/planner/items/${_segment(id)}';
  static String deletePlannerItem({required String id}) => '/api/v1/planner/items/${_segment(id)}';
  static String getPlannerLayers({required String from, required String to, required String date}) => _withQuery('/api/v1/planner/layers', {'from': from, 'to': to, 'date': date});
  static String getAssistant() => '/api/v1/assistant';
  static String putAssistantSettings() => '/api/v1/assistant/settings';
  static String putAssistantWeekly() => '/api/v1/assistant/weekly';
  static String listConversations() => '/api/v1/assistant/conversations';
  static String getConversation({required String id}) => '/api/v1/assistant/conversations/${_segment(id)}';
  static String deleteConversation({required String id}) => '/api/v1/assistant/conversations/${_segment(id)}';
  static String askAssistant({required String id}) => '/api/v1/assistant/conversations/${_segment(id)}/messages';
  static String decideAssistantAction({required String id}) => '/api/v1/assistant/actions/${_segment(id)}/decision';
  static String getAssistantSummaries({required String date}) => _withQuery('/api/v1/assistant/summaries', {'date': date});
  static String putAssistantSummary({required SummaryKind kind, required String date}) => '/api/v1/assistant/summaries/${kind.wire}/${_segment(date)}';
  static String listAssistantWeeks() => '/api/v1/assistant/weeks';
  static String getAssistantWeek({required String date}) => '/api/v1/assistant/weeks/${_segment(date)}';
  static String listConnections() => '/api/v1/connections';
  static String addConnection() => '/api/v1/connections';
  static String saveConnection({required String id}) => '/api/v1/connections/${_segment(id)}';
  static String removeConnection({required String id}) => '/api/v1/connections/${_segment(id)}';
  static String renewConnectionKey({required String id}) => '/api/v1/connections/${_segment(id)}/key';
  static String listConnectionChanges({required String id}) => '/api/v1/connections/${_segment(id)}/changes';
  static String restoreConnectionChange({required String id, required String changeId}) => '/api/v1/connections/${_segment(id)}/changes/${_segment(changeId)}/restore';
}

// ---- every call --------------------------------------------------------------------------------

/// What makes the requests is elsewhere; this only knows what to ask and what comes back.
abstract class ApiCalls {
  const ApiCalls();

  /// Sends a request and returns the decoded body of the answer, or throws an ApiProblem.
  Future<dynamic> send(String method, String path, [Json? body]);

  /// Liveness of the API and of its database.
  Future<Health> getHealth() async => Health.fromJson(await send('GET', ApiPath.getHealth()) as Json);
  /// The logged-in person and their profile.
  Future<Me> getMe() async => Me.fromJson(await send('GET', ApiPath.getMe()) as Json);
  /// Save the whole profile (the first save finishes onboarding).
  Future<Me> putProfile({required Profile body}) async => Me.fromJson(await send('PUT', ApiPath.putProfile(), body.toJson()) as Json);
  /// Everything the app keeps about the logged-in person, as a file.
  Future<AccountExport> exportAccount() async => AccountExport.fromJson(await send('GET', ApiPath.exportAccount()) as Json);
  /// Remove the account and everything in it, for good; the password confirms it.
  Future<Removed> deleteAccount({required AccountDeletion body}) async => Removed.fromJson(await send('POST', ApiPath.deleteAccount(), body.toJson()) as Json);
  /// Whether a registration link can still be used (no login needed).
  Future<InviteCheck> checkInvite({required String token}) async => InviteCheck.fromJson(await send('GET', ApiPath.checkInvite(token: token)) as Json);
  /// Invitations the logged-in person created, newest first.
  Future<InviteList> listInvites() async => InviteList.fromJson(await send('GET', ApiPath.listInvites()) as Json);
  /// Create an invitation; its link is returned only by this call.
  Future<CreatedInvite> createInvite({required InviteInput body}) async => CreatedInvite.fromJson(await send('POST', ApiPath.createInvite(), body.toJson()) as Json);
  /// Remove an invitation that was not used yet.
  Future<InviteRemoved> revokeInvite({required String id}) async => InviteRemoved.fromJson(await send('DELETE', ApiPath.revokeInvite(id: id)) as Json);
  /// Experience points and levels, overall and for each of the four areas.
  Future<Progress> getProgress() async => Progress.fromJson(await send('GET', ApiPath.getProgress()) as Json);
  /// The year at a glance, achievements, the challenges of this week, and goals with a forecast.
  Future<ProgressOverview> getProgressOverview({required String date}) async => ProgressOverview.fromJson(await send('GET', ApiPath.getProgressOverview(date: date)) as Json);
  /// Set a goal or change its target; the id is chosen by the client.
  Future<Goal> putGoal({required String id, required GoalInput body}) async => Goal.fromJson(await send('PUT', ApiPath.putGoal(id: id), body.toJson()) as Json);
  /// Remove a goal.
  Future<Removed> deleteGoal({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteGoal(id: id)) as Json);
  /// Which reminders are on, and whether this server can send any.
  Future<Reminders> getReminders() async => Reminders.fromJson(await send('GET', ApiPath.getReminders()) as Json);
  /// Choose the hour of each reminder, or none.
  Future<Reminders> putReminders({required ReminderSettings body}) async => Reminders.fromJson(await send('PUT', ApiPath.putReminders(), body.toJson()) as Json);
  /// Send notifications to this browser; adding it again changes nothing.
  Future<Reminders> putPushDevice({required PushSubscription body}) async => Reminders.fromJson(await send('PUT', ApiPath.putPushDevice(), body.toJson()) as Json);
  /// Stop sending notifications to a browser.
  Future<Reminders> deletePushDevice({required String endpoint}) async => Reminders.fromJson(await send('DELETE', ApiPath.deletePushDevice(endpoint: endpoint)) as Json);
  /// Send a notification right away, to see that it works.
  Future<SentNotifications> testPush() async => SentNotifications.fromJson(await send('POST', ApiPath.testPush()) as Json);
  /// Send the reminders by e-mail as well, to the address of the account, or stop.
  Future<Reminders> putReminderMail({required ReminderMailInput body}) async => Reminders.fromJson(await send('PUT', ApiPath.putReminderMail(), body.toJson()) as Json);
  /// Remind of habits at their own hours, with or without their names, or stop.
  Future<Reminders> putHabitReminders({required HabitReminders body}) async => Reminders.fromJson(await send('PUT', ApiPath.putHabitReminders(), body.toJson()) as Json);
  /// Answer a reminder from its buttons: tick the habit off, put it off for an hour, or say that it is not for today.
  Future<ReminderAnswered> answerReminder({required ReminderAnswerInput body}) async => ReminderAnswered.fromJson(await send('POST', ApiPath.answerReminder(), body.toJson()) as Json);
  /// Send an e-mail right away, to see that it works.
  Future<SentNotifications> testReminderMail() async => SentNotifications.fromJson(await send('POST', ApiPath.testReminderMail()) as Json);
  /// Everything the first screen shows for a day: habits with logs, the check-in, the level.
  Future<Today> getToday({required String date}) async => Today.fromJson(await send('GET', ApiPath.getToday(date: date)) as Json);
  /// Mark a day as hard (only the minimal versions are asked for), or back to normal.
  Future<DayModeResult> putDayMode({required String date, required DayModeInput body}) async => DayModeResult.fromJson(await send('PUT', ApiPath.putDayMode(date: date), body.toJson()) as Json);
  /// Save the check-in of a day (mood, energy, stress, sleep); sending it again replaces it.
  Future<CheckinResult> putCheckin({required String date, required CheckinInput body}) async => CheckinResult.fromJson(await send('PUT', ApiPath.putCheckin(date: date), body.toJson()) as Json);
  /// Check-ins between two days, oldest first.
  Future<CheckinList> listCheckins({required String from, required String to}) async => CheckinList.fromJson(await send('GET', ApiPath.listCheckins(from: from, to: to)) as Json);
  /// Every habit of the person, archived ones included, in their own order.
  Future<HabitList> listHabits() async => HabitList.fromJson(await send('GET', ApiPath.listHabits()) as Json);
  /// What a rule would have counted on the days that have just passed.
  Future<HabitTry> tryHabitRule({required HabitTryInput body}) async => HabitTry.fromJson(await send('POST', ApiPath.tryHabitRule(), body.toJson()) as Json);
  /// Create a habit or change it; the id is chosen by the client.
  Future<Habit> putHabit({required String id, required HabitInput body}) async => Habit.fromJson(await send('PUT', ApiPath.putHabit(id: id), body.toJson()) as Json);
  /// Remove a habit; answers the same whether or not there was one.
  Future<HabitRemoved> deleteHabit({required String id}) async => HabitRemoved.fromJson(await send('DELETE', ApiPath.deleteHabit(id: id)) as Json);
  /// The logs of a habit between two days, and its statistics as of the last one.
  Future<HabitHistory> getHabitHistory({required String id, required String from, required String to}) async => HabitHistory.fromJson(await send('GET', ApiPath.getHabitHistory(id: id, from: from, to: to)) as Json);
  /// Record what was done for a habit on a day; sending it again replaces it.
  Future<HabitLogResult> putHabitLog({required String id, required String date, String? today, required HabitLogInput body}) async => HabitLogResult.fromJson(await send('PUT', ApiPath.putHabitLog(id: id, date: date, today: today), body.toJson()) as Json);
  /// Take back the log of a day, and the points it earned.
  Future<HabitLogResult> deleteHabitLog({required String id, required String date, String? today}) async => HabitLogResult.fromJson(await send('DELETE', ApiPath.deleteHabitLog(id: id, date: date, today: today)) as Json);
  /// Every exercise the person can use: the catalogue and their own.
  Future<ExerciseList> listExercises() async => ExerciseList.fromJson(await send('GET', ApiPath.listExercises()) as Json);
  /// Create one of the person's own exercises or change it; the id is chosen by the client.
  Future<Exercise> putExercise({required String id, required ExerciseInput body}) async => Exercise.fromJson(await send('PUT', ApiPath.putExercise(id: id), body.toJson()) as Json);
  /// Remove one of the person's own exercises; answers the same whether or not there was one.
  Future<Removed> deleteExercise({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteExercise(id: id)) as Json);
  /// The sessions of one exercise, oldest first, and its bests.
  Future<ExerciseProgress> getExerciseProgress({required String id}) async => ExerciseProgress.fromJson(await send('GET', ApiPath.getExerciseProgress(id: id)) as Json);
  /// The training plans of the person, with their days and exercises.
  Future<ProgramList> listPrograms() async => ProgramList.fromJson(await send('GET', ApiPath.listPrograms()) as Json);
  /// Create a plan or replace it whole; the id is chosen by the client.
  Future<Program> putProgram({required String id, required ProgramInput body}) async => Program.fromJson(await send('PUT', ApiPath.putProgram(id: id), body.toJson()) as Json);
  /// Remove a plan; answers the same whether or not there was one.
  Future<Removed> deleteProgram({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteProgram(id: id)) as Json);
  /// Workouts between two days, newest first, each as one line.
  Future<WorkoutList> listWorkouts({required String from, required String to}) async => WorkoutList.fromJson(await send('GET', ApiPath.listWorkouts(from: from, to: to)) as Json);
  /// One workout with its exercises and sets.
  Future<Workout> getWorkout({required String id}) async => Workout.fromJson(await send('GET', ApiPath.getWorkout(id: id)) as Json);
  /// Save a workout as the device has it; a revision older than the stored one changes nothing.
  Future<WorkoutSaved> putWorkout({required String id, required WorkoutInput body}) async => WorkoutSaved.fromJson(await send('PUT', ApiPath.putWorkout(id: id), body.toJson()) as Json);
  /// Remove a workout and the points it earned; answers the same whether or not there was one.
  Future<Removed> deleteWorkout({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteWorkout(id: id)) as Json);
  /// Everything a device needs to run a workout without a connection.
  Future<TrainingPack> getTrainingPack({required String date}) async => TrainingPack.fromJson(await send('GET', ApiPath.getTrainingPack(date: date)) as Json);
  /// Workouts, hard sets and work per muscle for the last weeks.
  Future<TrainingSummary> getTrainingSummary({required String date, int? weeks}) async => TrainingSummary.fromJson(await send('GET', ApiPath.getTrainingSummary(date: date, weeks: weeks)) as Json);
  /// The values of one measurement between two days, in order of day.
  Future<MeasurementList> listMeasurements({required MeasurementMetric metric, required String from, required String to}) async => MeasurementList.fromJson(await send('GET', ApiPath.listMeasurements(metric: metric, from: from, to: to)) as Json);
  /// Record a measurement of a day; sending it again replaces it.
  Future<MeasurementSaved> putMeasurement({required MeasurementMetric metric, required String date, required MeasurementInput body}) async => MeasurementSaved.fromJson(await send('PUT', ApiPath.putMeasurement(metric: metric, date: date), body.toJson()) as Json);
  /// Take back the measurement of a day; answers the same whether or not there was one.
  Future<MeasurementRemoved> deleteMeasurement({required MeasurementMetric metric, required String date}) async => MeasurementRemoved.fromJson(await send('DELETE', ApiPath.deleteMeasurement(metric: metric, date: date)) as Json);
  /// The nights that ended between two days, in order of day.
  Future<NightList> listNights({required String from, required String to}) async => NightList.fromJson(await send('GET', ApiPath.listNights(from: from, to: to)) as Json);
  /// Send the nights a tracker measured.
  Future<NightsSaved> syncNights({required NightsInput body}) async => NightsSaved.fromJson(await send('PUT', ApiPath.syncNights(), body.toJson()) as Json);
  /// One night with what was measured through it: its stages by the half minute and the pulse.
  Future<NightDetail> getNight({required String date}) async => NightDetail.fromJson(await send('GET', ApiPath.getNight(date: date)) as Json);
  /// What measures the person, the main tracker for sleep first.
  Future<TrackerList> listTrackers() async => TrackerList.fromJson(await send('GET', ApiPath.listTrackers()) as Json);
  /// Add a tracker that sends its nights by itself; the key is in this answer only.
  Future<TrackerKey> addTracker({required TrackerInput body}) async => TrackerKey.fromJson(await send('POST', ApiPath.addTracker(), body.toJson()) as Json);
  /// Give a tracker a new key; the one before it stops working, and the nights stay.
  Future<TrackerKey> renewTrackerKey({required String id}) async => TrackerKey.fromJson(await send('POST', ApiPath.renewTrackerKey(id: id)) as Json);
  /// Say which tracker counts where several measured the same.
  Future<TrackerList> chooseTracker({required TrackerChoice body}) async => TrackerList.fromJson(await send('PUT', ApiPath.chooseTracker(), body.toJson()) as Json);
  /// Show a tracker as one with another, or take it apart again.
  Future<TrackerList> joinTracker({required String id, required TrackerJoin body}) async => TrackerList.fromJson(await send('PUT', ApiPath.joinTracker(id: id), body.toJson()) as Json);
  /// Remove a tracker with all it measured and its key, and leave those joined to it; answers the same whether or not there was one.
  Future<TrackerRemoved> removeTracker({required String id}) async => TrackerRemoved.fromJson(await send('DELETE', ApiPath.removeTracker(id: id)) as Json);
  /// The steps of every day between two that has any, in order of day.
  Future<StepList> listSteps({required String from, required String to}) async => StepList.fromJson(await send('GET', ApiPath.listSteps(from: from, to: to)) as Json);
  /// Send the steps one tracker counted.
  Future<SignalsSaved> syncSteps({required StepsInput body}) async => SignalsSaved.fromJson(await send('PUT', ApiPath.syncSteps(), body.toJson()) as Json);
  /// Send the pulse one tracker measured through the day.
  Future<SignalsSaved> syncHeart({required HeartInput body}) async => SignalsSaved.fromJson(await send('PUT', ApiPath.syncHeart(), body.toJson()) as Json);
  /// The pulse of one day, what is usual for the person, and how stirred up the body was through it.
  Future<HeartDay> getHeart({required String date}) async => HeartDay.fromJson(await send('GET', ApiPath.getHeart(date: date)) as Json);
  /// The load of every day between two that has a pulse, and what is usual for the person.
  Future<LoadReport> listLoad({required String from, required String to}) async => LoadReport.fromJson(await send('GET', ApiPath.listLoad(from: from, to: to)) as Json);
  /// The scores of every day between two that has any: sleep, recovery, strain and stress.
  Future<ScoreReport> listScores({required String from, required String to}) async => ScoreReport.fromJson(await send('GET', ApiPath.listScores(from: from, to: to)) as Json);
  /// The aims of the person and where each stands on a day and in its week.
  Future<Aims> listAims({required String date}) async => Aims.fromJson(await send('GET', ApiPath.listAims(date: date)) as Json);
  /// Set an aim from a day on, change its number, or put it away.
  Future<Aims> putAim({required AimKind kind, required AimInput body}) async => Aims.fromJson(await send('PUT', ApiPath.putAim(kind: kind), body.toJson()) as Json);
  /// The pulse through a workout, from its beginning to its end, and its load.
  Future<WorkoutHeart> getWorkoutHeart({required String id}) async => WorkoutHeart.fromJson(await send('GET', ApiPath.getWorkoutHeart(id: id)) as Json);
  /// Send the pulse one tracker measured through a workout.
  Future<WorkoutHeart> putWorkoutHeart({required String id, required WorkoutHeartInput body}) async => WorkoutHeart.fromJson(await send('PUT', ApiPath.putWorkoutHeart(id: id), body.toJson()) as Json);
  /// Send what one phone recorded of its own use.
  Future<SignalsSaved> syncScreen({required ScreenInput body}) async => SignalsSaved.fromJson(await send('PUT', ApiPath.syncScreen(), body.toJson()) as Json);
  /// Remove everything the phones of the person sent of their use.
  Future<ScreenForgotten> forgetScreen() async => ScreenForgotten.fromJson(await send('DELETE', ApiPath.forgetScreen()) as Json);
  /// Whether the person linked WakaTime, how the last reading went, and how many days there are.
  Future<CodingLink> getCodingLink() async => CodingLink.fromJson(await send('GET', ApiPath.getCodingLink()) as Json);
  /// Link WakaTime with a token of the person, or replace the token.
  Future<CodingLink> putCodingLink({required CodingLinkInput body}) async => CodingLink.fromJson(await send('PUT', ApiPath.putCodingLink(), body.toJson()) as Json);
  /// Forget the token, and with `days=true` the days read with it as well.
  Future<CodingLink> removeCodingLink({String? days}) async => CodingLink.fromJson(await send('DELETE', ApiPath.removeCodingLink(days: days)) as Json);
  /// Read today and yesterday from WakaTime now instead of at the next hour.
  Future<CodingLink> refreshCoding() async => CodingLink.fromJson(await send('POST', ApiPath.refreshCoding()) as Json);
  /// The totals of every day between two, what is usual for the person, and where the time mostly went.
  Future<TimeReport> listTime({required String from, required String to}) async => TimeReport.fromJson(await send('GET', ApiPath.listTime(from: from, to: to)) as Json);
  /// One day on the clock: sleep, workouts, the plan, coding, the phone and steps.
  Future<TimeDay> getTimeDay({required String date}) async => TimeDay.fromJson(await send('GET', ApiPath.getTimeDay(date: date)) as Json);
  /// Journal entries between two days, newest first.
  Future<JournalEntryList> listJournal({required String from, required String to}) async => JournalEntryList.fromJson(await send('GET', ApiPath.listJournal(from: from, to: to)) as Json);
  /// One journal entry.
  Future<JournalEntry> getJournalEntry({required String id}) async => JournalEntry.fromJson(await send('GET', ApiPath.getJournalEntry(id: id)) as Json);
  /// Create a journal entry or replace it; the id is chosen by the client.
  Future<JournalEntrySaved> putJournalEntry({required String id, required JournalEntryInput body}) async => JournalEntrySaved.fromJson(await send('PUT', ApiPath.putJournalEntry(id: id), body.toJson()) as Json);
  /// Remove a journal entry; answers the same whether or not there was one.
  Future<Removed> deleteJournalEntry({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteJournalEntry(id: id)) as Json);
  /// Foods matching what was typed; with nothing typed, the foods logged most recently.
  Future<FoodList> searchFoods({String? q, String? shops}) async => FoodList.fromJson(await send('GET', ApiPath.searchFoods(q: q, shops: shops)) as Json);
  /// The product behind a barcode: the person's own, or what Open Food Facts says about it.
  Future<BarcodeLookup> lookUpBarcode({required String barcode}) async => BarcodeLookup.fromJson(await send('GET', ApiPath.lookUpBarcode(barcode: barcode)) as Json);
  /// One food with everything known about 100 g of it.
  Future<Food> getFood({required String id}) async => Food.fromJson(await send('GET', ApiPath.getFood(id: id)) as Json);
  /// Create one of the person's own products or change it; the id is chosen by the client.
  Future<Food> putFood({required String id, required FoodInput body}) async => Food.fromJson(await send('PUT', ApiPath.putFood(id: id), body.toJson()) as Json);
  /// Remove one of the person's own products; answers the same whether or not there was one.
  Future<Removed> deleteFood({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteFood(id: id)) as Json);
  /// The vitamins and minerals in 100 g of a food, next to what is enough for this person for a day.
  Future<ProductNutrients> getFoodNutrients({required String id, required String date}) async => ProductNutrients.fromJson(await send('GET', ApiPath.getFoodNutrients(id: id, date: date)) as Json);
  /// What was eaten on a day, what it adds up to, and the targets in force on that day.
  Future<NutritionDay> getNutritionDay({required String date}) async => NutritionDay.fromJson(await send('GET', ApiPath.getNutritionDay(date: date)) as Json);
  /// Average vitamins and minerals over the last days, next to reference values for adults.
  Future<NutrientReport> getNutrientReport({required String date, String? days}) async => NutrientReport.fromJson(await send('GET', ApiPath.getNutrientReport(date: date, days: days)) as Json);
  /// The person's own recipes, by name.
  Future<RecipeList> listRecipes() async => RecipeList.fromJson(await send('GET', ApiPath.listRecipes()) as Json);
  /// The recipes that come with the app, by name; the steps are in the recipe itself.
  Future<ReadyRecipeList> listReadyRecipes() async => ReadyRecipeList.fromJson(await send('GET', ApiPath.listReadyRecipes()) as Json);
  /// Have the model compose new recipes out of picked products; nothing is saved.
  Future<RecipeIdeaList> composeRecipes({required RecipeIdeasInput body}) async => RecipeIdeaList.fromJson(await send('POST', ApiPath.composeRecipes(), body.toJson()) as Json);
  /// How good for health a dish of these ingredients would be; nothing is saved.
  Future<DishScored> scoreDish({required DishToScore body}) async => DishScored.fromJson(await send('POST', ApiPath.scoreDish(), body.toJson()) as Json);
  /// One recipe, the person's own or a ready-made one.
  Future<Recipe> getRecipe({required String id}) async => Recipe.fromJson(await send('GET', ApiPath.getRecipe(id: id)) as Json);
  /// Save a recipe; the dish becomes a food with the same id. Remove it as a food.
  Future<Recipe> putRecipe({required String id, required RecipeInput body}) async => Recipe.fromJson(await send('PUT', ApiPath.putRecipe(id: id), body.toJson()) as Json);
  /// The vitamins and minerals in a portion of a dish, worked out from its ingredients, next to what is enough for this person for a day.
  Future<NutrientsInside> getRecipeNutrients({required String id, required String date}) async => NutrientsInside.fromJson(await send('GET', ApiPath.getRecipeNutrients(id: id, date: date)) as Json);
  /// The energy the person uses a day, worked out from four weeks of their diary and weighings.
  Future<Expenditure> getExpenditure({required String date}) async => Expenditure.fromJson(await send('GET', ApiPath.getExpenditure(date: date)) as Json);
  /// Log something eaten, or change the entry; the id is chosen by the client.
  Future<DiaryEntrySaved> putDiaryEntry({required String id, required DiaryEntryInput body}) async => DiaryEntrySaved.fromJson(await send('PUT', ApiPath.putDiaryEntry(id: id), body.toJson()) as Json);
  /// Remove a diary entry; answers the same whether or not there was one.
  Future<Removed> deleteDiaryEntry({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteDiaryEntry(id: id)) as Json);
  /// The daily targets in force on a day, or null when none were ever set.
  Future<NutritionTargetsState> getNutritionTargets({required String date}) async => NutritionTargetsState.fromJson(await send('GET', ApiPath.getNutritionTargets(date: date)) as Json);
  /// Set the daily targets from a day on; earlier days keep theirs.
  Future<NutritionTargets> putNutritionTargets({required NutritionTargetsInput body}) async => NutritionTargets.fromJson(await send('PUT', ApiPath.putNutritionTargets(), body.toJson()) as Json);
  /// The person's meal plans, with what is in them and how good each is for health.
  Future<MealPlanList> listMealPlans() async => MealPlanList.fromJson(await send('GET', ApiPath.listMealPlans()) as Json);
  /// How good days of eating are for health, and how they fit the targets of the person; nothing is saved.
  Future<MealPlanRating> rateMealPlan({required MealPlanDays body}) async => MealPlanRating.fromJson(await send('POST', ApiPath.rateMealPlan(), body.toJson()) as Json);
  /// Dishes for the empty meals, picked from recipes by the targets of the person, without any model; nothing is saved.
  Future<MealPlanProposal> proposeMealPlan({required MealPlanProposalInput body}) async => MealPlanProposal.fromJson(await send('POST', ApiPath.proposeMealPlan(), body.toJson()) as Json);
  /// What goes into the dishes of the days, for the shopping list; nothing is saved.
  Future<MealPlanIngredients> getMealPlanIngredients({required MealPlanDays body}) async => MealPlanIngredients.fromJson(await send('POST', ApiPath.getMealPlanIngredients(), body.toJson()) as Json);
  /// Save a plan whole, as the device has it; one that is not newer than what is stored changes nothing.
  Future<MealPlan> putMealPlan({required String id, required MealPlanInput body}) async => MealPlan.fromJson(await send('PUT', ApiPath.putMealPlan(id: id), body.toJson()) as Json);
  /// Remove a plan; answers the same whether or not there was one.
  Future<Removed> deleteMealPlan({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteMealPlan(id: id)) as Json);
  /// All the shopping lists: what to buy on each, and what is in the basket already.
  Future<Shopping> getShopping() async => Shopping.fromJson(await send('GET', ApiPath.getShopping()) as Json);
  /// Begin a list or rename it; the id is chosen by the client.
  Future<NamedList> putShoppingList({required String id, required NamedListInput body}) async => NamedList.fromJson(await send('PUT', ApiPath.putShoppingList(id: id), body.toJson()) as Json);
  /// Remove a list with everything on it; answers the same whether or not it was there.
  Future<Removed> deleteShoppingList({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteShoppingList(id: id)) as Json);
  /// The main shopping list alone, for an app from before there were many.
  Future<ShoppingList> listShopping() async => ShoppingList.fromJson(await send('GET', ApiPath.listShopping()) as Json);
  /// Put something on the list, change it or tick it off; the id is chosen by the client.
  Future<ShoppingItem> putShoppingItem({required String id, required ShoppingItemInput body}) async => ShoppingItem.fromJson(await send('PUT', ApiPath.putShoppingItem(id: id), body.toJson()) as Json);
  /// Take something off the list; answers the same whether or not it was there.
  Future<Removed> deleteShoppingItem({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteShoppingItem(id: id)) as Json);
  /// Send a photograph, to be named afterwards by an exercise or a recipe; one that nothing names is deleted after a week. Sent again, it changes nothing.
  Future<Picture> putPicture({required String id, required PictureInput body}) async => Picture.fromJson(await send('PUT', ApiPath.putPicture(id: id), body.toJson()) as Json);
  /// Places for a town, a street or a postcode somebody typed; nothing is kept.
  Future<PlaceList> findPlaces({required PlaceQuery body}) async => PlaceList.fromJson(await send('POST', ApiPath.findPlaces(), body.toJson()) as Json);
  /// Supermarkets and convenience stores around a point; the point is not kept.
  Future<NearbyShops> findShops({required NearbyQuery body}) async => NearbyShops.fromJson(await send('POST', ApiPath.findShops(), body.toJson()) as Json);
  /// The shops the person goes to.
  Future<ShopList> listShops() async => ShopList.fromJson(await send('GET', ApiPath.listShops()) as Json);
  /// Add a shop to one's own; the id is chosen by the client.
  Future<Shop> putShop({required String id, required ShopInput body}) async => Shop.fromJson(await send('PUT', ApiPath.putShop(id: id), body.toJson()) as Json);
  /// Take a shop off one's own; answers the same whether or not it was there.
  Future<Removed> deleteShop({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteShop(id: id)) as Json);
  /// Prices outside offers: those paid, those before an offer in leaflets, and Open Prices of the chains of one's shops.
  Future<PriceList> listPrices({required String date}) async => PriceList.fromJson(await send('GET', ApiPath.listPrices(date: date)) as Json);
  /// What the sites of the chains of one's shops ask for things on a list or in a recipe. Nothing is saved: there are too many names for an address.
  Future<SitePrices> findSitePrices({required NamesToPrice body}) async => SitePrices.fromJson(await send('POST', ApiPath.findSitePrices(), body.toJson()) as Json);
  /// What one thing has cost: in its offers, also those long over, and outside them; named by a product of a shop or by an offer about it.
  Future<PriceHistory> getPriceHistory({required String id, required String date}) async => PriceHistory.fromJson(await send('GET', ApiPath.getPriceHistory(id: id, date: date)) as Json);
  /// Note down a price paid, or change it; the id is chosen by the client.
  Future<Price> putPrice({required String id, required PriceInput body}) async => Price.fromJson(await send('PUT', ApiPath.putPrice(id: id), body.toJson()) as Json);
  /// Take a price paid off; answers the same whether or not it was there.
  Future<Removed> deletePrice({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deletePrice(id: id)) as Json);
  /// Food of the chains, on offer or not, with what is known of it, a part at a time; empty where nobody loaded it.
  Future<ShopProductList> listShopProducts({required String date, String? q, String? chains, ShopAisle? aisle, String? claims, String? priced, String? confirmed, String? rated, String? withList, String? once, String? order, int? offset, int? limit}) async => ShopProductList.fromJson(await send('GET', ApiPath.listShopProducts(date: date, q: q, chains: chains, aisle: aisle, claims: claims, priced: priced, confirmed: confirmed, rated: rated, withList: withList, once: once, order: order, offset: offset, limit: limit)) as Json);
  /// The chains there are products of.
  Future<ShopChainList> listShopChains() async => ShopChainList.fromJson(await send('GET', ApiPath.listShopChains()) as Json);
  /// The products the person's offers of the last three months may be about, and the prices they have paid.
  Future<ShopProducts> listMyShopProducts({required String date}) async => ShopProducts.fromJson(await send('GET', ApiPath.listMyShopProducts(date: date)) as Json);
  /// The same thing in other chains, what has the same name there, and what is of the same kind in any chain.
  Future<ShopProductsLike> listShopProductsLike({required String name, required String plain, required String chain, FoodCategory? category, String? id}) async => ShopProductsLike.fromJson(await send('GET', ApiPath.listShopProductsLike(name: name, plain: plain, chain: chain, category: category, id: id)) as Json);
  /// The products of the shops that some foods of the app are. Nothing is saved: there are too many of them for an address.
  Future<ShopProducts> findShopProductsOfFoods({required FoodIds body}) async => ShopProducts.fromJson(await send('POST', ApiPath.findShopProductsOfFoods(), body.toJson()) as Json);
  /// Products of Open Food Facts by the words of their names, without those among the products of the shops: nobody knows who sells them, nor for how much.
  Future<SimilarProductList> listOtherProducts({String? q}) async => SimilarProductList.fromJson(await send('GET', ApiPath.listOtherProducts(q: q)) as Json);
  /// One product, by any number its shop has it under.
  Future<ShopProduct> getShopProduct({required String id}) async => ShopProduct.fromJson(await send('GET', ApiPath.getShopProduct(id: id)) as Json);
  /// The vitamins and minerals in 100 g of a product, worked out from its ingredients, next to what is enough for this person for a day.
  Future<ProductNutrients> getShopProductNutrients({required String id, required String date}) async => ProductNutrients.fromJson(await send('GET', ApiPath.getShopProductNutrients(id: id, date: date)) as Json);
  /// Read the offers on one page of a leaflet with the model; nothing is saved, and the picture is not kept.
  Future<LeafletPage> readLeaflet({required LeafletPageInput body}) async => LeafletPage.fromJson(await send('POST', ApiPath.readLeaflet(), body.toJson()) as Json);
  /// The offers that hold on a day or begin later.
  Future<OfferList> listOffers({required String date}) async => OfferList.fromJson(await send('GET', ApiPath.listOffers(date: date)) as Json);
  /// Save offers, all or none; the ids are chosen by the client.
  Future<OfferList> putOffers({required OffersInput body}) async => OfferList.fromJson(await send('PUT', ApiPath.putOffers(), body.toJson()) as Json);
  /// Things that were on offer in the last 90 days: the last offer of each that is not on offer now, and the newest with a picture when the last one has none.
  Future<EndedOffers> listEndedOffers({required String date}) async => EndedOffers.fromJson(await send('GET', ApiPath.listEndedOffers(date: date)) as Json);
  /// The vitamins and minerals in 100 g of what an offer is about, by its product or else by its name, next to what is enough for this person for a day.
  Future<ProductNutrients> getOfferNutrients({required String id, required String date}) async => ProductNutrients.fromJson(await send('GET', ApiPath.getOfferNutrients(id: id, date: date)) as Json);
  /// Products an offer may be about, from Open Food Facts and the catalogue of foods, found by the name.
  Future<SimilarProductList> listSimilarProducts({required String id}) async => SimilarProductList.fromJson(await send('GET', ApiPath.listSimilarProducts(id: id)) as Json);
  /// Say which product an offer is about, or that it is none of those found; the server does not change it afterwards.
  Future<Offer> chooseOfferProduct({required String id, required OfferProductInput body}) async => Offer.fromJson(await send('PUT', ApiPath.chooseOfferProduct(id: id), body.toJson()) as Json);
  /// Remove an offer; answers the same whether or not it was there.
  Future<Removed> deleteOffer({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteOffer(id: id)) as Json);
  /// Whether the server loads leaflets by itself, whose and how often, and what came of it.
  Future<Leaflets> getLeaflets() async => Leaflets.fromJson(await send('GET', ApiPath.getLeaflets()) as Json);
  /// Have the server load leaflets by itself, or stop it; switched on, it begins at once.
  Future<Leaflets> putLeaflets({required LeafletSettings body}) async => Leaflets.fromJson(await send('PUT', ApiPath.putLeaflets(), body.toJson()) as Json);
  /// Tasks and events between two days; with `open`, also every task still to do.
  Future<PlannerList> listPlanner({required String from, required String to, String? open}) async => PlannerList.fromJson(await send('GET', ApiPath.listPlanner(from: from, to: to, open: open)) as Json);
  /// Create a task or an event, or replace it; the id is chosen by the client.
  Future<PlannerItemSaved> putPlannerItem({required String id, required PlannerItemInput body}) async => PlannerItemSaved.fromJson(await send('PUT', ApiPath.putPlannerItem(id: id), body.toJson()) as Json);
  /// Remove a task or an event.
  Future<Removed> deletePlannerItem({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deletePlannerItem(id: id)) as Json);
  /// What training puts on the days between two days.
  Future<PlannerLayers> getPlannerLayers({required String from, required String to, required String date}) async => PlannerLayers.fromJson(await send('GET', ApiPath.getPlannerLayers(from: from, to: to, date: date)) as Json);
  /// Whether the assistant is there, what it may read, and what it cost this month.
  Future<AssistantState> getAssistant() async => AssistantState.fromJson(await send('GET', ApiPath.getAssistant()) as Json);
  /// Switch the assistant on or off and choose what it may read.
  Future<AssistantState> putAssistantSettings({required AssistantSettingsInput body}) async => AssistantState.fromJson(await send('PUT', ApiPath.putAssistantSettings(), body.toJson()) as Json);
  /// Have the review of the week written by itself on Monday, from an hour of the person's own clock, or stop.
  Future<AssistantState> putAssistantWeekly({required AssistantWeekly body}) async => AssistantState.fromJson(await send('PUT', ApiPath.putAssistantWeekly(), body.toJson()) as Json);
  /// The latest conversations, newest first.
  Future<ConversationList> listConversations() async => ConversationList.fromJson(await send('GET', ApiPath.listConversations()) as Json);
  /// A conversation with its messages and proposals.
  Future<ConversationView> getConversation({required String id}) async => ConversationView.fromJson(await send('GET', ApiPath.getConversation(id: id)) as Json);
  /// Remove a conversation for good; what was accepted from it stays.
  Future<Removed> deleteConversation({required String id}) async => Removed.fromJson(await send('DELETE', ApiPath.deleteConversation(id: id)) as Json);
  /// Accept or reject a proposal; accepting puts it into the app.
  Future<AssistantAction> decideAssistantAction({required String id, required ActionDecision body}) async => AssistantAction.fromJson(await send('PUT', ApiPath.decideAssistantAction(id: id), body.toJson()) as Json);
  /// The summaries already written for a day and its week.
  Future<AssistantSummaries> getAssistantSummaries({required String date}) async => AssistantSummaries.fromJson(await send('GET', ApiPath.getAssistantSummaries(date: date)) as Json);
  /// Write the summary of a day, or of its week up to that day, in place of an earlier one.
  Future<AssistantSummary> putAssistantSummary({required SummaryKind kind, required String date}) async => AssistantSummary.fromJson(await send('PUT', ApiPath.putAssistantSummary(kind: kind, date: date)) as Json);
  /// The weeks that have a review, newest first.
  Future<WeekList> listAssistantWeeks() async => WeekList.fromJson(await send('GET', ApiPath.listAssistantWeeks()) as Json);
  /// The review of the week a day belongs to, with the numbers it was written from.
  Future<WeekReview> getAssistantWeek({required String date}) async => WeekReview.fromJson(await send('GET', ApiPath.getAssistantWeek(date: date)) as Json);
  /// The assistants the person connected, in the order they were added.
  Future<ConnectionList> listConnections() async => ConnectionList.fromJson(await send('GET', ApiPath.listConnections()) as Json);
  /// Connect another assistant; its key is in this answer only.
  Future<ConnectionKey> addConnection({required NewConnection body}) async => ConnectionKey.fromJson(await send('POST', ApiPath.addConnection(), body.toJson()) as Json);
  /// Change what a connection is called and what it may read, add and change; its key stays.
  Future<Connection> saveConnection({required String id, required ConnectionInput body}) async => Connection.fromJson(await send('PUT', ApiPath.saveConnection(id: id), body.toJson()) as Json);
  /// Remove a connection with its key and the list of what it did; answers the same whether or not there was one.
  Future<ConnectionRemoved> removeConnection({required String id}) async => ConnectionRemoved.fromJson(await send('DELETE', ApiPath.removeConnection(id: id)) as Json);
  /// Give a connection a new key; the one before it stops working at once.
  Future<ConnectionKey> renewConnectionKey({required String id}) async => ConnectionKey.fromJson(await send('POST', ApiPath.renewConnectionKey(id: id)) as Json);
  /// What a connection added and changed, the latest first, at most a hundred.
  Future<ConnectionChangeList> listConnectionChanges({required String id}) async => ConnectionChangeList.fromJson(await send('GET', ApiPath.listConnectionChanges(id: id)) as Json);
  /// Put back what was there before a change.
  Future<ConnectionChange> restoreConnectionChange({required String id, required String changeId}) async => ConnectionChange.fromJson(await send('POST', ApiPath.restoreConnectionChange(id: id, changeId: changeId)) as Json);
}
