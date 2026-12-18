import '../../app/alarms.dart';
import '../../domain/now.dart';
import '../../i18n/texts.dart';

String _name(NowThing thing) => thing.kind == ThingKind.workout ? t('now.workout', {'name': thing.name}) : thing.name;

String _path(NowThing thing) => switch (thing.kind) {
  ThingKind.task || ThingKind.event => '/plan',
  ThingKind.habit => '/',
  ThingKind.workout => '/training',
};

/// The words of the notification "now". With something on, that is the title and can be ticked off
/// right there; otherwise the title is how much is left. Nothing on, ahead or left: nothing to say.
/// [clock] turns a moment into the hour of the person.
NowFrame nowFrame(NowState state, String Function(DateTime moment) clock) {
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
      tick: current.tick,
      path: _path(current),
    );
  }
  if (left != null) return (at: at, title: left, lines: [?ahead, ...names], tick: null, path: '/');
  return (at: at, title: ahead, lines: const [], tick: null, path: next == null ? '/' : _path(next));
}
