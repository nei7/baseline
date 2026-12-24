import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timezone/timezone.dart' as tz;

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/alarms.dart';
import '../../app/personal_store.dart';
import '../../app/providers.dart';
import '../../domain/content.dart';
import '../../domain/dates.dart';
import '../../domain/notices.dart';
import '../../domain/now.dart';
import '../../domain/reminders.dart';
import '../../domain/ticks.dart';
import '../../i18n/texts.dart';
import '../kitchen/kitchen_timers.dart';
import '../plan/planner_store.dart';
import '../today/today_store.dart';
import '../training/training_store.dart';
import '../training/workout_notice.dart';
import 'now_text.dart';
import 'week_ready.dart';

final reminderKeeperProvider = personalStore(ReminderKeeper.new);

const _settingsKey = 'reminders:settings';
const _habitsKey = 'reminders:habits';
const _answersKey = 'reminders:answers';

/// The notifications of reminders have the numbers from here on, one for each kind and day. A week
/// with today has eight days, so the remainder of the day tells them apart.
const _firstId = 10;
const _daysApart = 8;
const _idCount = 3 * _daysApart;

/// The one that shows what a reminder looks like, and the one that answers a tap with a word.
const _testId = _firstId + _idCount;
const _saidId = _testId + 1;

/// A habit at its hour has a number worked out from the habit and the day, far from all the others.
const _firstHabitId = 1000;
const _habitIds = 100000000;

/// How long the word that answers a tap stays.
const _saidFor = Duration(seconds: 4);

int _idOf(Reminder reminder) => switch (reminder.habit) {
  null => _firstId + ReminderKind.values.byName(reminder.kind.name).index * _daysApart + diffDays('2020-01-01', reminder.date) % _daysApart,
  final habit => _firstHabitId + _hash('${habit.id}:${reminder.date}') % _habitIds,
};

/// FNV-1a: the same text gives the same number on every start of the app.
int _hash(String text) {
  var hash = 0x811c9dc5;
  for (final unit in text.codeUnits) {
    hash = ((hash ^ unit) * 0x01000193) & 0xffffffff;
  }
  return hash;
}

/// Keeps the notifications of this phone in step with what it knows, and takes in what was tapped
/// on their buttons. The hours belong to the account and are the same as in the browser; whether
/// this phone shows them is its own choice. Nothing is sent to anybody: Android gets the week
/// ahead, and it is worked out again after each change. What changed in a browser is taken in when
/// the app opens.
class ReminderKeeper extends PersonalStore {
  ReminderKeeper(super.ref) : _ref = ref, _alarms = ref.read(alarmsProvider), _device = ref.read(deviceProvider), _content = ref.read(contentProvider) {
    for (final store in [todayProvider, plannerProvider, trainingProvider]) {
      _ref.listen(store, (_, _) => _planSoon());
    }
  }

  final Ref _ref;
  final Alarms _alarms;
  final DeviceSettings _device;
  final Content _content;

  ReminderSettings? settings;

  /// Whether habits remind of themselves at their own hour, and by name. The account says so.
  HabitReminders? habits;
  String? errorKey;

  /// Whether this phone shows them: the person wants it here, and Android lets the app.
  bool here = false;

  /// The same for the notification "now".
  bool nowHere = false;

  bool get _wanted => _device.reminders || _device.now;

  /// What the person answered reminders with. It stays on this phone.
  ReminderAnswers? _answers;

  /// The lines of the taps that are being taken in.
  final Set<String> _inHand = {};

  Timer? _soon;
  Future<void> _planning = Future.value();

  /// Whether Android was given a plan since the app started.
  bool _planned = false;

  Future<void> _restore() async {
    settings ??= await kept(_settingsKey, ReminderSettings.fromJson);
    habits ??= await kept(_habitsKey, HabitReminders.fromJson);
    if (_answers != null) return;
    final known = await kept(_answersKey, ReminderAnswers.fromJson) ?? const ReminderAnswers();
    // Taken in meanwhile, an answer is newer than what was kept.
    _answers ??= known.from(currentDate);
  }

  Future<void> _took(Reminders fresh) async {
    settings = fresh.settings;
    habits = fresh.habits;
    changed();
    await keep(_settingsKey, fresh.settings.toJson());
    await keep(_habitsKey, fresh.habits.toJson());
  }

  Future<void> load() async {
    await _restore();
    final allowed = await _alarms.allowed();
    here = _device.reminders && allowed;
    nowHere = _device.now && allowed;
    changed();
    errorKey = null;
    try {
      await _took(await api.getReminders());
    } on Object catch (error) {
      if (settings == null) errorKey = problemMessageKey(error);
    }
    changed();
  }

  /// When the app opens or comes back: takes in what was tapped, asks for what may have changed
  /// elsewhere, and plans anew.
  Future<void> refresh() async {
    if (isGone) return;
    await takeTicks();
    if (!_wanted || isGone) return;
    // From what the phone knows first: an app without a screen may have no time for more.
    if (!_planned) await plan();
    await load();
    if (isGone) return;
    await (_ref.read(plannerProvider).load(), _ref.read(trainingProvider).load(withExercises: false), _ref.read(todayProvider).load()).wait;
    await plan();
  }

  Future<void> save(ReminderSettings next) async {
    await _took(await api.putReminders(body: next));
    await plan();
  }

  /// Whether habits remind of themselves at their own hour, and whether they do it by name.
  Future<void> saveHabits(HabitReminders next) async {
    await _took(await api.putHabitReminders(body: next));
    await plan();
  }

  /// False when Android does not let the app show notifications, now or since before.
  Future<bool> switchOn() async {
    if (!await _alarms.allowed() && !await _alarms.ask()) return false;
    await _device.setReminders(on: true);
    here = true;
    changed();
    await refresh();
    await _ref.read(weekReadyProvider).refresh();
    return true;
  }

  Future<void> switchOff() async {
    await _device.setReminders(on: false);
    here = false;
    changed();
    await _alarms.keep(remindersGroup, const []);
    await _ref.read(weekReadyProvider).plan();
  }

  Future<bool> switchNowOn() async {
    if (!await _alarms.allowed() && !await _alarms.ask()) return false;
    await _device.setNow(on: true);
    nowHere = true;
    changed();
    await refresh();
    return true;
  }

  Future<void> switchNowOff() async {
    await _device.setNow(on: false);
    nowHere = false;
    changed();
    await _alarms.keepNow(const []);
  }

  /// Takes in what was tapped on the buttons of notifications: each a change like one made on the
  /// screen. Android took the button away at once and wrote the tap down; it is forgotten there
  /// only when the change is in the outbox, or kept on the phone. One that was cut short is taken
  /// in when the app opens, and one taken in twice changes nothing the second time.
  Future<void> takeTicks() async {
    final lines = [
      for (final line in await _alarms.ticks())
        if (_inHand.add(line)) line,
    ];
    if (lines.isEmpty) return;
    if (isGone) return _inHand.removeAll(lines);
    final (today, planner) = (_ref.read(todayProvider), _ref.read(plannerProvider));
    await (today.restore(), planner.restore(), _restore()).wait;
    final ticks = [for (final line in lines) Tick.parse(line)];
    final taking = [
      for (final (index, line) in lines.indexed)
        () async {
          // One that says nothing to this app is let go, not guessed at.
          if (ticks[index] case final tick?) await _take(tick);
          await _alarms.tookIn(line);
        }(),
    ];
    // What a tap changes is known at once, before anything is sent: the notifications move on now.
    await plan();
    await Future.wait(taking).whenComplete(() => _inHand.removeAll(lines));
    // All but the mood, which asks the server first whether the day has a check-in.
    if (ticks.any((tick) => tick is MoodTick)) await plan();
  }

  Future<void> _take(Tick tick) async {
    switch (tick) {
      case HabitTick(:final habitId, :final date, :final way):
        await _ref.read(todayProvider).tickOff(habitId, date, way);
      case TaskTick(:final taskId, :final date):
        await _ref.read(plannerProvider).tickOff(taskId, date);
      case MoodTick(:final date, :final mood):
        if (await _ref.read(todayProvider).saveMood(date, mood)) await _say(t('reminders.saved'));
      case SampleTick():
        await _say(t('reminders.tried'));
      case AnswerTick():
        await _answer(tick);
      case RestTick() || SetTick():
        await _ref.read(workoutNoticeProvider).answer(tick);
      case KitchenTick():
        await _ref.read(kitchenTimersProvider).answer(tick);
    }
  }

  /// "In an hour" and "not today": nothing in the app changes, only when the reminder comes.
  Future<void> _answer(AnswerTick tick) async {
    final before = _answers ?? const ReminderAnswers();
    final after = tick.answer == NoticeAction.later
        ? before.later(tick.row, tick.date, now: DateTime.now(), timeZone: session.timeZone, dayStartHour: _dayStartHour)
        : before.quiet(tick.row, tick.date);
    if (after == before) return;
    _answers = after;
    await keep(_answersKey, after.toJson());
  }

  /// For a moment, in place of the notification that was answered: the tap did not go nowhere.
  Future<void> _say(String word) {
    final now = DateTime.now();
    return _alarms.show(PhoneNotice(id: _saidId, at: now, channel: NoticeChannel.reminders, title: word, path: '/', quiet: true, until: now.add(_saidFor)));
  }

  /// What a reminder looks like, with the buttons the reminders of the day have. Android shows
  /// buttons only in an open notification, so the words say where they are. Here they change
  /// nothing, and a tap is answered with a word.
  Future<void> tryOut() async {
    final text = _content.reminders['test']!;
    final date = currentDate;
    await _alarms.show(
      PhoneNotice(
        id: _testId,
        at: DateTime.now(),
        channel: NoticeChannel.reminders,
        title: text.title,
        body: t('reminders.sample'),
        path: text.url,
        buttons: [for (final answer in reminderAnswers) (label: _content.noticeButtons[answer]!, tick: SampleTick(answer, date).text)],
      ),
    );
  }

  /// Several changes often come one after another; they are planned together.
  void _planSoon() {
    if (!_wanted || isGone) return;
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

  int get _dayStartHour => session.profile?.dayStartHour ?? 0;

  Future<void> _plan() async {
    await _restore();
    if (!_wanted || isGone) return;
    final known = await _known();
    if (isGone) return;
    _planned = true;
    final settings = this.settings;
    if (_device.now) await _planNotice(known, settings?.workout);
    if (!_device.reminders || isGone || settings == null) return;
    final zone = zoneNamed(session.timeZone);
    final ahead = remindersAhead(
      settings,
      known,
      now: DateTime.now(),
      timeZone: session.timeZone,
      dayStartHour: _dayStartHour,
      habits: habits ?? const HabitReminders(on: false, names: false),
      answers: _answers ?? const ReminderAnswers(),
    );
    await _alarms.keep(
      remindersGroup,
      [
        for (final reminder in ahead)
          if (!reminder.shown) _notice(reminder, zone),
      ],
      // One whose moment has passed today may be on the screen, and stays while it is of use.
      stay: {
        for (final reminder in ahead)
          if (reminder.shown) _idOf(reminder),
      },
    );
  }

  /// What a reminder says and what can be answered under it. It is gone when its day ends.
  PhoneNotice _notice(Reminder reminder, tz.Location zone) {
    final Reminder(:kind, :date, :item) = reminder;
    final habit = item?.habit;
    final text = _content.reminders[kind.name]!;
    final words = _content.noticeButtons;
    // "In an hour" is offered only when an hour later is still the same day.
    final comesBack = laterAt(clockIn(zone, reminder.at), _dayStartHour) != null;
    String tickOf(NoticeAction action) => switch (action) {
      NoticeAction.done => HabitTick(habit!.id, date).text,
      NoticeAction.minimal => HabitTick(habit!.id, date, HabitWay.minimal).text,
      NoticeAction.skip => HabitTick(habit!.id, date, HabitWay.skipped).text,
      NoticeAction.later || NoticeAction.quiet => AnswerTick(reminder.row, date, action).text,
    };
    // The name of a habit is there only for somebody who asked for names, and never on a locked screen.
    final named = habit != null && (habits?.names ?? false);
    return PhoneNotice(
      id: _idOf(reminder),
      at: reminder.at,
      channel: NoticeChannel.reminders,
      title: named ? habit.name : text.title,
      body: named ? _content.habitNamedBody : text.body,
      path: habit == null ? text.url : '/?habit=${habit.id}',
      buttons: [for (final action in buttonsNow(kind, item: item, comesBack: comesBack)) (label: words[action]!, tick: tickOf(action))],
      scale: kind == NoticeKind.checkin
          ? (
              steps: [for (var mood = 1; mood <= 5; mood++) (label: '$mood', name: t('checkin.moods.$mood'), tick: MoodTick(date, mood).text)],
              low: t('checkin.moods.1'),
              high: t('checkin.moods.5'),
            )
          : null,
      locked: named ? (title: text.title, body: text.body) : null,
      until: dayEnd(date, zone, _dayStartHour),
    );
  }

  Future<void> _planNotice(KnownDays known, String? workoutTime) {
    final zone = zoneNamed(session.timeZone);
    final states = nowStates(known, now: DateTime.now(), timeZone: session.timeZone, dayStartHour: _dayStartHour, workoutTime: workoutTime);
    return _alarms.keepNow([for (final state in states) nowFrame(state, (moment) => clockIn(zone, moment), _content.noticeButtons)]);
  }

  Future<KnownDays> _known() async {
    final (planner, training, day) = (_ref.read(plannerProvider), _ref.read(trainingProvider), _ref.read(todayProvider));
    await (planner.restore(), training.restore(), day.restore()).wait;
    final today = day.day;
    return KnownDays(
      items: planner.items,
      today: today,
      program: training.activeProgram,
      trained: {
        for (final workout in training.pack?.recent ?? const <WorkoutSummary>[])
          if (workout.finishedAt != null) workout.date,
      },
      checkedIn: {if (today?.checkin != null) today!.date},
    );
  }

  @override
  void dispose() {
    _soon?.cancel();
    super.dispose();
  }
}
