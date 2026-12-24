import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/habits.dart';
import 'package:baseline/domain/now.dart';
import 'package:baseline/domain/reminders.dart';
import 'package:baseline/features/reminders/now_text.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';
import 'support/day.dart';

/// A Friday.
const _today = '2026-12-18';
final _warsaw = zoneNamed('Europe/Warsaw');
DateTime _at(String time, [LocalDate date = _today]) => momentOf(date, time, _warsaw);
String _clock(DateTime moment) => clockIn(_warsaw, moment);

/// What can be read in the notification at an hour, as one line per state: title | lines [button].
String _seen(KnownDays known, String time, {LocalDate date = _today, int dayStartHour = 3, String? workoutTime, DateTime? now}) {
  final states = nowStates(known, now: now ?? _at('03:00'), timeZone: 'Europe/Warsaw', dayStartHour: dayStartHour, workoutTime: workoutTime);
  final frame = nowFrame(states.lastWhere((state) => !state.at.isAfter(_at(time, date))), _clock, content.noticeButtons);
  if (frame.title == null) return '';
  return [frame.title, ...frame.lines, for (final (:label, :tick) in frame.buttons) '[$label: $tick]'].join(' | ');
}

/// The buttons of the list in the first test: a task with an hour, a habit with one, a task without.
const _firstThree = '[✓ invoice: task:invoice:$_today] | [✓ stretch: habit:stretch:$_today] | [✓ call: task:call:$_today]';

void main() {
  setUpAll(prepare);

  test('what has no hour can be ticked off too: the list has a button for each of its first three, by name', () {
    // The day of somebody who gave no habit an hour: nothing is ever "on".
    final plain = KnownDays(today: day(_today, [habit('Spacer'), habit('Trening siłowy', auto: const HabitAutoWorkout())]));
    expect(
      _seen(plain, '12:00'),
      'Do odhaczenia dziś: 2 | • Spacer | • Trening siłowy | [✓ Spacer: habit:Spacer:$_today] | [✓ Trening siłowy: habit:Trening siłowy:$_today]',
    );

    // Android shows three buttons, a workout is not done by a touch, and a long name is cut on the button only.
    final full = KnownDays(
      items: [task('Zadzwonić do ubezpieczyciela', date: _today)],
      program: program([5]),
      today: day(_today, [habit('a'), habit('b'), habit('c')]),
    );
    expect(
      _seen(full, '12:00'),
      'Do odhaczenia dziś: 5 | • Zadzwonić do ubezpieczyciela | • Trening: Dzień A | • a | • b | • c | '
      '[✓ Zadzwonić do ubez…: task:Zadzwonić do ubezpieczyciela:$_today] | [✓ a: habit:a:$_today] | [✓ b: habit:b:$_today]',
    );

    // What is on keeps its own buttons: the list has none then.
    final on = KnownDays(today: day(_today, [habit('stretch', time: '08:00'), habit('vitamin')]));
    expect(
      _seen(on, '12:00'),
      'Teraz: stretch | Do odhaczenia dziś: 2 | • vitamin | [Zrobione: habit:stretch:$_today] | [Pomiń dziś: habit:stretch:$_today:skipped]',
    );
  });

  test('through a day: what started last is on, what is ticked off by itself is not, and the list stays', () {
    final known = KnownDays(
      items: [
        task('invoice', date: _today, time: '09:00'),
        event('meeting', date: _today, time: '10:00', durationMin: 45),
        task('call', date: _today, priority: Priority.high),
        task('done', date: _today, time: '08:00', done: _today),
        task('late', date: '2026-12-17'),
      ],
      today: day(_today, [habit('stretch', time: '18:30'), habit('vitamin')]),
    );
    // Nothing is on yet: the first three of the list have a button each, also the two without an hour.
    expect(_seen(known, '04:00'), 'Do odhaczenia dziś: 4 | Potem, 09:00: invoice | • invoice | • stretch | • call | • vitamin | $_firstThree');
    expect(
      _seen(known, '09:00'),
      'Teraz: invoice | Potem, 10:00: meeting | Do odhaczenia dziś: 4 | • stretch | • call | • vitamin | [Zrobione: task:invoice:$_today]',
    );
    // A meeting has no button of its own, so the list keeps its buttons.
    expect(_seen(known, '10:44'), 'Teraz: meeting | Potem, 18:30: stretch | Do odhaczenia dziś: 4 | • invoice | • stretch | • call | • vitamin | $_firstThree');
    // The meeting is over by itself; the invoice still waits.
    expect(_seen(known, '10:45'), startsWith('Teraz: invoice | Potem, 18:30: stretch'));
    expect(
      _seen(known, '18:30'),
      'Teraz: stretch | Do odhaczenia dziś: 4 | • invoice | • call | • vitamin | [Zrobione: habit:stretch:$_today] | [Pomiń dziś: habit:stretch:$_today:skipped]',
    );
  });

  test('an event with no length lasts an hour, one without an hour is not shown, and an empty day says nothing', () {
    final known = KnownDays(
      items: [
        event('party', date: _today, time: '19:00'),
        event('birthday', date: _today),
      ],
    );
    expect(_seen(known, '12:00'), 'Potem, 19:00: party');
    expect(_seen(known, '19:59'), 'Teraz: party');
    expect(_seen(known, '20:00'), '');
    expect(nowStates(const KnownDays(), now: _at('12:00'), timeZone: 'Europe/Warsaw', dayStartHour: 3), hasLength(1));
  });

  test('begins with the state of this moment, and ends with nothing after a week', () {
    final states = nowStates(
      KnownDays(today: day(_today, [habit('vitamin', time: '08:00')])),
      now: _at('12:00'),
      timeZone: 'Europe/Warsaw',
      dayStartHour: 3,
    );
    expect(states.first.at, _at('08:00'));
    expect(states[1].at, _at('03:00', '2026-12-19'));
    expect(states.last.at, _at('03:00', '2026-12-25'));
    expect([states.last.current, states.last.next, ...states.last.open], [null, null]);
  });

  test('a hard day asks for little: events, easy tasks and the minimal version of habits', () {
    final known = KnownDays(
      items: [
        task('report', date: _today, time: '09:00'),
        task('water the plants', date: _today, energy: EnergyLevel.low),
        event('doctor', date: _today, time: '12:00'),
      ],
      program: program([5, 6]),
      today: day(_today, [habit('stretch', time: '08:00', minimalLabel: 'Trzy skłony')], mode: DayMode.hard),
    );
    expect(
      _seen(known, '11:00'),
      'Teraz: stretch | Minimum: Trzy skłony | Potem, 12:00: doctor | Do odhaczenia dziś: 2 | • water the plants | [Zrobione: habit:stretch:$_today] | [Wersja mini: habit:stretch:$_today:minimal] | [Pomiń dziś: habit:stretch:$_today:skipped]',
      reason: 'the buttons say what they write: "done" is the whole habit on a hard day too',
    );
    // The next day is an ordinary one again.
    expect(
      _seen(known, '08:00', date: '2026-12-19'),
      'Teraz: stretch | Do odhaczenia dziś: 2 | • Trening: Dzień A | [Zrobione: habit:stretch:2026-12-19] | [Wersja mini: habit:stretch:2026-12-19:minimal] | [Pomiń dziś: habit:stretch:2026-12-19:skipped]',
    );
  });

  test('habits leave the list when they are kept, skipped or past the limit, and come back the next day', () {
    final known = KnownDays(
      today: day(_today, [
        habit('kept', log: HabitLogStatus.minimal),
        habit('skipped', log: HabitLogStatus.skipped),
        habit('over', log: HabitLogStatus.missed),
        habit('partly', log: HabitLogStatus.partial),
        habit('weekend', schedule: const HabitScheduleWeekdays(days: [6, 7]), due: false),
      ]),
    );
    expect(_seen(known, '12:00'), 'Do odhaczenia dziś: 1 | • partly | [✓ partly: habit:partly:$_today]');
    expect(
      _seen(known, '12:00', date: '2026-12-19'),
      'Do odhaczenia dziś: 5 | • kept | • skipped | • over | • partly | • weekend | '
      '[✓ kept: habit:kept:2026-12-19] | [✓ skipped: habit:skipped:2026-12-19] | [✓ over: habit:over:2026-12-19]',
    );
  });

  test('a habit kept by staying under something is nothing to do: it is not on at its hour and not on the list', () {
    TodayHabit ruled(String id, HabitCondition condition, {String? time}) {
      final item = habit(id, time: time);
      return item.copyWith(
        habit: item.habit.copyWith(
          rule: HabitRule(weekly: false, all: [condition]),
        ),
      );
    }

    final known = KnownDays(
      today: day(_today, [
        ruled('phone', const HabitCondition(of: 'screen_minutes', most: 120), time: '08:00'),
        ruled('steps', const HabitCondition(of: 'steps', least: 8000)),
      ]),
    );
    expect(_seen(known, '12:00'), 'Do odhaczenia dziś: 1 | • steps | [✓ steps: habit:steps:$_today]');
    // The same on a day the phone works out by itself.
    expect(_seen(known, '12:00', date: '2026-12-19'), 'Do odhaczenia dziś: 1 | • steps | [✓ steps: habit:steps:2026-12-19]');
  });

  test('a habit with an amount logged in part is not offered a day off: the button could not take the amount away', () {
    final known = KnownDays(
      today: day(_today, [habit('partly', time: '08:00', log: HabitLogStatus.partial, minimalLabel: 'Trzy skłony')]),
    );
    expect(_seen(known, '12:00'), 'Teraz: partly | Do odhaczenia dziś: 1 | [Zrobione: habit:partly:$_today] | [Wersja mini: habit:partly:$_today:minimal]');
    // The next day starts with nothing logged.
    expect(
      _seen(known, '12:00', date: '2026-12-19'),
      'Teraz: partly | Do odhaczenia dziś: 1 | [Zrobione: habit:partly:2026-12-19] | [Wersja mini: habit:partly:2026-12-19:minimal] | [Pomiń dziś: habit:partly:2026-12-19:skipped]',
    );
  });

  test('a habit for some days of the week rests once the week has enough, until Monday', () {
    final known = KnownDays(today: day(_today, [habit('run', schedule: const HabitScheduleTimesPerWeek(times: 2), keptThisWeek: 2)]));
    expect(_seen(known, '12:00'), '');
    expect(_seen(known, '12:00', date: '2026-12-20'), '');
    expect(_seen(known, '12:00', date: '2026-12-21'), 'Do odhaczenia dziś: 1 | • run | [✓ run: habit:run:2026-12-21]');
  });

  test('a planned workout stands at the hour of its reminder, unless a habit stands for it or it is done', () {
    final known = KnownDays(program: program([5]));
    expect(_seen(known, '12:00'), 'Do odhaczenia dziś: 1 | • Trening: Dzień A');
    expect(_seen(known, '17:00', workoutTime: '16:00'), 'Teraz: Trening: Dzień A | Do odhaczenia dziś: 1');
    expect(_seen(KnownDays(program: program([5]), trained: const {_today}), '12:00'), '');
    final withHabit = KnownDays(
      program: program([5]),
      today: day(_today, [habit('gym', auto: const HabitAutoWorkout())]),
    );
    expect(
      _seen(withHabit, '12:00'),
      'Do odhaczenia dziś: 1 | • gym | [✓ gym: habit:gym:$_today]',
      reason: 'like its row in the app, it can be ticked by hand',
    );
  });

  test('an hour after midnight belongs to the day that is still going on', () {
    final known = KnownDays(
      items: [task('sleep', date: _today, time: '00:30')],
    );
    expect(_seen(known, '23:00'), 'Do odhaczenia dziś: 1 | Potem, 00:30: sleep | • sleep | [✓ sleep: task:sleep:$_today]');
    expect(_seen(known, '00:30', date: '2026-12-19'), 'Teraz: sleep | Do odhaczenia dziś: 1 | [Zrobione: task:sleep:$_today]');
    expect(_seen(known, '03:00', date: '2026-12-19'), '');
  });

  test('an hour stays the same when the clocks change', () {
    final states = nowStates(
      KnownDays(today: day('2026-10-24', [habit('vitamin', time: '08:00')])),
      now: _at('03:00', '2026-10-24'),
      timeZone: 'Europe/Warsaw',
      dayStartHour: 3,
    );
    expect(
      [
        for (final state in states)
          if (state.current != null) state.at,
      ].take(2),
      [DateTime.utc(2026, 10, 24, 6), DateTime.utc(2026, 10, 25, 7)],
    );
  });

  test('a day nobody asked about yet has the habits of the last one, with nothing done', () {
    final last = day(_today, [
      habit('kept', log: HabitLogStatus.done, keptThisWeek: 3),
      habit('monday', schedule: const HabitScheduleWeekdays(days: [1]), due: false),
    ], mode: DayMode.hard);
    final saturday = dayAfter(last, '2026-12-19');
    expect((saturday.date, saturday.mode), ('2026-12-19', DayMode.normal));
    expect([for (final item in saturday.habits) (item.due, item.log, item.stats.keptThisWeek)], [(true, null, 3), (false, null, 0)]);
    final monday = dayAfter(last, '2026-12-21');
    expect([for (final item in monday.habits) (item.due, item.stats.keptThisWeek)], [(true, 0), (true, 0)]);
  });
}
