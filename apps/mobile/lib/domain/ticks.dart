/// What a tap on a button of a notification means. Android writes it down as a line of text it does
/// not read (NowNotice.kt) and keeps it until the app has taken it in. This is the one place that
/// writes that line and reads it:
///
///     kind:id:date[:way]
///
///     habit:<habit>:<date>                     the habit is kept
///     habit:<habit>:<date>:minimal             its smallest version is
///     habit:<habit>:<date>:skipped             a day off from it
///     habit:<habit>:<date>:later               its reminder comes back in an hour
///     task:<task>:<date>                       the task is done
///     checkin:mood:<date>:<1 to 5>             the mood of a day that has no check-in yet
///     reminder:<plan|workout|checkin>:<date>:later   the reminder comes back in an hour
///     reminder:<plan|workout|checkin>:<date>:quiet   nothing more of it that day
///     rest:<end>:<date>:more                   the rest that ends at <end> lasts longer
///     rest:<end>:<date>:skip                   it is over
///     kitchen:<timer>@<end>:<date>:more        the kitchen timer that ends at <end> lasts longer
///     kitchen:<timer>@<end>:<date>:stop        it is switched off
///     set:<set>:<date>:done                    the set is done with the numbers it was shown with
///     set:<set>:<date>:start                   the clock of this timed set starts
///     set:<set>:<date>:stop                    it stops, and the set lasted as long as it did
///     sample:<later|quiet>:<date>              a button of the notification sent to try them out
///
/// The date is the day the notification was about, so a late tap belongs to that day. A timer is
/// named together with the moment it ends at, in milliseconds: the same tap taken in twice finds
/// the timer changed and does nothing. The first three parts are all the app wrote before it had
/// ways, and they still mean what they meant.
library;

import 'dates.dart';
import 'notices.dart';
import 'reminders.dart';

/// The three buttons that write into the day of a habit, by the name the log has for each.
enum HabitWay {
  done(NoticeAction.done),
  minimal(NoticeAction.minimal),
  skipped(NoticeAction.skip);

  const HabitWay(this.answer);

  /// The button it was.
  final NoticeAction answer;
}

enum TimerWay { more, over }

enum SetWay { done, start, stop }

sealed class Tick {
  const Tick(this.date);

  /// The day the notification was about.
  final LocalDate date;

  /// The line Android keeps.
  String get text;

  /// What a line means. null for one this app does not understand: it is dropped, never guessed.
  static Tick? parse(String text) {
    final parts = text.split(':');
    if (parts.length < 3 || parts.length > 4) return null;
    final [kind, id, date, ...] = parts;
    final way = parts.length == 4 ? parts[3] : null;
    if (id.isEmpty || !_date.hasMatch(date) || way == '') return null;
    switch (kind) {
      case 'habit':
        if (way == NoticeAction.later.name) return AnswerTick.habit(id, date, NoticeAction.later);
        final how = way == null ? HabitWay.done : HabitWay.values.where((one) => one != HabitWay.done && one.name == way).firstOrNull;
        return how == null ? null : HabitTick(id, date, how);
      case 'task':
        return way == null ? TaskTick(id, date) : null;
      case 'checkin':
        final mood = way == null ? null : int.tryParse(way);
        return id == 'mood' && mood != null && mood >= 1 && mood <= 5 && way == '$mood' ? MoodTick(date, mood) : null;
      case 'reminder':
        final about = ReminderKind.values.where((one) => one.name == id).firstOrNull;
        final answer = reminderAnswers.where((one) => one.name == way).firstOrNull;
        return about == null || answer == null ? null : AnswerTick(about.name, date, answer);
      case 'rest':
        final (end, how) = (_moment(id), _timerWay(way, over: 'skip'));
        return end == null || how == null ? null : RestTick(end, date, how);
      case 'kitchen':
        final at = id.lastIndexOf('@');
        final (end, how) = (at < 1 ? null : _moment(id.substring(at + 1)), _timerWay(way, over: 'stop'));
        return end == null || how == null ? null : KitchenTick(id.substring(0, at), end, date, how);
      case 'set':
        final how = SetWay.values.where((one) => one.name == way).firstOrNull;
        return how == null ? null : SetTick(id, date, how);
      case 'sample':
        final answer = reminderAnswers.where((one) => one.name == id).firstOrNull;
        return way != null || answer == null ? null : SampleTick(answer, date);
      default:
        return null;
    }
  }

  static final _date = RegExp(r'^\d{4}-\d{2}-\d{2}$');
  static final _digits = RegExp(r'^\d{1,15}$');

  static DateTime? _moment(String text) => _digits.hasMatch(text) ? DateTime.fromMillisecondsSinceEpoch(int.parse(text)) : null;

  static TimerWay? _timerWay(String? way, {required String over}) => way == 'more'
      ? TimerWay.more
      : way == over
      ? TimerWay.over
      : null;

  @override
  bool operator ==(Object other) => other is Tick && other.text == text;

  @override
  int get hashCode => text.hashCode;

  @override
  String toString() => text;
}

/// A habit is kept, kept in its smallest version, or given a day off.
final class HabitTick extends Tick {
  const HabitTick(this.habitId, super.date, [this.way = HabitWay.done]);
  final String habitId;
  final HabitWay way;

  @override
  String get text => 'habit:$habitId:$date${way == HabitWay.done ? '' : ':${way.name}'}';
}

final class TaskTick extends Tick {
  const TaskTick(this.taskId, super.date);
  final String taskId;

  @override
  String get text => 'task:$taskId:$date';
}

/// The mood, from the scale under the reminder of the check-in.
final class MoodTick extends Tick {
  const MoodTick(super.date, this.mood);
  final int mood;

  @override
  String get text => 'checkin:mood:$date:$mood';
}

/// A reminder is put off for an hour, or for the day. [row] names what it was of the way the
/// server does: `plan`, `workout`, `checkin`, or `habit:<id>` for a habit at its own hour.
final class AnswerTick extends Tick {
  const AnswerTick(this.row, super.date, this.answer);
  AnswerTick.habit(String habitId, LocalDate date, NoticeAction answer) : this(habitRow(habitId), date, answer);
  final String row;
  final NoticeAction answer;

  @override
  String get text => row.startsWith('habit:') ? '$row:$date:${answer.name}' : 'reminder:$row:$date:${answer.name}';
}

/// A button of the notification the person sent to see what reminders look like. Nothing in the
/// app changes by it: the tap is only answered, so that the button is seen to work.
final class SampleTick extends Tick {
  const SampleTick(this.answer, super.date);
  final NoticeAction answer;

  @override
  String get text => 'sample:${answer.name}:$date';
}

/// The rest between sets that ends at [endsAt].
final class RestTick extends Tick {
  const RestTick(this.endsAt, super.date, this.way);
  final DateTime endsAt;
  final TimerWay way;

  @override
  String get text => 'rest:${endsAt.millisecondsSinceEpoch}:$date:${way == TimerWay.more ? 'more' : 'skip'}';
}

/// The timer of the kitchen with this id, as it stood when it ended at [endsAt].
final class KitchenTick extends Tick {
  const KitchenTick(this.timerId, this.endsAt, super.date, this.way);
  final String timerId;
  final DateTime endsAt;
  final TimerWay way;

  @override
  String get text => 'kitchen:$timerId@${endsAt.millisecondsSinceEpoch}:$date:${way == TimerWay.more ? 'more' : 'stop'}';
}

/// A set of the workout in progress. Whether it still waits for this is asked when the tap is taken
/// in: a set that is done is never undone by a late one.
final class SetTick extends Tick {
  const SetTick(this.setId, super.date, this.way);
  final String setId;
  final SetWay way;

  @override
  String get text => 'set:$setId:$date:${way.name}';
}
