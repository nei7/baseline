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

/// The words of the notification "now". With something on, that is the title and can be ticked off
/// right there; otherwise the title is how much is left. Nothing on, ahead or left: nothing to say.
/// [clock] turns a moment into the hour of the person, [words] are what the buttons say.
NowFrame nowFrame(NowState state, String Function(DateTime moment) clock, Map<NoticeAction, String> words) {
  final NowState(:at, :current, :next, :open) = state;
  final ahead = next == null ? null : t('now.next', {'time': clock(next.at!), 'name': _name(next)});
  final left = open.isEmpty ? null : t('now.open', {'n': open.length});
  final names = [
    for (final thing in open)
      if (thing != current) '• ${_name(thing)}',
  ];
  if (current != null) {
    return (
      at: at,
      title: t('now.current', {'name': _name(current)}),
      lines: [
        if (current.minimalLabel case final label?) t('habits.row.minimal', {'label': label}),
        ?ahead,
        ?left,
        ...names,
      ],
      buttons: _buttons(current, words),
      path: _path(current),
    );
  }
  if (left != null) return (at: at, title: left, lines: [?ahead, ...names], buttons: const [], path: '/');
  return (at: at, title: ahead, lines: const [], buttons: const [], path: next == null ? '/' : _path(next));
}
