import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/links.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/content.dart';
import '../../domain/dates.dart';
import '../../domain/muscles.dart';
import '../../domain/training.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/line_chart.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../pictures/pictures.dart';
import 'exercise_picker.dart';
import 'training_store.dart';

/// The exercise catalogue and the person's own exercises, with a search that works offline.
class ExercisesPage extends ConsumerStatefulWidget {
  const ExercisesPage({super.key});

  @override
  ConsumerState<ExercisesPage> createState() => _ExercisesPageState();
}

class _ExercisesPageState extends ConsumerState<ExercisesPage> with Reloading {
  String _query = '';
  ExerciseKind? _kind;
  MusclePlace? _place;
  Equipment? _equipment;

  @override
  Future<void> load() async {
    final store = ref.read(trainingProvider);
    await store.restore();
    if (store.exercises.isEmpty) await store.load();
  }

  Future<void> _create() async {
    final made = await openExerciseForm(context, suggestedName: _query.trim());
    if (made == null || !mounted) return;
    toast(t('training.exercises.created'), icon: LucideIcons.check);
    await context.push('/training/exercises/${made.id}');
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(trainingProvider);
    final results = searchExercises(store.exercises, query: _query, kind: _kind, place: _place, equipment: _equipment, limit: 80);
    return PageBody(
      title: t('training.exercises.title'),
      description: t('training.exercises.lead'),
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(t('training.picker.own'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, onPressed: _create),
        ),
        AppCard(
          child: Gaps(12, [
            TextBox(
              value: _query,
              onChanged: (query) => setState(() => _query = query),
              prefixIcon: LucideIcons.search,
              placeholder: t('training.picker.search'),
              semanticLabel: t('training.picker.search'),
            ),
            KindChips(value: _kind, onChanged: (kind) => setState(() => _kind = kind)),
            PlaceChoice(value: _place, onChanged: (place) => setState(() => _place = place)),
            Choice<Equipment?>(
              label: t('training.exercises.equipment'),
              value: _equipment,
              options: {null: t('training.exercises.allEquipment'), for (final value in Equipment.values) value: equipmentName(value)},
              onChanged: (value) => setState(() => _equipment = value),
            ),
            if (store.exercises.isEmpty)
              Waiting(errorKey: store.errorKey, onRetry: load)
            else if (results.isEmpty)
              Text(t('training.picker.none'), style: context.smallMuted)
            else
              ExerciseRows(results, onTap: (exercise) => context.push('/training/exercises/${exercise.id}')),
          ]),
        ),
        Text(t('training.exercises.source'), style: context.smallMuted),
      ],
    );
  }
}

final _progressProvider = FutureProvider.autoDispose.family<ExerciseProgress, String>((ref, id) {
  ref.watch(userIdProvider);
  return ref.watch(apiProvider).getExerciseProgress(id: id);
});

/// One exercise: how it is done, which muscles it uses, how it went over time, its bests, and the latest sessions.
class ExercisePage extends ConsumerStatefulWidget {
  const ExercisePage(this.id, {super.key});
  final String id;

  @override
  ConsumerState<ExercisePage> createState() => _ExercisePageState();
}

class _ExercisePageState extends ConsumerState<ExercisePage> with Reloading {
  @override
  Future<void> load() => ref.read(trainingProvider).restore();

  /// The form starts from what the server has. A copy on the phone may be older than the photograph,
  /// the steps or the film, and saving it would take them away.
  Future<void> _edit() async {
    final provider = _progressProvider(widget.id);
    if (ref.read(provider).hasError) ref.invalidate(provider);
    final Exercise exercise;
    try {
      exercise = (await ref.read(provider.future)).exercise;
    } on Object catch (error) {
      return toastProblem(error);
    }
    if (mounted && await openExerciseForm(context, exercise: exercise) != null) ref.invalidate(provider);
  }

  Future<void> _remove(Exercise exercise) async {
    final sure = await confirm(
      context,
      title: t('training.exercise.removeTitle', {'name': exerciseName(exercise)}),
      body: t('training.exercise.removeBody'),
      yes: t('training.exercise.remove'),
    );
    if (!sure) return;
    try {
      await ref.read(trainingProvider).removeExercise(exercise.id);
      if (mounted) context.pop();
    } on Object catch (error) {
      toastProblem(error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final answer = ref.watch(_progressProvider(widget.id));
    final progress = answer.valueOrNull;
    final exercise = progress?.exercise ?? ref.watch(trainingProvider).exerciseById[widget.id];
    void retry() => ref.invalidate(_progressProvider(widget.id));
    if (exercise == null) {
      return PageBody(
        children: [Waiting(errorKey: answer.hasError && !answer.isLoading ? problemMessageKey(answer.error!) : null, onRetry: retry)],
      );
    }
    return PageBody(
      title: exerciseName(exercise),
      description: [if (exercise.namePl != null) exercise.name, describeExercise(exercise)].join(' · '),
      actions: [
        if (exercise.custom && !exercise.archived)
          MoreMenu([
            (label: t('training.exercise.edit'), icon: LucideIcons.pencil, onTap: _edit),
            (label: t('training.exercise.remove'), icon: LucideIcons.trash2, onTap: () => _remove(exercise)),
          ], label: t('common.more')),
      ],
      children: [
        GuideCard(exercise, onDescribe: exercise.archived ? null : _edit),
        MuscleCard(exercise),
        Answer(answer, onRetry: retry, builder: (progress) => Gaps(16, _told(context, progress, exercise))),
      ],
    );
  }

  List<Widget> _told(BuildContext context, ExerciseProgress progress, Exercise exercise) {
    if (progress.sessions.isEmpty) return [AppCard(child: Text(t('training.exercise.noSessions'), style: context.smallMuted))];
    final bests = [
      for (final kind in RecordKind.values)
        if (bestOf(progress.bests, kind) case final value?)
          Figure(
            t('training.exercise.best.${kind.wire}'),
            formatDecimal(value, kind == RecordKind.volume ? 0 : 1),
            unit: kind == RecordKind.reps ? null : 'kg',
          ),
    ];
    final newestFirst = [...progress.sessions.reversed];
    final stall = findStall(
      pastSessions(ExerciseHistory(exerciseId: exercise.id, sessions: newestFirst, bests: progress.bests)),
      ref.read(sessionProvider).today(),
    );
    final chart = _chart(context, progress);
    return [
      if (bests.isNotEmpty)
        AppCard(
          child: Gaps(12, [
            Heading(t('training.exercise.bests')),
            for (var at = 0; at < bests.length; at += 2)
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(child: bests[at]),
                  Expanded(child: at + 1 < bests.length ? bests[at + 1] : const SizedBox.shrink()),
                ],
              ),
          ]),
        ),
      if (stall != null) StallCard(stall),
      if (chart != null)
        AppCard(
          child: Gaps(12, [
            Heading(chart.label),
            LineChart([chart.series], label: chart.label, unit: chart.unit),
            Text(chart.note, style: context.smallMuted),
          ]),
        ),
      AppCard(
        child: Gaps(8, [
          Heading(t('training.exercise.sessions')),
          Rows([
            for (final session in newestFirst.take(12))
              InkWell(
                key: ValueKey(session.workoutId),
                onTap: () => context.push('/training/workout/${session.workoutId}'),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 44),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(capitalised(weekdayDayMonthYear(session.date)), style: context.smallMuted),
                      Text(switch (describeSets(session.sets, exercise.tracking)) {
                        '' => t('training.exercise.warmupsOnly'),
                        final sets => sets,
                      }, style: context.body.copyWith(fontFeatures: tabular)),
                    ],
                  ),
                ),
              ),
          ], gap: 8),
        ]),
      ),
    ];
  }

  /// The estimated one-rep max where sets have a load; reps for exercises done with the body alone.
  ({ChartSeries series, String label, String unit, String note})? _chart(BuildContext context, ExerciseProgress progress) {
    // One point per day: two sessions on one day would draw a vertical line that says nothing.
    List<DayValue> of(RecordKind kind) {
      final byDay = <String, double>{};
      for (final session in progress.sessions) {
        final value = bestOf(session.bests, kind);
        if (value != null) byDay.update(session.date, (most) => value > most ? value : most, ifAbsent: () => value);
      }
      return [for (final MapEntry(key: date, :value) in byDay.entries) (date: date, value: value)];
    }

    ChartSeries line(String label, List<DayValue> points) => ChartSeries(label: label, color: context.colors.strength, points: points);
    final (estimates, reps) = (of(RecordKind.e1rm), of(RecordKind.reps));
    if (estimates.length >= 2) {
      return (series: line(t('training.exercise.e1rm'), estimates), label: t('training.exercise.e1rmChart'), unit: 'kg', note: t('training.exercise.e1rmNote'));
    }
    if (reps.length >= 2) {
      return (
        series: line(t('training.exercise.reps'), reps),
        label: t('training.exercise.repsChart'),
        unit: t('training.workout.reps'),
        note: t('training.exercise.repsNote'),
      );
    }
    return null;
  }
}

/// How an exercise is done. One of the catalogue has drawings, steps and a way to look for a film;
/// one of the person's own has what they gave it: a photograph, steps, a film. All but the films
/// works offline, a photograph once it was seen on this phone.
class GuideCard extends ConsumerWidget {
  const GuideCard(this.exercise, {super.key, this.onDescribe});
  final Exercise exercise;

  /// Leads to describing an exercise of one's own that has nothing yet.
  final VoidCallback? onDescribe;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final content = ref.watch(contentProvider);
    final guide = content.exerciseGuides[exercise.sourceKey];
    final pictures = guide?.pictures ?? const [];
    final steps = guide?.steps ?? exercise.steps;
    final (photograph, film) = (exercise.pictureId, exercise.filmUrl);
    final nothing = steps.isEmpty && (!exercise.custom || (photograph == null && film == null));
    return AppCard(
      child: Gaps(12, [
        Heading(t('training.guide.title')),
        if (pictures.isNotEmpty)
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: 16,
            children: [
              for (final (at, picture) in pictures.indexed)
                Flexible(child: _Drawing(picture, exerciseName(exercise), pictures.length == 1 ? 'hold' : (at == 0 ? 'start' : 'end'))),
            ],
          ),
        if (photograph != null) OwnPicture(photograph, key: ValueKey(photograph), label: t('training.guide.photoOf', {'name': exerciseName(exercise)})),
        if (nothing) Text(t(exercise.custom ? 'training.guide.ownNone' : 'training.guide.none'), style: context.smallMuted),
        for (final (at, step) in steps.indexed)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 28,
                child: Text('${at + 1}.', style: context.body.copyWith(fontFeatures: tabular)),
              ),
              Expanded(child: Text(step, style: context.body)),
            ],
          ),
        if (film != null)
          _button('ownFilm', LucideIcons.externalLink, () => openLink(film))
        else if (!exercise.custom)
          _button('film', LucideIcons.externalLink, () => openLink(exerciseFilmSearch(exercise.name)))
        else if (nothing && onDescribe != null)
          _button('addOwn', LucideIcons.pencil, onDescribe!),
        if (pictures.isNotEmpty)
          Wrap(
            spacing: 8,
            children: [
              Text(t('training.guide.drawings'), style: context.tiny),
              for (final credit in content.exerciseDrawings)
                Semantics(
                  link: true,
                  child: InkWell(
                    onTap: () => openLink(credit.url),
                    child: Text(credit.name, style: context.tiny.copyWith(decoration: TextDecoration.underline)),
                  ),
                ),
            ],
          ),
      ]),
    );
  }

  Widget _button(String key, IconData icon, VoidCallback onPressed) => Align(
    alignment: Alignment.centerLeft,
    child: Btn(t('training.guide.$key'), icon: icon, look: Look.outline, tone: Tone.neutral, onPressed: onPressed),
  );
}

/// How an exercise is done and which muscles it uses, over the screen that is open: a workout goes
/// on underneath, and so does the rest.
Future<void> previewExercise(BuildContext context, Exercise exercise) => showSheet<void>(
  context,
  title: exerciseName(exercise),
  description: describeExercise(exercise),
  builder: (_) => Gaps(16, [GuideCard(exercise), MuscleCard(exercise)]),
);

/// One drawing. The file is black lines on nothing, which take the colour of text here.
class _Drawing extends StatelessWidget {
  const _Drawing(this.asset, this.name, this.moment);
  final String asset;
  final String name;

  /// `start`, `end` or `hold`.
  final String moment;

  @override
  Widget build(BuildContext context) {
    final caption = t('training.guide.$moment');
    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 256),
      child: Column(
        spacing: 4,
        children: [
          AspectRatio(
            aspectRatio: 1,
            child: Image.asset(asset, color: context.colors.highlighted, semanticLabel: '$name: $caption'),
          ),
          ExcludeSemantics(child: Text(caption, style: context.smallMuted)),
        ],
      ),
    );
  }
}

/// Which muscles an exercise uses and how much: on a drawing of the body, and as a list that says the
/// same in words. There are two degrees, the ones the sets of a week are counted with. Percentages
/// would look more exact, but nobody has measured them for these exercises.
class MuscleCard extends ConsumerWidget {
  const MuscleCard(this.exercise, {super.key});
  final Exercise exercise;

  /// A muscle that helps is paler, yet still clearly coloured.
  static Color _color(BuildContext context, double share, [double of = 1]) => context.colors.strength.withValues(alpha: (share == 1 ? 1 : 0.45) * of);

  /// The rest of a muscle whose parts are drawn over it: there, and clearly behind them.
  static const _rest = 0.3;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final content = ref.watch(contentProvider);
    final muscles = [for (final (:muscle, :share) in musclesAtWork(exercise)) (muscle: muscle, share: share, parts: partsAtWork(exercise, muscle))];
    if (muscles.isEmpty) return const SizedBox.shrink();
    final stretch = exercise.category == ExerciseCategory.stretching;
    return AppCard(
      child: Gaps(16, [
        Heading(t(stretch ? 'training.muscleMap.stretchTitle' : 'training.muscleMap.title')),
        // The list says the same, so the drawing is not read out.
        ExcludeSemantics(
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: 24,
            children: [
              for (final side in const ['front', 'back'])
                SizedBox(
                  width: 128,
                  child: Column(
                    spacing: 4,
                    children: [
                      AspectRatio(
                        aspectRatio: 25 / 44,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            Image.asset('assets/muscles/body-$side.webp', color: context.colors.accented),
                            for (final (:muscle, :share, :parts) in muscles) ...[
                              if (content.muscleSides[muscle]!.contains(side))
                                Image.asset('assets/muscles/${muscle.wire}-$side.webp', color: _color(context, share, parts.isEmpty ? 1 : _rest)),
                              for (final part in parts)
                                if (content.partSides[part]!.contains(side))
                                  Image.asset('assets/muscles/${part.wire}-$side.webp', color: _color(context, share)),
                            ],
                          ],
                        ),
                      ),
                      Text(t('training.muscleMap.$side'), style: context.smallMuted),
                    ],
                  ),
                ),
            ],
          ),
        ),
        for (final (:muscle, :share, :parts) in muscles)
          MergeSemantics(
            child: Gaps(4, [
              Row(
                spacing: 12,
                children: [
                  Expanded(child: Text(muscleName(muscle), style: context.small)),
                  Text(t('training.muscleMap.${share == 1 ? 'main' : (stretch ? 'also' : 'helps')}'), style: context.smallMuted),
                ],
              ),
              if (parts.isNotEmpty) Text(parts.map(partName).join(', '), style: context.smallMuted),
              ExcludeSemantics(child: Bar(share, color: _color(context, share))),
            ]),
          ),
        if (muscles.any((row) => row.parts.isNotEmpty)) Text(t('training.muscleMap.parts'), style: context.smallMuted),
        if (!stretch) ...[
          Text(t('training.muscleMap.note'), style: context.smallMuted),
          Fold(
            t('training.muscleMap.evidence'),
            child: Gaps(8, [
              Text(t('training.muscleMap.evidenceSignal'), style: context.smallMuted),
              Text(t('training.muscleMap.evidenceHalf'), style: context.smallMuted),
              Sources([content.source('vigotsky2018'), content.source('pelland2026'), content.source('remmert2026')]),
            ]),
          ),
        ],
      ]),
    );
  }
}

/// An exercise that has been standing still: what that means here, what can be checked or tried,
/// and how little is known about the most popular way out.
class StallCard extends ConsumerWidget {
  const StallCard(this.stall, {super.key});
  final Stall stall;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final content = ref.watch(contentProvider);
    return AppCard(
      child: Gaps(12, [
        Heading(t('training.stall.title')),
        Text(t('training.stall.body', {'date': dayMonth(stall.since), 'n': stall.sessions}, stall.sessions), style: context.small),
        Bullets([
          for (final idea in const ['recovery', 'step', 'lighter', 'change']) t('training.stall.idea.$idea'),
        ]),
        Fold(
          t('training.stall.evidence'),
          child: Gaps(8, [
            Text(t('training.stall.evidenceBody'), style: context.smallMuted),
            Text(t('training.stall.rule', {'sessions': stallSessions, 'weeks': stallDays ~/ 7}), style: context.smallMuted),
            Sources([content.source('bell2023'), content.source('coleman2024')]),
          ]),
        ),
      ]),
    );
  }
}
