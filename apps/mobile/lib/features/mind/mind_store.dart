import 'dart:async';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/basics.dart';
import '../../domain/dates.dart';

final mindProvider = personalStore(MindStore.new);

/// How far back the journal and the check-ins of the overview go.
const _overviewDays = 60;

/// The journal, and the mood of the last weeks. Nothing of the journal is kept on the phone beyond
/// the changes still waiting to be sent.
class MindStore extends PersonalStore {
  MindStore(super.ref);

  List<JournalEntry> entries = [];
  List<Checkin> checkins = [];
  bool loaded = false;
  String? errorKey;

  /// The app once kept a safety plan here. The part is gone, and its copy goes from the phone too.
  Future<void> _forgetPlan() async {
    try {
      await db.forget('mind:safety-plan');
    } on Exception {
      // Nothing depends on the copy being gone.
    }
  }

  Future<void> load() async {
    errorKey = null;
    unawaited(_forgetPlan());
    try {
      await sendFirst();
      final asked = changes;
      final to = currentDate;
      final from = addDays(to, -_overviewDays);
      final (journal, moods) = await (
        api.listJournal(from: from, to: to),
        api.listCheckins(from: from, to: to),
      ).wait.onError<ParallelWaitError<Object?, Object?>>((error, _) => throw _firstOf(error));
      if (outdated(asked)) return;
      entries = journal.items;
      checkins = moods.items;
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
}

/// The reason behind two requests that failed together.
Object _firstOf(ParallelWaitError<Object?, Object?> error) {
  final (a, b) = error.errors! as (AsyncError?, AsyncError?);
  return (a ?? b)!.error;
}
