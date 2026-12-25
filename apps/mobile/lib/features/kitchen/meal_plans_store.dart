import 'dart:async';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/ids.dart';
import '../../domain/meal_plans.dart';

final mealPlansProvider = personalStore(MealPlansStore.new);

const _plansKey = 'meal-plans';

/// As long as the name of a plan may be.
const maxPlanName = 80;

/// A meal plan as this phone has it. Only the server can score: after a change of the days here the
/// score is not known until it answers, which is something else than a plan too little is known of.
class KeptPlan {
  const KeptPlan({required this.id, required this.rev, required this.name, required this.days, this.score, this.isRated = false});

  factory KeptPlan.of(MealPlan plan) => KeptPlan(id: plan.id, rev: plan.rev, name: plan.name, days: plan.days, score: plan.score, isRated: true);

  factory KeptPlan.fromJson(Json json) => KeptPlan(
    id: json['id'] as String,
    rev: json['rev'] as int,
    name: json['name'] as String,
    days: [for (final day in json['days'] as List) MealPlanDay.fromJson(day as Json)],
    score: json['score'] == null ? null : PlanScore.fromJson(json['score'] as Json),
    isRated: json.containsKey('score'),
  );

  final String id;

  /// Goes up with every change on a phone. The server ignores what is not newer than what it has.
  final int rev;
  final String name;
  final List<MealPlanDay> days;

  /// null when too little is known of what is in the plan, or, while it is not [isRated], when the server has not said.
  final PlanScore? score;
  final bool isRated;

  Json toJson() => {
    'id': id,
    'rev': rev,
    'name': name,
    'days': [for (final day in days) day.toJson()],
    if (isRated) 'score': score?.toJson(),
  };

  MealPlanInput get input => MealPlanInput(rev: rev, name: name, days: planDaysOf(days));

  /// Another name leaves the plan as good as it was; other days do not.
  KeptPlan _changed({String? name, List<MealPlanDay>? days}) =>
      KeptPlan(id: id, rev: rev + 1, name: name ?? this.name, days: days ?? this.days, score: days == null ? score : null, isRated: days == null && isRated);
}

/// Meal plans. A plan is one document: a change is shown at once, kept on the phone and sent whole
/// through the outbox, with a revision that goes up, so a newer change simply takes the place of one
/// that still waits. How good the days are, dishes for the empty meals and what to buy only the
/// server can tell.
class MealPlansStore extends PersonalStore {
  MealPlansStore(super.ref);

  List<KeptPlan> plans = const [];
  bool loaded = false;
  String? errorKey;

  /// False with an older server, which has no meal plans: then nothing leads to them. null until it has said.
  bool? knows;

  KeptPlan? find(String id) => plans.where((plan) => plan.id == id).firstOrNull;

  Future<void> _keep() => keep(_plansKey, {
    'items': [for (final plan in plans) plan.toJson()],
  });

  /// What the phone has at once, then what the server says when it answers.
  Future<void> load() async {
    errorKey = null;
    if (!loaded) {
      final stored = await kept(_plansKey, (json) => [for (final plan in json['items'] as List) KeptPlan.fromJson(plan as Json)]);
      if (stored != null && !loaded) {
        plans = stored;
        loaded = true;
        changed();
      }
    }
    try {
      await sendFirst();
      final asked = changes;
      final fresh = await api.listMealPlans();
      if (isGone) return;
      knows = true;
      // Something was changed here while the answer was on its way: it is already out of date.
      if (!outdated(asked)) {
        plans = [for (final plan in fresh.items) KeptPlan.of(plan)];
        loaded = true;
        await _keep();
      }
    } on Object catch (error) {
      if (error case ApiProblem(status: 404)) {
        knows = false;
      } else if (!loaded) {
        errorKey = problemMessageKey(error);
      }
    }
    changed();
  }

  /// Keeps the plans as they are now shown, and takes the server's when the change is through.
  Future<void> _send(String method, String id, [Json? body]) async {
    loaded = true;
    changed();
    // Into the outbox first: once it is there, closing the app cannot lose it.
    final sent = queue(method, method == 'PUT' ? ApiPath.putMealPlan(id: id) : ApiPath.deleteMealPlan(id: id), 'meal-plan:$id', body);
    await _keep();
    if (await sent ?? false) await load();
  }

  /// Changes a plan: its name, its days or both.
  Future<void> change(String id, {String? name, List<MealPlanDay>? days}) async {
    final next = find(id)?._changed(name: name, days: days);
    if (next == null) return;
    plans = [for (final plan in plans) plan.id == id ? next : plan];
    await _send('PUT', id, next.input.toJson());
  }

  /// Puts a new plan among the others and gives its id at once: sending it may take as long as the connection does.
  String _add(String name, List<MealPlanDay> days) {
    final plan = KeptPlan(id: newId(), rev: 1, name: (name.length > maxPlanName ? name.substring(0, maxPlanName) : name).trim(), days: days);
    plans = [...plans, plan];
    unawaited(_send('PUT', plan.id, plan.input.toJson()));
    return plan.id;
  }

  /// Begins a plan with as many empty days.
  String begin(String name, int days) => _add(name, [for (var day = 0; day < days.clamp(1, maxPlanDays); day++) emptyDay()]);

  /// A second plan with the same days, to change without losing the first.
  String duplicate(KeptPlan plan, String name) => _add(name, [...plan.days.map(copyOfDay)]);

  Future<void> remove(String id) async {
    plans = [...plans.where((plan) => plan.id != id)];
    await _send('DELETE', id);
  }

  // ---- what only the server can tell; it takes the days as they are here, saved or not ----------

  Future<MealPlanRating> rate(List<MealPlanDay> days) => api.rateMealPlan(
    body: MealPlanDays(date: currentDate, days: planDaysOf(days)),
  );

  Future<MealPlanProposal> propose(List<MealPlanDay> days, {required bool meatless, required int seed}) => api.proposeMealPlan(
    body: MealPlanProposalInput(date: currentDate, days: planDaysOf(days), meatless: meatless, seed: seed),
  );

  Future<MealPlanIngredients> ingredients(List<MealPlanDay> days) => api.getMealPlanIngredients(
    body: MealPlanDays(date: currentDate, days: planDaysOf(days)),
  );
}
