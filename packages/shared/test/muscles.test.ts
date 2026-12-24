import { describe, expect, it } from 'vitest'
import { MUSCLES, MUSCLE_GROUPS, MUSCLE_PARTS, MUSCLE_PLACES, PARTS_OF_MUSCLES, type MusclePart, isForPlace, partsAtWork, partsWithin, weeklyMuscleSets, weeklyPartSets } from '../src'

const incline = { primaryMuscles: ['chest' as const], secondaryMuscles: ['shoulders' as const, 'triceps' as const], muscleParts: ['upper_chest' as const, 'front_delts' as const] }

describe('the places of the body', () => {
  it('has every muscle in one group, and every part in one muscle', () => {
    expect(Object.values(MUSCLE_GROUPS).flat().sort()).toEqual([...MUSCLES].sort())
    expect(Object.values(PARTS_OF_MUSCLES).flat()).toEqual([...MUSCLE_PARTS])
  })

  it('names each place once, a group of one muscle as the muscle', () => {
    const places = MUSCLE_PLACES.map(({ place }) => place)
    expect(new Set(places).size).toBe(places.length)
    expect([...places].sort()).toEqual([...new Set([...Object.keys(MUSCLE_GROUPS), ...MUSCLES, ...MUSCLE_PARTS])].sort())
    expect(MUSCLE_PLACES.slice(0, 5)).toEqual([
      { place: 'chest', depth: 0 },
      { place: 'upper_chest', depth: 1 },
      { place: 'mid_chest', depth: 1 },
      { place: 'lower_chest', depth: 1 },
      { place: 'back', depth: 0 }
    ])
    expect(MUSCLE_PLACES.find(({ place }) => place === 'traps')).toEqual({ place: 'traps', depth: 1 })
    expect(MUSCLE_PLACES.find(({ place }) => place === 'upper_traps')).toEqual({ place: 'upper_traps', depth: 2 })
  })

  it('finds an exercise by what it is mainly for, never by what only helps', () => {
    expect((['chest', 'upper_chest', 'lower_chest', 'shoulders', 'front_delts', 'arms', 'triceps'] as const).filter((place) => isForPlace(incline, place))).toEqual(['chest', 'upper_chest'])
    const curl = { primaryMuscles: ['biceps' as const] }
    expect((['arms', 'biceps', 'triceps', 'back'] as const).filter((place) => isForPlace(curl, place))).toEqual(['arms', 'biceps'])
  })
})

describe('the parts of a muscle', () => {
  it('are read per muscle, from the top, and are none when nobody said', () => {
    expect(partsAtWork({ muscleParts: ['lower_chest', 'rear_delts', 'upper_chest'] }, 'chest')).toEqual(['upper_chest', 'lower_chest'])
    expect(partsAtWork(incline, 'triceps')).toEqual([])
    expect(partsAtWork({}, 'chest')).toEqual([])
  })

  it('go away with their muscle', () => {
    const parts: MusclePart[] = ['obliques', 'front_delts', 'upper_chest', 'upper_chest']
    expect(partsWithin(parts, ['shoulders', 'chest'])).toEqual(['upper_chest', 'front_delts'])
    expect(partsWithin(parts, ['calves'])).toEqual([])
  })
})

describe('weeklyPartSets', () => {
  it('counts a set for a part as much as for its muscle', () => {
    const work = [
      { date: '2026-12-14', ...incline, hardSets: 4 },
      // Two parts of one muscle: the set counts for both, and once for the muscle.
      { date: '2026-12-16', primaryMuscles: ['shoulders' as const], secondaryMuscles: [], muscleParts: ['front_delts' as const, 'side_delts' as const], hardSets: 3 },
      // No part, and no hard sets.
      { date: '2026-12-17', primaryMuscles: ['chest' as const], secondaryMuscles: [], hardSets: 2 },
      { date: '2026-12-21', ...incline, hardSets: 0 }
    ]
    const parts = weeklyPartSets(work)
    expect([...parts.keys()]).toEqual(['2026-12-14'])
    expect(parts.get('2026-12-14')).toEqual({ upper_chest: 4, front_delts: 5, side_delts: 3 })
    expect(weeklyMuscleSets(work).get('2026-12-14')).toEqual({ chest: 6, shoulders: 5, triceps: 2 })
  })
})
