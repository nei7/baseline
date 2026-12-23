import 'dart:async';

import '../../api/schema.g.dart';
import '../../app/alarms.dart';
import '../../app/personal_store.dart';
import '../../app/providers.dart';
import '../../domain/content.dart';
import '../../domain/dates.dart';
import '../../domain/weeks.dart';

final weekReadyProvider = personalStore(WeekReady.new);

const _weeklyKey = 'assistant:weekly';
const _toldKey = 'assistant:week-told';

/// The place of the notification, after the reminders, their test and the word that a tap was saved.
const weekReadyId = 36;

/// Says that the review of the week is written, on a phone that shows reminders. Nobody sends the
/// phone anything: it asks the person's own server, at the moments the server may be done (Android
/// wakes Dart for them, with the app open or closed) and whenever the app opens on the two days the
/// server writes on. It says so once for a week, without a word of what the review holds, and not
/// at all about a review the person has in front of them or asked for themselves before the hour.
class WeekReady extends PersonalStore {
  WeekReady(super.ref) : _alarms = ref.read(alarmsProvider), _device = ref.read(deviceProvider), _content = ref.read(contentProvider);

  final Alarms _alarms;
  final DeviceSettings _device;
  final Content _content;

  /// Whether the server writes the review by itself, and from which hour: as the account last said.
  /// Kept on the phone, because an app without a screen has no time to ask first.
  AssistantWeekly? _weekly;

  /// The Monday of the last week this phone told of, or the person saw here.
  LocalDate? _told;
  bool _restored = false;
  Future<void>? _looking;

  /// What time it is. A test says otherwise: the rules here go by the day of the week.
  DateTime Function() clock = DateTime.now;

  int get _dayStartHour => session.profile?.dayStartHour ?? 0;

  Future<void> _restore() async {
    if (_restored) return;
    final (weekly, told) = await (kept(_weeklyKey, AssistantWeekly.fromJson), kept(_toldKey, (json) => json['monday'] as String)).wait;
    // Learned meanwhile, it is newer than what was kept.
    _weekly ??= weekly;
    _told ??= told;
    _restored = true;
  }

  /// What the server says of the assistant. Without the consent it writes nothing, whatever the switch says.
  Future<void> took(AssistantState state) async {
    final weekly = AssistantWeekly(on: state.enabled && state.weekly.on, time: state.weekly.time);
    final same = _weekly?.on == weekly.on && _weekly?.time == weekly.time;
    _weekly = weekly;
    if (same) return;
    await keep(_weeklyKey, weekly.toJson());
    await plan();
  }

  bool get _wanted => _device.reminders && (_weekly?.on ?? false);

  /// Asks Android to wake Dart at the moments to look at. Nothing when the review is not written by
  /// itself, or this phone shows no reminders.
  Future<void> plan() async {
    await _restore();
    if (isGone) return;
    final weekly = _weekly;
    final moments = weekly != null && _wanted
        ? readyChecks(clock(), timeZone: session.timeZone, dayStartHour: _dayStartHour, time: weekly.time)
        : const <DateTime>[];
    await _alarms.wakeAt(weekGroup, moments);
  }

  /// When the app opens or comes back, and when Android woke Dart: looks, and plans the moments anew.
  Future<void> refresh() async {
    await look();
    await plan();
  }

  /// Looks whether the review that is due is there, and says so. One look at a time.
  Future<void> look() => _looking ??= _look().whenComplete(() => _looking = null);

  Future<void> _look() async {
    await _restore();
    final weekly = _weekly;
    if (weekly == null || !_wanted || isGone) return;
    final now = clock();
    final monday = weekDue(now, timeZone: session.timeZone, dayStartHour: _dayStartHour, time: weekly.time);
    if (monday == null || (_told != null && _told! >= monday)) return;
    final WeekReview review;
    try {
      review = await api.getAssistantWeek(date: monday);
    } on Object {
      // Not written yet, nobody logged in, or no connection: the next look asks again.
      return;
    }
    // One written while the week was going on is not the one the server writes now.
    if (!review.facts.over || isGone) return;
    final began = reviewHour(addDays(monday, 7), timeZone: session.timeZone, dayStartHour: _dayStartHour, time: weekly.time);
    // Written before the hour, it was asked for by the person, who has seen it: the server leaves such a week alone.
    final own = DateTime.parse(review.createdAt).isBefore(began);
    if (!own) {
      if (!await _alarms.allowed()) return;
      final text = _content.reminders['week']!;
      await _alarms.show(
        PhoneNotice(id: weekReadyId, at: now, channel: NoticeChannel.reminders, title: text.title, body: text.body, path: '${text.url}/$monday'),
      );
    }
    await _remember(monday);
  }

  /// The person has the review of this week on the screen: there is nothing left to tell.
  Future<void> seen(LocalDate monday) async {
    await _restore();
    if (_told == null || _told! < monday) await _remember(monday);
  }

  Future<void> _remember(LocalDate monday) async {
    _told = monday;
    await keep(_toldKey, {'monday': monday});
  }
}
