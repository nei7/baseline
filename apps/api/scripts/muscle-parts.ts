/**
 * Which part of a muscle an exercise of the catalogue loads most, for the muscles that have parts
 * (packages/shared/src/domain/muscles.ts). Told from the English name and the muscles, which between
 * them say the angle and the direction; what they do not say is in EXCEPTIONS.
 *
 * It follows from how the exercise is done: a press on an incline is for the upper chest, a raise to
 * the side for the side of the shoulder. Where the way of doing it does not point to one part (a
 * plank, a clean, a pullover), the exercise has none, and only its muscle is told.
 */
import { type ExerciseCategory, type Muscle, type MusclePart, partsWithin } from '@baseline/shared'

interface Row {
  name: string
  category: ExerciseCategory
  primaryMuscles: Muscle[]
  secondaryMuscles: Muscle[]
}

/** By the English name. They replace all that the rules would say. */
const EXCEPTIONS: Record<string, MusclePart[]> = {
  'Air Bike': ['upper_abs', 'obliques'],
  'Around The Worlds': [],
  // The chest and the shoulders only hold the cable still.
  'Band Pallof Press': ['obliques'],
  'Pallof Press': ['obliques'],
  'Pallof Press With Rotation': ['obliques'],
  'Butt-Ups': [],
  // From pulleys above the head down to the hips.
  'Cable Iron Cross': ['lower_chest'],
  'Chest And Front Of Shoulder Stretch': ['front_delts'],
  // A turn of the arm, for the small muscles under the shoulder.
  'Cuban Press': [],
  'Heavy Bag Thrust': [],
  'Incline Push-Up Depth Jump': ['lower_chest', 'front_delts'],
  'Isometric Wipers': ['mid_chest', 'front_delts'],
  'Seated Front Deltoid': ['front_delts'],
  'Shoulder Stretch': ['rear_delts'],
  'Side Plank Hip Raise': ['obliques'],
  // One dumbbell in both hands, raised in front.
  'Single Dumbbell Raise': ['front_delts', 'upper_traps']
}

function chest({ name }: Row, main: boolean): MusclePart[] {
  if (/pullover|around the worlds|thrust|muscle-up|swimming|throw|depth jump|suspended fallout|spider crawl|turkish|log lift|scapular|battling|sled|tire flip|mountain|wipers/i.test(name)) return []
  if (/push-?ups?/i.test(name)) {
    // The angle of the body is the other way round than on a bench: hands on a box are a decline.
    if (/incline|wall/i.test(name)) return ['lower_chest']
    if (/decline|feet elevated|exercise ball|pike/i.test(name)) return ['upper_chest']
    return ['mid_chest']
  }
  if (/\bdips?\b/i.test(name) || /decline/i.test(name) || name === 'Cable Crossover') return ['lower_chest']
  if (/incline|low cable crossover|neck press|guillotine|landmine|linear jammer|shoulder press/i.test(name)) return ['upper_chest']
  if (main || /press|flye?s?\b|board|skull/i.test(name)) return ['mid_chest']
  return []
}

function shoulders(row: Row, main: boolean): MusclePart[] {
  const { name, primaryMuscles } = row
  if (/rear|reverse fly|reverse machine fly|back flyes|face pull|pull apart|bent over low-pulley side|row to neck/i.test(name)) return ['rear_delts']
  if (/pullover|throw|snatch|clean|swing|turkish|rotation|cuban|y raise|halo|muscle.?up|triceps? ext|extension|slam|carry|backward walk|scapular|wrist|windmill|get-up/i.test(name) && !/press|front raise/i.test(name)) return []
  if (/lateral|laterals|upright|power partials|iron cross|crucifix|scaption|deltoid raise|dumbbell raise$/i.test(name) && !/front/i.test(name)) return /alternating deltoid/i.test(name) ? ['front_delts', 'side_delts'] : ['side_delts']
  if (/side laterals to front/i.test(name)) return ['front_delts', 'side_delts']
  if (main) return /press|jerk|push-?up|handstand|thruster|wall ball|front|raise|car drivers|battling|circus bell/i.test(name) ? ['front_delts'] : []
  // Assisting, it depends on what it assists: a press is helped by the front, a pull by the rear.
  if (primaryMuscles.includes('chest')) return ['front_delts']
  if (primaryMuscles.includes('triceps')) return row.secondaryMuscles.includes('chest') || /\bdips?\b/i.test(name) ? ['front_delts'] : []
  if (primaryMuscles.includes('lats') || primaryMuscles.includes('middle_back')) return /row|pull|chin|climb/i.test(name) ? ['rear_delts'] : []
  return /press|thruster|jerk/i.test(name) ? ['front_delts'] : []
}

function traps({ name }: Row, main: boolean): MusclePart[] {
  if (/y raise|w raise|scapular|wall slides/i.test(name)) return ['lower_traps']
  if (main) return ['upper_traps']
  if (/shrug|upright|clean|snatch|high pull|carry|walk|deadlift|rack pull|stones|sandbag|keg|raise|load|chin to chest/i.test(name)) return ['upper_traps']
  // In rows and in flies for the rear of the shoulder it is the middle of the trapezius, which goes with the middle of the back.
  return []
}

function abdominals({ name }: Row, main: boolean): MusclePart[] {
  const parts: MusclePart[] = []
  if (/oblique|side bend|twist|judo|side jackknife|side bridge|side plank|windmill|wood chop|cable lift|landmine 180|pallof|rotation|cross-body|elbow to knee|heel touch|suitcase|windshield|spell caster|copenhagen|lateral stretch|bent press|air bike|side bends/i.test(name)) parts.push('obliques')
  if (!main) return parts
  if (/leg raise|knee raise|hip raise|reverse crunch|pull-in|bottoms up|butt-ups|leg tucks|scissor|hanging pike|l-sit|tuck crunch|cocoons|jackknife sit|trx pike|dragon flag|gorilla/i.test(name)) parts.push('lower_abs')
  if (/crunch|sit-?up|toe touch|jackknife sit|cocoons|frog sit|otis/i.test(name) && !/reverse crunch|oblique crunch|cross-body/i.test(name)) parts.push('upper_abs')
  return parts
}

const RULES: Partial<Record<Muscle, (row: Row, main: boolean) => MusclePart[]>> = { chest, shoulders, traps, abdominals }

/** The names an exception is written for: each has to be in the catalogue. */
export const EXCEPTION_NAMES = Object.keys(EXCEPTIONS)

export function partsOfExercise(row: Row): MusclePart[] {
  const muscles = [...row.primaryMuscles, ...row.secondaryMuscles]
  const known = EXCEPTIONS[row.name]
  if (known) {
    const kept = partsWithin(known, muscles)
    if (kept.length !== known.length) throw new Error(`${row.name}: an exception names a part of a muscle the exercise does not use`)
    return kept
  }
  // A stretch and an hour of cardio reach the muscle as a whole, unless an exception says otherwise.
  if (row.category === 'cardio') return []
  if (row.category === 'stretching' && !/lateral stretch|torso rotation|wall slides/i.test(row.name)) return []
  return partsWithin(muscles.flatMap((muscle) => RULES[muscle]?.(row, row.primaryMuscles.includes(muscle)) ?? []), muscles)
}
