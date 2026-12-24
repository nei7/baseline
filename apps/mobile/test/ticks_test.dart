// The line a tap on a button of a notification writes down, and what the app reads in it.
import 'package:baseline/domain/notices.dart';
import 'package:baseline/domain/reminders.dart';
import 'package:baseline/domain/ticks.dart';
import 'package:flutter_test/flutter_test.dart';

const _day = '2026-12-18';
const _habit = '0191f5f0-1111-7000-8000-00000000000a';
final _end = DateTime.fromMillisecondsSinceEpoch(1797600000000);

void main() {
  test('every tick is read back from its own line as what it was', () {
    final ticks = <Tick>[
      const HabitTick(_habit, _day),
      const HabitTick(_habit, _day, HabitWay.minimal),
      const HabitTick(_habit, _day, HabitWay.skipped),
      AnswerTick.habit(_habit, _day, NoticeAction.later),
      const TaskTick('faktura', _day),
      for (var mood = 1; mood <= 5; mood++) MoodTick(_day, mood),
      for (final kind in ReminderKind.values)
        for (final answer in reminderAnswers) AnswerTick(kind.name, _day, answer),
      for (final way in TimerWay.values) ...[RestTick(_end, _day, way), KitchenTick('0191f5f0-2222-7000-8000-00000000000b', _end, _day, way)],
      for (final way in SetWay.values) SetTick('0191f5f0-3333-7000-8000-00000000000c', _day, way),
      for (final answer in reminderAnswers) SampleTick(answer, _day),
    ];
    for (final tick in ticks) {
      final read = Tick.parse(tick.text);
      expect(read, tick, reason: tick.text);
      expect(read.runtimeType, tick.runtimeType, reason: tick.text);
    }
    expect({for (final tick in ticks) tick.text}, hasLength(ticks.length), reason: 'no two mean the same line');
  });

  test('the lines are these, and no others', () {
    expect(const HabitTick('spacer', _day).text, 'habit:spacer:$_day');
    expect(const HabitTick('spacer', _day, HabitWay.minimal).text, 'habit:spacer:$_day:minimal');
    expect(const HabitTick('spacer', _day, HabitWay.skipped).text, 'habit:spacer:$_day:skipped');
    expect(AnswerTick.habit('spacer', _day, NoticeAction.later).text, 'habit:spacer:$_day:later');
    expect(const TaskTick('faktura', _day).text, 'task:faktura:$_day');
    expect(const MoodTick(_day, 4).text, 'checkin:mood:$_day:4');
    expect(const AnswerTick('checkin', _day, NoticeAction.later).text, 'reminder:checkin:$_day:later');
    expect(const AnswerTick('plan', _day, NoticeAction.quiet).text, 'reminder:plan:$_day:quiet');
    expect(RestTick(_end, _day, TimerWay.more).text, 'rest:1797600000000:$_day:more');
    expect(RestTick(_end, _day, TimerWay.over).text, 'rest:1797600000000:$_day:skip');
    expect(KitchenTick('pot', _end, _day, TimerWay.more).text, 'kitchen:pot@1797600000000:$_day:more');
    expect(KitchenTick('pot', _end, _day, TimerWay.over).text, 'kitchen:pot@1797600000000:$_day:stop');
    expect(const SetTick('press', _day, SetWay.done).text, 'set:press:$_day:done');
    expect(const SetTick('press', _day, SetWay.start).text, 'set:press:$_day:start');
    expect(const SetTick('press', _day, SetWay.stop).text, 'set:press:$_day:stop');
    expect(const SampleTick(NoticeAction.later, _day).text, 'sample:later:$_day');
    expect(const SampleTick(NoticeAction.quiet, _day).text, 'sample:quiet:$_day');
  });

  test('a line written by the version before, which had no ways, means what it meant', () {
    final habit = Tick.parse('habit:spacer:$_day')! as HabitTick;
    expect((habit.habitId, habit.date, habit.way), ('spacer', _day, HabitWay.done));
    final task = Tick.parse('task:faktura:$_day')! as TaskTick;
    expect((task.taskId, task.date), ('faktura', _day));
  });

  test('what each part says is read from the line', () {
    final later = Tick.parse('habit:$_habit:$_day:later')! as AnswerTick;
    expect((later.row, later.date, later.answer), (habitRow(_habit), _day, NoticeAction.later));
    final quiet = Tick.parse('reminder:workout:$_day:quiet')! as AnswerTick;
    expect((quiet.row, quiet.answer), ('workout', NoticeAction.quiet));
    final mood = Tick.parse('checkin:mood:$_day:2')! as MoodTick;
    expect((mood.date, mood.mood), (_day, 2));
    final rest = Tick.parse('rest:1797600000000:$_day:skip')! as RestTick;
    expect((rest.endsAt, rest.way), (_end, TimerWay.over));
    final kitchen = Tick.parse('kitchen:a@b@1797600000000:$_day:more')! as KitchenTick;
    expect((kitchen.timerId, kitchen.endsAt, kitchen.way), ('a@b', _end, TimerWay.more), reason: 'the end is what follows the last @');
    final sample = Tick.parse('sample:quiet:$_day')! as SampleTick;
    expect((sample.answer, sample.date), (NoticeAction.quiet, _day));
  });

  test('a line this app does not understand is nothing: it is dropped, never guessed', () {
    for (final line in [
      '',
      'habit',
      'habit:spacer',
      'habit::$_day',
      'habit:spacer:2026-12-8',
      'habit:spacer:tomorrow',
      'habit:spacer:$_day:',
      'habit:spacer:$_day:done',
      'habit:spacer:$_day:quiet',
      'habit:spacer:$_day:minimal:twice',
      'task:faktura:$_day:minimal',
      'task:faktura:$_day:later',
      'event:party:$_day',
      'workout:a:$_day',
      'checkin:mood:$_day',
      'checkin:mood:$_day:0',
      'checkin:mood:$_day:6',
      'checkin:mood:$_day:04',
      'checkin:mood:$_day:good',
      'checkin:energy:$_day:3',
      'reminder:checkin:$_day',
      'reminder:checkin:$_day:done',
      'reminder:habit:$_day:later',
      'reminder:week:$_day:later',
      'rest:soon:$_day:more',
      'rest:1797600000000:$_day',
      'rest:1797600000000:$_day:stop',
      'kitchen:pot:$_day:stop',
      'kitchen:@1797600000000:$_day:stop',
      'kitchen:pot@later:$_day:stop',
      'kitchen:pot@1797600000000:$_day:skip',
      'set:press:$_day',
      'set:press:$_day:undone',
      'sample:done:$_day',
      'sample:week:$_day',
      'sample:later:$_day:quiet',
      'Habit:spacer:$_day',
    ]) {
      expect(Tick.parse(line), isNull, reason: line);
    }
  });
}
