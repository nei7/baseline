import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../app/router.dart';
import '../../domain/dates.dart';
import '../../domain/habits.dart';
import '../../i18n/texts.dart';
import '../../widgets/overlays.dart';

final todayProvider = personalStore(TodayStore.new);

/// The day on the first screen. Every change is shown at once, kept on the phone, and sent
/// through the outbox; when the server has everything, its version of the day replaces the local one.
class TodayStore extends PersonalStore {
  TodayStore(super.ref);

  Today? day;
  String? errorKey;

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

  /// Ticks a habit off from outside the screen, for the day it was asked about. Nothing happens
  /// when it is already kept.
  Future<void> tickOff(String habitId, LocalDate date) async {
    final today = day;
    if (today == null || today.date != date) {
      // That day is over by now, or the phone does not know it. The server does.
      await queue(
        'PUT',
        ApiPath.putHabitLog(id: habitId, date: date),
        'habit-log:$habitId:$date',
        const HabitLogInput(status: HabitLogAction.done, value: null).toJson(),
      );
      return;
    }
    final item = today.habits.where((item) => item.habit.id == habitId).firstOrNull;
    if (item == null || isKept(item.log?.status)) return;
    await logHabit(habitId, tickOf(item, hard: today.mode == DayMode.hard));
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

  Future<void> setMode(DayMode mode) async {
    final date = day?.date;
    if (date == null) return;
    await _apply((today) => today.copyWith(mode: mode), 'PUT', ApiPath.putDayMode(date: date), 'day-mode:$date', DayModeInput(mode: mode).toJson());
  }
}
