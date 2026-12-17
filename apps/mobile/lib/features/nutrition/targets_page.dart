import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import 'nutrition_store.dart';

const _defaultRate = 0.5;

/// The most each field takes: the limits of the contract, so a slip of the finger stops here.
const _limits = {'kcal': 10000.0, 'proteinG': 1000.0, 'fatG': 1000.0, 'carbsG': 2000.0, 'fiberG': 200.0};

/// Daily targets: a starting point worked out from a few facts about the person, which they can then
/// change number by number. The page says what is a measured relationship, what is a convention, and
/// that none of it is a verdict.
class TargetsPage extends ConsumerStatefulWidget {
  const TargetsPage({super.key});

  @override
  ConsumerState<TargetsPage> createState() => _TargetsPageState();
}

class _TargetsPageState extends ConsumerState<TargetsPage> {
  Sex? _sex;
  int? _age;
  double? _height;
  double? _weight;
  ActivityLevel _activity = ActivityLevel.light;
  WeightAim _goal = WeightAim.maintain;
  double _rate = _defaultRate;
  double _protein = proteinPerKg.start;
  double? _measured;

  /// What four weeks of the diary and the scale say, next to what the equation says.
  Expenditure? _expenditure;

  /// The numbers that will be saved: the suggestion, until the person changes one.
  Map<String, int?> _numbers = {};

  /// A number was typed in by hand: the suggestion no longer replaces what is in the fields.
  bool _touched = false;

  /// The form waits for what the server knows, so an answer cannot overwrite what is being typed.
  bool _ready = false;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final store = ref.read(nutritionProvider);
    final profile = ref.read(sessionProvider).profile;
    _sex = profile?.sex;
    _age = profile?.birthDate == null ? null : ageOn(profile!.birthDate!, store.currentDate);
    _height = profile?.heightCm;
    Future.microtask(() => _load(store));
  }

  Future<void> _load(NutritionStore store) async {
    final to = store.currentDate;
    NutritionTargets? before;
    double? latest;
    Expenditure? expenditure;
    try {
      before = (await store.api.getNutritionTargets(date: to)).targets;
      // The latest weighing is the weight to start from.
      latest = (await store.api.listMeasurements(metric: MeasurementMetric.weight, from: addDays(to, -120), to: to)).items.lastOrNull?.value;
      expenditure = await store.api.getExpenditure(date: to);
    } on Object {
      // Without a connection the form starts from what the phone has.
      before ??= store.day?.targets;
    }
    if (!mounted) return;
    setState(() {
      _startFrom(before);
      _expenditure = expenditure;
      if (latest != null) _weight = latest;
      _follow();
      _ready = true;
    });
  }

  /// Starts the form from targets set before: the facts they were worked out from, or the numbers alone.
  void _startFrom(NutritionTargets? targets) {
    if (targets == null) return;
    if (targets.method case final method?) {
      _sex = method.sex;
      _age = method.ageYears;
      _height = method.heightCm;
      _weight = method.weightKg;
      _activity = method.activity;
      _goal = method.goal;
      // Keeping a pace of zero would leave the pace field empty when the goal is changed.
      _rate = method.ratePercent > 0 ? method.ratePercent : _defaultRate;
      _protein = method.proteinPerKg;
      _measured = method.measuredKcal;
    }
    _numbers = {'kcal': targets.kcal, 'proteinG': targets.proteinG, 'fatG': targets.fatG, 'carbsG': targets.carbsG, 'fiberG': targets.fiberG};
    _touched = targets.method == null;
  }

  TargetMethod? get _method => switch ((_sex, _age, _height, _weight)) {
    (final sex?, final age?, final height?, final weight?) when age >= 14 && height >= 100 && weight >= 30 => TargetMethod(
      sex: sex,
      ageYears: age,
      heightCm: height,
      weightKg: weight,
      activity: _activity,
      goal: _goal,
      ratePercent: _goal == WeightAim.maintain ? 0 : _rate,
      proteinPerKg: _protein,
      measuredKcal: _measured,
    ),
    _ => null,
  };

  SuggestedTargets? get _suggestion => switch (_method) {
    null => null,
    final method => suggestTargets(
      sex: method.sex,
      ageYears: method.ageYears,
      heightCm: method.heightCm,
      weightKg: method.weightKg,
      activity: method.activity,
      goal: method.goal,
      ratePercent: method.ratePercent,
      protein: method.proteinPerKg,
      measuredKcal: method.measuredKcal,
    ),
  };

  /// The numbers follow the facts until one of them was typed in by hand.
  void _follow() {
    final suggested = _suggestion;
    if (_touched || suggested == null) return;
    _numbers = {'kcal': suggested.kcal, 'proteinG': suggested.proteinG, 'fatG': suggested.fatG, 'carbsG': suggested.carbsG, 'fiberG': suggested.fiberG};
  }

  void _fact(void Function() change) => setState(() {
    change();
    _follow();
  });

  Future<void> _save() async {
    await leaveField();
    final numbers = [for (final key in _limits.keys) ?_numbers[key]];
    if (numbers.length < _limits.length || numbers.first < 800) return toast(t('nutrition.targets.incomplete'), icon: LucideIcons.pencil);
    if (!mounted) return;
    setState(() => _saving = true);
    final store = ref.read(nutritionProvider);
    final [kcal, proteinG, fatG, carbsG, fiberG] = numbers;
    try {
      await store.saveTargets(
        NutritionTargetsInput(
          kcal: kcal,
          proteinG: proteinG,
          fatG: fatG,
          carbsG: carbsG,
          fiberG: fiberG,
          // The way the numbers were worked out is kept only while they are still the worked-out ones.
          method: _touched ? null : _method,
          effectiveFrom: store.currentDate,
        ),
      );
      toast(t('nutrition.targets.saved'), icon: LucideIcons.check);
      if (mounted) context.pop();
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _numberOf(String key, double? value, ValueChanged<double?> onChanged, {required double max, bool integer = false}) => Field(
    t('nutrition.targets.$key'),
    child: NumberBox(value: value, integer: integer, max: max, label: t('nutrition.targets.$key'), onChanged: onChanged),
  );

  Widget _choice<T>(String key, T value, Map<T, String> options, ValueChanged<T> onChanged, {String? help}) => Field(
    t('nutrition.targets.$key'),
    help: help,
    child: Choice<T>(value: value, options: options, onChanged: onChanged),
  );

  /// The steps offered, and the value set before when it is none of them.
  Map<double, String> _steps(List<double> steps, double value, String Function(double step) name) => {
    for (final step in {...steps, value}.toList()..sort()) step: name(step),
  };

  @override
  Widget build(BuildContext context) => PageBody(
    title: t('nutrition.targets.title'),
    description: t('nutrition.targets.lead'),
    children: _ready ? [_about(), if (_expenditure case final known?) _fromOwnData(known), _targets(), _honest()] : const [Waiting()],
  );

  Widget _about() => AppCard(
    child: Gaps(16, [
      Heading(t('nutrition.targets.about')),
      Pair(
        _choice<Sex?>('sexLabel', _sex, {
          if (_sex == null) null: t('nutrition.targets.choose'),
          for (final sex in Sex.values) sex: t('nutrition.targets.sex.${sex.wire}'),
        }, (value) => _fact(() => _sex = value)),
        _numberOf('age', _age?.toDouble(), (value) => _fact(() => _age = value?.toInt()), max: 110, integer: true),
      ),
      Pair(
        _numberOf('height', _height, (value) => _fact(() => _height = value), max: 250),
        _numberOf('weight', _weight, (value) => _fact(() => _weight = value), max: 400),
      ),
      _choice('activityLabel', _activity, {
        for (final level in ActivityLevel.values) level: t('nutrition.targets.activity.${level.wire}'),
      }, (value) => _fact(() => _activity = value)),
      _choice('goalLabel', _goal, {for (final goal in WeightAim.values) goal: t('nutrition.targets.goal.${goal.wire}')}, (value) {
        _fact(() {
          _goal = value;
          // A pace the new goal does not allow gives way to the fastest one it does.
          if (value != WeightAim.maintain && _rate > maxRatePercent[value]!) _rate = maxRatePercent[value]!;
        });
      }),
      if (_goal != WeightAim.maintain)
        _choice(
          'rateLabel',
          _rate,
          _steps(
            [
              ...const [0.25, 0.5, 0.75, 1.0].where((rate) => rate <= maxRatePercent[_goal]!),
            ],
            _rate,
            (rate) => t('nutrition.targets.rateOption', {'rate': formatDecimal(rate)}),
          ),
          (value) => _fact(() => _rate = value),
          help: t('nutrition.targets.rateHelp'),
        ),
      _choice(
        'proteinLabel',
        _protein,
        _steps(const [1.6, 1.8, 2, 2.2], _protein, (grams) => t('nutrition.targets.proteinOption', {'grams': formatDecimal(grams, 1)})),
        (value) => _fact(() => _protein = value),
      ),
    ]),
  );

  Widget _fromOwnData(Expenditure known) => AppCard(
    child: Gaps(8, [
      Heading(t('nutrition.targets.measured.title')),
      if (known.kcal == null)
        Text(t('nutrition.targets.measured.missing', {'days': known.diaryDays, 'weighings': known.weighings}), style: context.smallMuted)
      else ...[
        Text(t('nutrition.targets.measured.result', {'kcal': formatDecimal(known.kcal, 0)}), style: context.body),
        Text(
          t('nutrition.targets.measured.basis', {
            'eaten': formatDecimal(known.eatenKcal ?? 0, 0),
            'days': known.diaryDays,
            'pace': formatDecimal(known.perWeekKg),
          }),
          style: context.smallMuted,
        ),
        SwitchRow(
          t('nutrition.targets.measured.use'),
          description: t('nutrition.targets.measured.useHelp'),
          value: _measured != null,
          onChanged: (on) => _fact(() => _measured = on ? known.kcal : null),
        ),
      ],
    ]),
  );

  Widget _targets() {
    final suggested = _suggestion;
    final kcal = _numbers['kcal'];
    Widget number(String key) => Field(
      t('nutrition.targets.fields.$key'),
      child: NumberBox(
        value: _numbers[key]?.toDouble(),
        integer: true,
        max: _limits[key]!,
        label: t('nutrition.targets.fields.$key'),
        onChanged: (value) => setState(() {
          _numbers = {..._numbers, key: value?.toInt()};
          _touched = true;
        }),
      ),
    );
    return AppCard(
      child: Gaps(16, [
        Gaps(4, [
          Heading(
            t('nutrition.targets.numbers'),
            trailing: _touched && suggested != null
                ? Btn(
                    t('nutrition.targets.useSuggestion'),
                    look: Look.link,
                    small: true,
                    onPressed: () => setState(() {
                      _touched = false;
                      _follow();
                    }),
                  )
                : null,
          ),
          Text(
            suggested == null
                ? t('nutrition.targets.fillIn')
                : [
                    t('nutrition.targets.basis', {'resting': suggested.restingKcal, 'maintenance': suggested.maintenanceKcal}),
                    if (suggested.raisedToResting) t('nutrition.targets.raised'),
                  ].join(' '),
            style: context.smallMuted,
          ),
        ]),
        number('kcal'),
        Pair(number('proteinG'), number('fatG')),
        Pair(number('carbsG'), number('fiberG')),
        // A target typed in below what the body uses at rest gets a calm note, not a refusal.
        if (suggested != null && kcal != null && kcal < suggested.restingKcal)
          Notice(t('nutrition.targets.belowResting', {'resting': suggested.restingKcal}), icon: LucideIcons.info),
        Btn(t('nutrition.targets.save'), onPressed: _save, loading: _saving, block: true),
      ]),
    );
  }

  Widget _honest() {
    final content = ref.read(contentProvider);
    return Gaps(8, [
      for (final key in ['honest', 'protein', 'conventions', 'startingPoint']) Text(t('nutrition.targets.$key'), style: context.smallMuted),
      Sources([
        content.source('mifflin1990'),
        content.source('frankenfield2005'),
        ...?content.habitLibrary.where((habit) => habit.id == 'protein').firstOrNull?.sources.take(1),
      ]),
    ]);
  }
}
