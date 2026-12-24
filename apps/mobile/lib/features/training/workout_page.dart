import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/stay_on.dart';
import '../../app/theme.dart';
import '../../domain/ids.dart';
import '../../domain/training.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../nights/strap_store.dart';
import '../today/sync_notice.dart';
import 'exercise_picker.dart';
import 'rest_timer.dart';
import 'set_timer.dart';
import 'training_store.dart';
import 'workout_card.dart';
import 'workout_heart.dart';
import 'workout_notice.dart';

/// A workout: in progress, where sets are ticked off one by one, or finished, where it can still be
/// corrected. Every change is kept on the phone and sent when there is a connection.
class WorkoutPage extends ConsumerStatefulWidget {
  const WorkoutPage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<WorkoutPage> createState() => _WorkoutPageState();
}

class _WorkoutPageState extends ConsumerState<WorkoutPage> {
  Workout? _workout;
  String? _errorKey;
  bool _finishing = false;
  String _note = '';

  TrainingStore get _store => ref.read(trainingProvider);
  bool get _inProgress => _workout != null && _workout!.finishedAt == null;

  @override
  void initState() {
    super.initState();
    scheduleMicrotask(_open);
  }

  @override
  void dispose() {
    unawaited(stayOn(on: false));
    super.dispose();
  }

  /// The screen stays on during a workout: nobody wants to unlock the phone between sets.
  void _keepAwake() => unawaited(stayOn(on: _inProgress));

  Future<void> _open() async {
    final store = _store;
    await store.restore();
    final loading = store.load();
    // The names and the suggestions come from what the phone has; only a first visit waits for them.
    if (store.pack == null || store.exercises.isEmpty) await loading;
    try {
      final workout = await store.fetchWorkout(widget.id);
      if (!mounted) return;
      setState(() {
        _workout = workout;
        _note = workout.note ?? '';
      });
      _keepAwake();
    } on Object catch (error) {
      if (mounted) setState(() => _errorKey = problemMessageKey(error));
    }
  }

  /// Applies a change, raises the revision, and hands the workout over to be kept and sent.
  Future<bool> _change(Workout Function(Workout workout) change) {
    final workout = _workout;
    if (workout == null) return Future.value(false);
    final next = change(workout).copyWith(rev: workout.rev + 1, updatedAt: DateTime.now().toUtc().toIso8601String());
    if (mounted) setState(() => _workout = next);
    return _store.commit(next);
  }

  Future<bool> _changeEntry(String id, WorkoutExercise Function(WorkoutExercise entry) change) =>
      _change((workout) => workout.copyWith(exercises: [for (final entry in workout.exercises) entry.id == id ? change(entry) : entry]));

  Future<void> _toggle(String entryId, int index) async {
    await leaveField();
    final workout = _workout;
    if (workout == null) return;
    final entry = workout.exercises.firstWhere((entry) => entry.id == entryId);
    final tracking = _store.exerciseById[entry.exerciseId]?.tracking ?? Tracking.weightReps;
    final (entry: next, :missing) = toggleSet(
      entry,
      index,
      tracking: tracking,
      history: _store.historyOf(entry.exerciseId),
      date: workout.date,
      now: DateTime.now(),
    );
    if (missing != null) return toast(t(missing), icon: LucideIcons.pencil);
    final set = next.sets[index];
    unawaited(_changeEntry(entryId, (_) => next));
    if (set.completedAt == null || !_inProgress) return;
    // Ticked off by hand while its clock was running: the person knows better.
    final clock = ref.read(setTimerProvider);
    if (clock.clock?.setId == set.id) clock.drop();
    ref.read(restTimerProvider).start(restAfter(entry));
  }

  /// Starts the clock of a timed set. What was typed in as its time is taken first.
  Future<void> _time(String setId) async {
    await leaveField();
    if (mounted) ref.read(workoutNoticeProvider).startClock(setId);
  }

  /// Nothing counts any more in a workout that is over or gone.
  void _stopClocks() {
    ref.read(setTimerProvider).drop();
    ref.read(restTimerProvider).stop();
  }

  void _saveNote() {
    final next = _note.trim().isEmpty ? null : _note.trim();
    if (_workout != null && next != _workout!.note) unawaited(_change((workout) => workout.copyWith(note: next)));
  }

  Future<void> _add() async {
    final exercise = await pickExercise(context);
    if (exercise == null) return;
    unawaited(
      _change(
        (workout) => workout.copyWith(
          exercises: [
            ...workout.exercises,
            WorkoutExercise(id: newId(), exerciseId: exercise.id, supersetGroup: null, note: null, prescription: null, sets: [newWorkoutSet(newId())]),
          ],
        ),
      ),
    );
  }

  Future<void> _swap(String entryId) async {
    final exercise = await pickExercise(context);
    if (exercise == null) return;
    unawaited(
      _changeEntry(
        entryId,
        // What was already done stays done; what was only planned starts clean for the new exercise.
        (entry) => entry.copyWith(
          exerciseId: exercise.id,
          sets: [for (final set in entry.sets) set.completedAt != null ? set : set.copyWith(weightKg: null, reps: null, rir: null, durationSec: null)],
        ),
      ),
    );
  }

  // ---- finishing ----

  Future<int?> _totalXp() async {
    try {
      return (await ref.read(apiProvider).getProgress()).overall.xp;
    } on Object {
      return null;
    }
  }

  Future<void> _askFinish() async {
    await leaveField();
    _saveNote();
    final workout = _workout;
    if (workout == null || !mounted) return;
    final sets = workout.exercises.expand((entry) => entry.sets);
    final undone = sets.where((set) => set.completedAt == null).length;
    if (undone > 0 || sets.isEmpty) {
      final sure = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(t('training.workout.finishTitle'), style: context.strong.copyWith(fontSize: 18)),
          content: Text(undone == sets.length ? t('training.workout.finishEmpty') : t('training.workout.finishUndone', {}, undone), style: context.small),
          actions: [
            Btn(t('training.workout.keepGoing'), look: Look.ghost, tone: Tone.neutral, onPressed: () => Navigator.pop(context, false)),
            Btn(t('training.workout.finishNow'), onPressed: () => Navigator.pop(context, true)),
          ],
        ),
      );
      if (!(sure ?? false)) return;
    }
    await _finish();
  }

  Future<void> _finish() async {
    setState(() => _finishing = true);
    _stopClocks();
    final store = _store;
    final done = finishedWorkout(_workout!, DateTime.now());
    // Told from what the phone knows, so the answer is there with or without a connection.
    final records = recordsOfWorkout(done, store.pack, store.exerciseById);
    final totals = workoutTotals(done, store.exerciseById);
    final before = await _totalXp();
    final sent = await _change((workout) => workout.copyWith(finishedAt: done.finishedAt, exercises: done.exercises));
    final after = sent && before != null ? await _totalXp() : null;
    if (sent) unawaited(store.load());
    if (!mounted) return;
    // The server has the workout, so the pulse of it may come: the strap is asked for its last minutes.
    if (sent) unawaited(ref.read(strapProvider).afterWorkout());
    setState(() => _finishing = false);
    _keepAwake();
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _Summary(
        records: records,
        totals: totals,
        xp: before != null && after != null && after > before ? after - before : null,
        waiting: !sent,
        nameOf: (id) => exerciseName(store.exerciseById[id]),
      ),
    );
    if (mounted) context.go('/training');
  }

  void _reopen() {
    unawaited(_change((workout) => workout.copyWith(finishedAt: null)));
    _keepAwake();
  }

  Future<void> _remove() async {
    if (!await confirm(context, title: t('training.workout.removeTitle'), body: t('training.workout.removeBody'), yes: t('training.workout.remove'))) return;
    _stopClocks();
    unawaited(_store.remove(widget.id));
    if (mounted) context.go('/training');
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(trainingProvider);
    // Written down outside this screen, by the clock of a set or a button of the notification: the
    // newer workout is the right one.
    if (store.active case final active? when active.id == _workout?.id && active.rev > _workout!.rev) _workout = active;
    final workout = _workout;
    if (workout == null) {
      return PageBody(
        children: [Waiting(errorKey: _errorKey, onRetry: _open)],
      );
    }
    final totals = workoutTotals(workout, store.exerciseById);
    return PageBody(
      footer: _inProgress ? const RestTimerBar() : null,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(capitalised(weekdayDayMonth(workout.date)), style: context.smallMuted),
                  Semantics(header: true, child: Text(workout.name, style: context.title)),
                  if (_inProgress)
                    Wrap(spacing: 12, children: [_Elapsed(DateTime.parse(workout.startedAt)), const PulseNow()])
                  else
                    Text(
                      t('training.workout.finishedLine', {'minutes': totals.minutes ?? 0, 'sets': totals.sets, 'volume': formatDecimal(totals.volumeKg, 0)}),
                      style: context.smallMuted,
                    ),
                ],
              ),
            ),
            if (_inProgress) Btn(t('training.workout.finish'), icon: LucideIcons.flag, loading: _finishing, onPressed: _askFinish),
            MoreMenu([
              if (!_inProgress) (label: t('training.workout.reopen'), icon: LucideIcons.rotateCw, onTap: _reopen),
              (label: t('training.workout.remove'), icon: LucideIcons.trash2, onTap: _remove),
            ], label: t('training.workout.menu')),
          ],
        ),
        const SyncNotice(),
        if (!_inProgress) WorkoutHeartCard(workout),
        for (final entry in workout.exercises)
          WorkoutExerciseCard(
            key: ValueKey(entry.id),
            entry: entry,
            exercise: store.exerciseById[entry.exerciseId],
            history: store.historyOf(entry.exerciseId),
            date: workout.date,
            onChange: (change) => _changeEntry(entry.id, change),
            onToggle: (index) => _toggle(entry.id, index),
            onTime: _inProgress ? _time : null,
            onSwap: () => _swap(entry.id),
            onRemove: () => _change((workout) => workout.copyWith(exercises: [...workout.exercises.where((other) => other.id != entry.id)])),
          ),
        if (workout.exercises.isEmpty) AppCard(child: Text(t('training.workout.empty'), style: context.smallMuted)),
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(t('training.workout.addExercise'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, onPressed: _add),
        ),
        AppCard(
          child: Gaps(16, [
            Field(
              t('training.workout.bodyweight'),
              help: t('training.workout.bodyweightHelp'),
              child: NumberBox(
                value: workout.bodyweightKg,
                live: false,
                min: 20,
                max: 400,
                label: t('training.workout.bodyweight'),
                onChanged: (value) => _change((workout) => workout.copyWith(bodyweightKg: value)),
              ),
            ),
            // The note is taken when the field is left, like the numbers.
            Focus(
              canRequestFocus: false,
              onFocusChange: (inside) {
                if (!inside) _saveNote();
              },
              child: Field(
                t('training.workout.note'),
                child: TextBox(value: _note, onChanged: (value) => _note = value, lines: 2, maxLines: 8, maxLength: 1000),
              ),
            ),
          ]),
        ),
      ],
    );
  }
}

/// How long the workout has been going on.
class _Elapsed extends StatefulWidget {
  const _Elapsed(this.since);
  final DateTime since;

  @override
  State<_Elapsed> createState() => _ElapsedState();
}

class _ElapsedState extends State<_Elapsed> {
  late final Timer _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));

  @override
  void initState() {
    super.initState();
    _tick;
  }

  @override
  void dispose() {
    _tick.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: t('training.workout.elapsed'),
    child: Text(formatClock(DateTime.now().difference(widget.since).inSeconds.clamp(0, 1 << 30)), style: context.smallMuted.copyWith(fontFeatures: tabular)),
  );
}

class _Summary extends StatelessWidget {
  const _Summary({required this.records, required this.totals, required this.xp, required this.waiting, required this.nameOf});
  final List<WorkoutRecord> records;
  final WorkoutTotals totals;
  final int? xp;
  final bool waiting;
  final String Function(String exerciseId) nameOf;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return AlertDialog(
      title: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(t('training.summary.title'), style: context.strong.copyWith(fontSize: 18)),
          Text(t('training.summary.lead'), style: context.smallMuted),
        ],
      ),
      scrollable: true,
      content: Gaps(16, [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: Figure(t('training.summary.time'), '${totals.minutes ?? 0}', unit: t('training.summary.minutes'))),
            Expanded(child: Figure(t('training.summary.sets'), '${totals.sets}')),
            Expanded(child: Figure(t('training.summary.volume'), formatDecimal(totals.volumeKg, 0), unit: 'kg')),
          ],
        ),
        if (records.isNotEmpty) ...[
          Row(
            spacing: 8,
            children: [
              Icon(LucideIcons.trophy, size: 20, color: c.primary),
              Text(t('training.summary.records', {}, records.length), style: context.strong),
            ],
          ),
          for (final record in records)
            Text.rich(
              TextSpan(
                text: nameOf(record.exerciseId),
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                children: [
                  TextSpan(
                    text:
                        ' · ${t('training.records.${record.kind.wire}', {'value': formatDecimal(record.value, 1), 'previous': formatDecimal(record.previous, 1)})}',
                    style: context.smallMuted,
                  ),
                ],
              ),
            ),
        ],
        if (xp != null)
          Row(
            spacing: 8,
            children: [
              Icon(LucideIcons.sparkles, size: 20, color: c.primary),
              Expanded(child: Text(t('training.summary.xp', {'xp': xp}), style: context.small)),
            ],
          ),
        if (waiting) Text(t('training.summary.waiting'), style: context.smallMuted),
      ]),
      actions: [Btn(t('training.summary.done'), onPressed: () => Navigator.pop(context))],
    );
  }
}
