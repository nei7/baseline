import '../../app/alarms.dart';
import '../../domain/notices.dart';
import '../../domain/now.dart';
import '../../domain/ticks.dart';
import '../../i18n/texts.dart';

String _name(NowThing thing) => thing.kind == ThingKind.workout ? t('now.workout', {'name': thing.name}) : thing.name;

String _path(NowThing thing) => switch (thing.kind) {
  ThingKind.task || ThingKind.event => '/plan',
  ThingKind.habit => '/',
  ThingKind.workout => '/training',
};

/// What can be done about the thing that is on without opening the app: a task is done, a habit
/// is kept, kept in its smallest version, or given a day off. What each of them may write by the
/// time it is tapped is another matter (buttonLog).
List<NoticeButton> _buttons(NowThing thing, Map<NoticeAction, String> words) => switch (thing.kind) {
  ThingKind.task => [(label: words[NoticeAction.done]!, tick: TaskTick(thing.id, thing.date).text)],
  ThingKind.habit => [
    for (final way in HabitWay.values)
      if (thing.answers.contains(way.answer)) (label: words[way.answer]!, tick: HabitTick(thing.id, thing.date, way).text),
  ],
  ThingKind.event || ThingKind.workout => const [],
};

/// A button has little room. The list above it has the name whole.
const _longestName = 18;

String _short(String name) => name.runes.length <= _longestName ? name : '${String.fromCharCodes(name.runes.take(_longestName - 1))}…';

/// The line one touch writes down for a thing of the list: a task is done, a habit is kept.
/// null for what no touch can do: a workout, and a habit the day lets nothing be written for.
String? _tickOf(NowThing thing) => switch (thing.kind) {
  ThingKind.task => TaskTick(thing.id, thing.date).text,
  ThingKind.habit => thing.answers.contains(NoticeAction.done) ? HabitTick(thing.id, thing.date).text : null,
  ThingKind.event || ThingKind.workout => null,
};

/// The buttons when nothing is on, or what is on has none of its own: one for each of the first
/// things that are left, under its name, as many as Android shows. Without them a habit or a task
/// that has no hour could never be ticked off from here: it is never "on".
List<NoticeButton> _named(List<NowThing> open) => [
  for (final thing in open)
    if (_tickOf(thing) case final tick?) (label: t('now.tick', {'name': _short(thing.name)}), tick: tick),
].take(mostActions).toList();

/// The words of the notification "now". With something on, that is the title and can be ticked off
/// right there; otherwise the title is how much is left, and the first of those have a button each.
/// Nothing on, ahead or left: nothing to say. [clock] turns a moment into the hour of the person,
/// [words] are what the buttons say.
NowFrame nowFrame(NowState state, String Function(DateTime moment) clock, Map<NoticeAction, String> words) {
  final NowState(:at, :current, :next, :open) = state;
  final ahead = next == null ? null : t('now.next', {'time': clock(next.at!), 'name': _name(next)});
  final left = open.isEmpty ? null : t('now.open', {'n': open.length});
  final names = [
    for (final thing in open)
      if (thing != current) '• ${_name(thing)}',
  ];
  if (current != null) {
    final own = _buttons(current, words);
    return (
      at: at,
      title: t('now.current', {'name': _name(current)}),
      lines: [
        if (current.minimalLabel case final label?) t('habits.row.minimal', {'label': label}),
        ?ahead,
        ?left,
        ...names,
      ],
      buttons: own.isEmpty ? _named(open) : own,
      path: _path(current),
    );
  }
  if (left != null) return (at: at, title: left, lines: [?ahead, ...names], buttons: _named(open), path: '/');
  return (at: at, title: ahead, lines: const [], buttons: const [], path: next == null ? '/' : _path(next));
}
