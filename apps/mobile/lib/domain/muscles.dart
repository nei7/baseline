/// How the muscles are laid out for a person: groups, the muscles in them, and the parts of the large
/// ones that different exercises load more. The same as packages/shared/src/domain/muscles.ts, which
/// says what a part means: the muscles stay what everything is counted by.
library;

import '../api/schema.g.dart';

const _parts = {
  Muscle.chest: [MusclePart.upperChest, MusclePart.midChest, MusclePart.lowerChest],
  Muscle.shoulders: [MusclePart.frontDelts, MusclePart.sideDelts, MusclePart.rearDelts],
  Muscle.traps: [MusclePart.upperTraps, MusclePart.lowerTraps],
  Muscle.abdominals: [MusclePart.upperAbs, MusclePart.lowerAbs, MusclePart.obliques],
};

/// Head to toe. A group of one muscle has the name of the muscle.
const muscleGroups = {
  'chest': [Muscle.chest],
  'back': [Muscle.lats, Muscle.middleBack, Muscle.traps, Muscle.lowerBack],
  'shoulders': [Muscle.shoulders],
  'arms': [Muscle.biceps, Muscle.triceps, Muscle.forearms],
  'abdominals': [Muscle.abdominals],
  'legs': [Muscle.quadriceps, Muscle.hamstrings, Muscle.glutes, Muscle.abductors, Muscle.adductors, Muscle.calves],
  'neck': [Muscle.neck],
};

/// Anything exercises can be looked for by, as it is written: a group, a muscle or a part of one. The
/// names never meet, but for a group of one muscle, which is the same place as the muscle.
extension type const MusclePlace(String wire) {
  MusclePlace.muscle(Muscle muscle) : this(muscle.wire);
  MusclePlace.part(MusclePart part) : this(part.wire);
}

/// The parts of a muscle, from the top; none for a muscle that is not divided.
List<MusclePart> partsOfMuscle(Muscle muscle) => _parts[muscle] ?? const [];

/// Every place in the order of a list, each with how deep it stands in it.
final musclePlaces = <({MusclePlace place, int depth})>[
  for (final MapEntry(key: group, value: muscles) in muscleGroups.entries) ...[
    if (muscles.length > 1) (place: MusclePlace(group), depth: 0),
    for (final muscle in muscles) ...[
      (place: MusclePlace.muscle(muscle), depth: muscles.length > 1 ? 1 : 0),
      for (final part in partsOfMuscle(muscle)) (place: MusclePlace.part(part), depth: muscles.length > 1 ? 2 : 1),
    ],
  ],
];

/// Whether the exercise is for this place: a muscle that only assists does not make it one.
bool isForPlace(Exercise exercise, MusclePlace place) {
  final main = exercise.primaryMuscles;
  if (muscleGroups[place.wire] case final group?) return main.any(group.contains);
  return main.any((muscle) => muscle.wire == place.wire || partsAtWork(exercise, muscle).any((part) => part.wire == place.wire));
}

/// The parts of one of its muscles that an exercise loads most, from the top; none when nobody said.
List<MusclePart> partsAtWork(Exercise exercise, Muscle muscle) => [
  for (final part in partsOfMuscle(muscle))
    if (exercise.muscleParts?.contains(part) ?? false) part,
];

/// The given parts without those of muscles that are not among these, each once and in one order.
List<MusclePart> partsWithin(Iterable<MusclePart> parts, Iterable<Muscle> muscles) => [
  for (final part in MusclePart.values)
    if (parts.contains(part) && muscles.any((muscle) => partsOfMuscle(muscle).contains(part))) part,
];

/// What an exercise is for: the parts of its first muscle it loads most, or the muscle.
List<MusclePlace> mainPlaces(Exercise exercise) {
  final muscle = exercise.primaryMuscles.firstOrNull ?? Muscle.chest;
  final parts = partsAtWork(exercise, muscle);
  return parts.isEmpty ? [MusclePlace.muscle(muscle)] : [...parts.map(MusclePlace.part)];
}
