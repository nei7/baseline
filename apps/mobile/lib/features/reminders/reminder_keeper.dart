import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/alarms.dart';
import '../../app/personal_store.dart';
import '../../app/providers.dart';
import '../../domain/content.dart';
import '../../domain/dates.dart';
import '../../domain/reminders.dart';
import '../plan/planner_store.dart';
import '../today/today_store.dart';
import '../training/training_store.dart';

final reminderKeeperProvider = personalStore(ReminderKeeper.new);

const _settingsKey = 'reminders:settings';

/// The notifications of reminders have the ids from here on, one for each kind and day. A week
/// with today has eight days, so the remainder of the day tells them apart.
const _firstId = 10;
const _daysApart = 8;
const _idCount = 3 * _daysApart;

int _idOf(DueReminder due) => _firstId + due.kind.index * _daysApart + diffDays('2020-01-01', due.date) % _daysApart;

/// Takes every planned reminder off this phone.
Future<void> cancelReminders(Alarms alarms) async {
  for (final id in await alarms.planned()) {
    if (id >= _firstId && id < _firstId + _idCount) await alarms.cancel(id);
  }
}

/// Keeps the reminders planned on this phone in step with what it knows. The hours belong to the
/// account and are the same as in the browser; whether this phone shows them is its own choice.
/// Nothing is sent to anybody: Android gets the week ahead, and it is worked out again after each
/// change. What changed in a browser is taken in when the app opens.
class ReminderKeeper extends PersonalStore {
  ReminderKeeper(super.ref) : _ref = ref, _alarms = ref.read(alarmsProvider), _device = ref.read(deviceProvider), _texts = ref.read(contentProvider).reminders {
    for (final store in [todayProvider, plannerProvider, trainingProvider]) {
      _ref.listen(store, (_, _) => _planSoon());
    }
  }

  final Ref _ref;
  final Alarms _alarms;
  final DeviceSettings _device;
  final Map<String, ReminderText> _texts;

  ReminderSettings? settings;
  String? errorKey;

  /// Whether this phone shows them: the person wants it here, and Android lets the app.
  bool here = false;

  Timer? _soon;
  Future<void> _planning = Future.value();

  /// What Android was given since the app started; null until then, when only Android knows.
  Map<int, Ring>? _given;

  Future<void> load() async {
    settings ??= await kept(_settingsKey, ReminderSettings.fromJson);
    here = _device.reminders && await _alarms.allowed();
    changed();
    errorKey = null;
    try {
      settings = (await api.getReminders()).settings;
      await keep(_settingsKey, settings!.toJson());
    } on Object catch (error) {
      if (settings == null) errorKey = problemMessageKey(error);
    }
    changed();
  }

  /// When the app opens or comes back: asks for what may have changed elsewhere, and plans anew.
  Future<void> refresh() async {
    if (!_device.reminders || isGone) return;
    await load();
    if (isGone) return;
    await (_ref.read(plannerProvider).load(), _ref.read(trainingProvider).load(withExercises: false), _ref.read(todayProvider).load()).wait;
    await plan();
  }

  Future<void> save(ReminderSettings next) async {
    settings = (await api.putReminders(body: next)).settings;
    changed();
    await keep(_settingsKey, settings!.toJson());
    await plan();
  }

  /// False when Android does not let the app show notifications, now or since before.
  Future<bool> switchOn() async {
    if (!await _alarms.allowed() && !await _alarms.ask()) return false;
    await _device.setReminders(on: true);
    here = true;
    changed();
    await refresh();
    return true;
  }

  Future<void> switchOff() async {
    await _device.setReminders(on: false);
    here = false;
    _given = null;
    changed();
    await cancelReminders(_alarms);
  }

  Future<void> tryOut() async {
    final text = _texts['test']!;
    await _alarms.show((id: _firstId + _idCount, at: DateTime.now(), title: text.title, body: text.body, path: text.url));
  }

  /// Several changes often come one after another; they are planned together.
  void _planSoon() {
    if (!_device.reminders || isGone) return;
    _soon?.cancel();
    _soon = Timer(const Duration(seconds: 1), () => unawaited(plan()));
  }

  /// Before the app leaves the screen: Android may stop it at any time from then on.
  Future<void> planNow() async {
    if (_soon?.isActive ?? false) await plan();
  }

  Future<void> plan() {
    _soon?.cancel();
    return _planning = _planning.then((_) => _plan());
  }

  Future<void> _plan() async {
    final settings = this.settings ??= await kept(_settingsKey, ReminderSettings.fromJson);
    if (!_device.reminders || isGone || settings == null) return;
    final due = dueReminders(settings, await _known(), now: DateTime.now(), timeZone: session.timeZone, dayStartHour: session.profile?.dayStartHour ?? 0);
    if (isGone) return;
    final wanted = <int, Ring>{
      for (final reminder in due)
        if (_texts[reminder.kind.name] case final text?)
          _idOf(reminder): (id: _idOf(reminder), at: reminder.at, title: text.title, body: text.body, path: text.url),
    };
    final given = _given;
    if (given == null) await cancelReminders(_alarms);
    for (final id in given?.keys ?? const <int>[]) {
      if (!wanted.containsKey(id)) await _alarms.cancel(id);
    }
    for (final ring in wanted.values) {
      if (given?[ring.id] != ring) await _alarms.remind(ring);
    }
    _given = wanted;
  }

  Future<KnownDays> _known() async {
    final (planner, training) = (_ref.read(plannerProvider), _ref.read(trainingProvider));
    final date = currentDate;
    await training.restore();
    final items = planner.loaded ? planner.items : (await kept(plannerItemsKey, PlannerList.fromJson))?.items ?? const <PlannerItem>[];
    final shown = isGone ? null : _ref.read(todayProvider).day;
    final today = shown?.date == date ? shown : await kept('today:$date', Today.fromJson);
    return KnownDays(
      items: items,
      program: training.activeProgram,
      trained: {
        for (final workout in training.pack?.recent ?? const <WorkoutSummary>[])
          if (workout.finishedAt != null) workout.date,
      },
      checkedIn: {if (today?.checkin != null) date},
    );
  }

  @override
  void dispose() {
    _soon?.cancel();
    super.dispose();
  }
}
