import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../app/router.dart';
import '../../domain/dates.dart';
import '../../domain/habits.dart';
import '../../domain/notices.dart';
import '../../domain/ticks.dart';
import '../../i18n/texts.dart';
import '../../widgets/overlays.dart';

final todayProvider = personalStore(TodayStore.new);

/// The day on the first screen. Every change is shown at once, kept on the phone, and sent
/// through the outbox; when the server has everything, its version of the day replaces the local one.
class TodayStore extends PersonalStore {
  TodayStore(super.ref);

  Today? day;
  String? errorKey;

  /// How many times the server has said the day. What it works out from the day, such as the aims
  /// of the person, is asked for again when this grows.
  int answers = 0;

  /// Whether [day] is worked out from the day before, with nothing from the server about it yet.
  bool _guessed = false;

  Future<void> _keepDay(Today today) => keep('today:${today.date}', today.toJson());

  /// What this phone knows about the day. A day that has just begun has the habits of the last one:
  /// they can be ticked off before the server is heard from.
  Future<void> restore() async {
    final date = currentDate;
    if (day?.date == date) return;
    day = null;
    final stored = await kept('today:$date', Today.fromJson);
    final last = stored == null ? await _lastDay() : null;
    if (isGone || day != null || (stored ?? last) == null) return;
    _guessed = stored == null;
    day = stored ?? dayAfter(last!, date);
    changed();
  }

  Future<Today?> _lastDay() async {
    if (isGone) return null;
    try {
      return await db.readLast('today:', (json) => Today.fromJson(json! as Json));
    } on Exception {
      return null;
    }
  }

  /// Loads the day: from the server when it answers, otherwise the copy on the phone.
  Future<void> load() async {
    final date = currentDate;
    errorKey = null;
    // What the phone knows is there at once; the answer of the server follows.
    await restore();
    try {
      await sendFirst();
      final asked = changes;
      final fresh = await api.getToday(date: date);
      // Something was tapped while the answer was on its way: the load after it will bring the right one.
      if (isGone || (outdated(asked) && day != null)) return;
      // The points of a guessed day are those of the day before: what came since is no news of today.
      final before = _guessed ? null : day?.progress.overall;
      day = fresh;
      answers++;
      _guessed = false;
      _celebrate(before, fresh.progress.overall);
      await _keepDay(fresh);
      if (!isGone) await db.forgetOthers('today:', ['today:$date', 'today:${addDays(date, -1)}']);
    } on Object catch (error) {
      if (day == null) errorKey = problemMessageKey(error);
    }
    changed();
  }

  void _celebrate(LevelProgress? before, LevelProgress now) {
    if (before == null || now.xp <= before.xp) return;
    if (now.level > before.level) {
      toast(
        t('today.levelUp', {'level': now.level}),
        body: t('today.levelUpBody'),
        icon: LucideIcons.partyPopper,
        actionLabel: t('progress.open'),
        onAction: () => openPath('/progress'),
      );
    } else {
      toast(t('today.xpGained', {'xp': now.xp - before.xp}), icon: LucideIcons.sparkles);
    }
  }

  Future<void> _apply(Today Function(Today today) change, String method, String path, String key, [Json? body]) async {
    final before = day;
    if (before == null) return;
    final after = day = change(before);
    changed();
    await _keepDay(after);
    final synced = await queue(method, path, key, body);
    if (synced == null) {
      day = before;
      changed();
      await _keepDay(before);
    } else if (synced) {
      await load();
    }
  }

  Today _withHabit(Today today, String habitId, HabitLogInput? input) =>
      today.copyWith(habits: [for (final item in today.habits) item.habit.id == habitId ? withLocalLog(item, today.date, input) : item]);

  Future<void> logHabit(String habitId, HabitLogInput input) async {
    final date = day?.date;
    if (date == null) return;
    await _apply((today) => _withHabit(today, habitId, input), 'PUT', ApiPath.putHabitLog(id: habitId, date: date), 'habit-log:$habitId:$date', input.toJson());
  }

  /// A button under a notification answered a habit, for the day the notification was about: kept,
  /// kept in its smallest version, or given a day off. The notification can be hours old, so what
  /// the button may still write is asked of [buttonLog], with the day as this phone knows it now.
  /// When that says nothing, the tap is let go: the day has moved on. So is a tap about a day this
  /// phone knows nothing of. Asked twice, the second time finds the habit logged and changes nothing.
  Future<void> tickOff(String habitId, LocalDate date, [HabitWay way = HabitWay.done]) {
    final today = day;
    if (today == null || today.date != date) {
      // One after another: each has to find what the one before it wrote.
      final turn = _pastTicks.then((_) => _tickOffPast(habitId, date, way));
      _pastTicks = turn.then((_) {}, onError: (Object _) {});
      return turn;
    }
    // The day on the screen changes before anything is awaited: whoever plans next sees it.
    final input = _answerOf(today, habitId, way);
    return input == null ? Future.value() : logHabit(habitId, input);
  }

  Future<void> _pastTicks = Future.value();

  HabitLogInput? _answerOf(Today known, String habitId, HabitWay way) {
    final item = known.habits.where((item) => item.habit.id == habitId).firstOrNull;
    return item == null ? null : buttonLog(item, way.answer);
  }

  /// The same for a day that is not on the screen: yesterday, most often, tapped after midnight.
  /// The copy of that day on the phone is what is known of it, and it takes the change in.
  Future<void> _tickOffPast(String habitId, LocalDate date, HabitWay way) async {
    final known = await kept('today:$date', Today.fromJson);
    if (isGone || known == null) return;
    final input = _answerOf(known, habitId, way);
    if (input == null) return;
    if (await queue('PUT', ApiPath.putHabitLog(id: habitId, date: date), 'habit-log:$habitId:$date', input.toJson()) == null) return;
    await _keepDay(_withHabit(known, habitId, input));
  }

  Future<void> clearHabitLog(String habitId) async {
    final date = day?.date;
    if (date == null) return;
    await _apply((today) => _withHabit(today, habitId, null), 'DELETE', ApiPath.deleteHabitLog(id: habitId, date: date), 'habit-log:$habitId:$date');
  }

  Future<void> saveCheckin(CheckinInput input) async {
    final date = day?.date;
    if (date == null) return;
    final checkin = Checkin(
      date: date,
      mood: input.mood,
      energy: input.energy,
      stress: input.stress,
      sleepHours: input.sleepHours,
      sleepQuality: input.sleepQuality,
      tags: input.tags,
      note: input.note,
      updatedAt: DateTime.now().toUtc().toIso8601String(),
    );
    await _apply((today) => today.copyWith(checkin: checkin), 'PUT', ApiPath.putCheckin(date: date), 'checkin:$date', input.toJson());
  }

  /// The mood from the scale under a reminder: a check-in of that day with nothing else in it.
  /// A day that has a check-in keeps it, so the server is asked first, and when it does not answer,
  /// what the phone knows of the day decides. True when the check-in is in the outbox.
  Future<bool> saveMood(LocalDate date, int mood) async {
    bool? onServer;
    try {
      await sendFirst();
      onServer = (await api.listCheckins(from: date, to: date).timeout(const Duration(seconds: 4))).items.isNotEmpty;
    } on Object {
      onServer = null;
    }
    if (isGone) return false;
    final known = day?.date == date;
    if (onServer ?? false) {
      // Made elsewhere meanwhile: the screen learns of it.
      if (known && day!.checkin == null) await load();
      return false;
    }
    final input = CheckinInput(mood: mood, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: const [], note: null);
    if (known) {
      if (day!.checkin != null) return false;
      await saveCheckin(input);
      return day?.checkin != null;
    }
    // A day the phone does not know, and the server said nothing about: nobody knows whether it has one.
    if (onServer == null) return false;
    return await queue('PUT', ApiPath.putCheckin(date: date), 'checkin:$date', input.toJson()) != null;
  }

  Future<void> setMode(DayMode mode) async {
    final date = day?.date;
    if (date == null) return;
    await _apply((today) => today.copyWith(mode: mode), 'PUT', ApiPath.putDayMode(date: date), 'day-mode:$date', DayModeInput(mode: mode).toJson());
  }
}
