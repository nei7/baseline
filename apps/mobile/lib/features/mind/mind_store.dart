import 'dart:async';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/basics.dart';
import '../../domain/dates.dart';

final mindProvider = personalStore(MindStore.new);

const _planKey = 'mind:safety-plan';

/// How far back the journal and the check-ins of the overview go.
const _overviewDays = 60;

/// The journal, the questionnaires, the mood of the last weeks and the safety plan. Nothing of the
/// journal is kept on the phone beyond the changes still waiting to be sent. The one thing kept on
/// purpose is the safety plan: it has to open in the worst moment, whatever the connection.
class MindStore extends PersonalStore {
  MindStore(super.ref);

  List<JournalEntry> entries = [];
  List<Checkin> checkins = [];
  Map<QuestionnaireId, List<QuestionnaireResponse>> responses = {for (final id in QuestionnaireId.values) id: []};

  SafetyPlan? plan;

  /// Whether it is known if there is a plan.
  bool planKnown = false;
  bool loaded = false;
  String? errorKey;

  Future<void> _takePlan(SafetyPlan? next) async {
    plan = next;
    planKnown = true;
    changed();
  }

  Future<void> loadPlan() async {
    if (!planKnown) {
      final stored = await kept(_planKey, SafetyPlanState.fromJson);
      if (stored != null && !planKnown) await _takePlan(stored.plan);
    }
    try {
      final state = await api.getSafetyPlan();
      await _takePlan(state.plan);
      await keep(_planKey, state.toJson());
    } on Exception {
      // The copy on the phone, if there is one, stays on the screen.
    }
  }

  Future<void> load() async {
    errorKey = null;
    unawaited(loadPlan());
    try {
      await sendFirst();
      final asked = changes;
      final to = currentDate;
      final from = addDays(to, -_overviewDays);
      final (journal, moods, phq9, gad7) = await (
        api.listJournal(from: from, to: to),
        api.listCheckins(from: from, to: to),
        api.listQuestionnaireResponses(questionnaire: QuestionnaireId.phq9),
        api.listQuestionnaireResponses(questionnaire: QuestionnaireId.gad7),
      ).wait.onError<ParallelWaitError<Object?, Object?>>((error, _) => throw _firstOf(error));
      if (outdated(asked)) return;
      entries = journal.items;
      checkins = moods.items;
      responses = {QuestionnaireId.phq9: phq9.items, QuestionnaireId.gad7: gad7.items};
      loaded = true;
    } on Object catch (error) {
      if (!loaded) errorKey = problemMessageKey(error);
    }
    changed();
  }

  /// An entry of the journal by id: from what is on the screen, otherwise from the server.
  Future<JournalEntry> fetchEntry(String id) async => entries.where((entry) => entry.id == id).firstOrNull ?? await api.getJournalEntry(id: id);

  /// Keeps an entry: shown at once, sent when there is a connection.
  Future<bool?> saveEntry(String id, JournalEntryInput input) {
    final now = DateTime.now().toUtc().toIso8601String();
    final existing = entries.where((entry) => entry.id == id).firstOrNull;
    final entry = JournalEntry(
      id: id,
      date: input.date,
      kind: input.kind,
      title: input.title,
      body: input.body,
      answers: input.answers,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    );
    entries = sortedBy([
      for (final other in entries)
        if (other.id != id) other,
      entry,
    ], (a, b) => a.date == b.date ? b.createdAt.compareTo(a.createdAt) : b.date.compareTo(a.date));
    changed();
    return queue('PUT', ApiPath.putJournalEntry(id: id), 'journal:$id', input.toJson());
  }

  Future<void> removeEntry(String id) async {
    entries = [
      for (final entry in entries)
        if (entry.id != id) entry,
    ];
    changed();
    await queue('DELETE', ApiPath.deleteJournalEntry(id: id), 'journal:$id');
  }

  // Questionnaires and the safety plan need a connection: the server works out the score, and a
  // plan that exists on one phone only would be missing when it is needed elsewhere.

  Future<QuestionnaireResponseSaved> saveResponse(QuestionnaireId questionnaire, QuestionnaireResponseInput input) async {
    final date = currentDate;
    final saved = await api.putQuestionnaireResponse(questionnaire: questionnaire, date: date, body: input);
    responses = {
      ...responses,
      questionnaire: sortedBy([
        for (final other in responses[questionnaire]!)
          if (other.date != date) other,
        saved.response,
      ], (a, b) => a.date.compareTo(b.date)),
    };
    changed();
    return saved;
  }

  Future<void> removeResponse(QuestionnaireId questionnaire, LocalDate date) async {
    await api.deleteQuestionnaireResponse(questionnaire: questionnaire, date: date);
    responses = {
      ...responses,
      questionnaire: [
        for (final other in responses[questionnaire]!)
          if (other.date != date) other,
      ],
    };
    changed();
  }

  Future<SafetyPlanSaved> savePlan(SafetyPlanInput input) async {
    final saved = await api.putSafetyPlan(date: currentDate, body: input);
    await _takePlan(saved.plan);
    await keep(_planKey, SafetyPlanState(plan: saved.plan).toJson());
    return saved;
  }
}

/// The reason behind several requests that failed together.
Object _firstOf(ParallelWaitError<Object?, Object?> error) {
  final (a, b, c, d) = error.errors! as (AsyncError?, AsyncError?, AsyncError?, AsyncError?);
  return (a ?? b ?? c ?? d)!.error;
}
