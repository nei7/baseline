import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/dates.dart';
import '../../domain/planner.dart';
import '../today/today_store.dart';

final plannerProvider = personalStore(PlannerStore.new);

/// How far back and ahead the plan kept on the phone goes. Together under the 100 days one request may ask for.
const _backDays = 14;
const _aheadDays = 84;

const _itemsKey = 'planner:items';
const _noLayers = PlannerLayers(workouts: [], questionnaires: []);

extension PlanInput on PlannerItem {
  /// What is sent to the server for an item: the item without what the server works out itself.
  PlannerItemInput get input => PlannerItemInput(
    kind: kind,
    title: title,
    notes: notes,
    date: date,
    time: time,
    durationMin: durationMin,
    priority: priority,
    energy: energy,
    repeat: repeat,
    doneDate: doneDate,
    activity: activity,
  );
}

/// An empty item to start from.
PlannerItemInput newPlanInput(PlannerKind kind, LocalDate? date, [String title = '']) => PlannerItemInput(
  kind: kind,
  title: title,
  notes: '',
  date: date,
  time: null,
  durationMin: null,
  priority: Priority.normal,
  energy: null,
  repeat: null,
  doneDate: null,
  activity: null,
);

/// The plan: tasks and events.
///
/// A plan is looked at on the way somewhere, so it has to open and change without a connection.
/// The phone keeps every task still to do, and what the days around today hold; changes are shown
/// at once and go through the outbox. Views are worked out here from that one list, with the same
/// rules the server uses.
class PlannerStore extends PersonalStore {
  PlannerStore(super.ref) : _ref = ref;
  final Ref _ref;

  /// Every open task, and the tasks and events of the days around today.
  List<PlannerItem> items = const [];

  /// Items of a month of the calendar that lies outside those days.
  List<PlannerItem> _far = const [];

  /// What training and the questionnaires put on the days the calendar shows.
  PlannerLayers layers = _noLayers;
  bool loaded = false;
  String? errorKey;

  /// The days the list on the phone covers.
  ({LocalDate from, LocalDate to}) get _span => (from: addDays(currentDate, -_backDays), to: addDays(currentDate, _aheadDays));

  /// Everything known, each item once: what is on the phone wins over what a far month brought.
  List<PlannerItem> get known {
    if (_far.isEmpty) return items;
    final ids = {for (final item in items) item.id};
    return [...items, ..._far.where((item) => !ids.contains(item.id))];
  }

  PlannerItem? find(String id) => known.where((item) => item.id == id).firstOrNull;

  Future<void> _keepItems() => keep(_itemsKey, PlannerList(items: items).toJson());

  /// What this phone kept from last time, for a start without a connection.
  Future<void> restore() async {
    if (loaded) return;
    final stored = await kept(_itemsKey, PlannerList.fromJson);
    if (stored == null || loaded) return;
    items = stored.items;
    loaded = true;
    changed();
  }

  /// Loads the plan: what the phone has at once, then what the server says when it answers.
  Future<void> load() async {
    errorKey = null;
    await restore();
    try {
      await sendFirst();
      final asked = changes;
      final (:from, :to) = _span;
      final fresh = await api.listPlanner(from: from, to: to, open: 'true');
      if (isGone || outdated(asked)) return;
      items = fresh.items;
      loaded = true;
      await _keepItems();
    } on Object catch (error) {
      if (!loaded) errorKey = problemMessageKey(error);
    }
    changed();
  }

  /// Makes sure the days between [from] and [to] are known: the calendar may show a month the list
  /// on the phone does not reach. Also asks what else is on those days.
  Future<void> loadDays(LocalDate from, LocalDate to) async {
    final key = 'planner:layers:$from:$to';
    layers = await kept(key, PlannerLayers.fromJson) ?? _noLayers;
    changed();
    final covered = _span;
    try {
      final fresh = api.getPlannerLayers(from: from, to: to, date: currentDate);
      final range = from < covered.from || to > covered.to ? api.listPlanner(from: from, to: to) : null;
      layers = await fresh;
      if (range != null) _far = (await range).items;
      await keep(key, layers.toJson());
    } on Object {
      // Without a connection the calendar shows what the phone has.
    }
    changed();
  }

  /// Stores a change that is already on the screen, sends it, and takes the server's list when it is through.
  Future<void> _send(String method, String path, String id, [Json? body]) async {
    changed();
    final sent = queue(method, path, 'planner:$id', body);
    await _keepItems();
    if (await sent ?? true) {
      // The server may have made the next round of a repeating task: ask for the list again.
      await load();
      // A task ticked off earns points: let the first screen show the new level.
      if (!isGone && _ref.read(todayProvider).day != null) unawaited(_ref.read(todayProvider).load());
    }
  }

  /// Creates an item or changes it.
  Future<void> save(String id, PlannerItemInput input) async {
    final now = DateTime.now().toUtc().toIso8601String();
    final existing = find(id);
    final item = PlannerItem(
      id: id,
      kind: input.kind,
      title: input.title,
      notes: input.notes,
      date: input.date,
      time: input.time,
      durationMin: input.durationMin,
      priority: input.priority,
      energy: input.energy,
      repeat: input.repeat,
      doneDate: input.doneDate,
      activity: input.activity,
      seriesId: existing?.seriesId,
      doneAt: input.doneDate == null ? null : existing?.doneAt ?? now,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    );
    items = [...items.where((other) => other.id != id), item];
    _far = [..._far.where((other) => other.id != id)];
    await _send('PUT', ApiPath.putPlannerItem(id: id), id, input.toJson());
  }

  /// Ticks a task off for today, or opens it again.
  Future<void> setDone(PlannerItem item, {required bool done}) => save(item.id, item.input.copyWith(doneDate: done ? currentDate : null));

  /// Ticks a task off from outside the screen, for the day it was asked about. Nothing happens
  /// when it is already done or gone.
  Future<void> tickOff(String id, LocalDate date) async {
    final item = find(id);
    if (item != null && isOpenTask(item)) await save(id, item.input.copyWith(doneDate: date));
  }

  /// Puts a task on another day, or on none. The hour stays with a day; without a day there is none.
  Future<void> moveTo(PlannerItem item, LocalDate? date) =>
      save(item.id, item.input.copyWith(date: date, time: date == null ? null : item.time, repeat: date == null ? null : item.repeat));

  Future<void> remove(String id) async {
    items = [...items.where((item) => item.id != id)];
    _far = [..._far.where((item) => item.id != id)];
    await _send('DELETE', ApiPath.deletePlannerItem(id: id), id);
  }
}
