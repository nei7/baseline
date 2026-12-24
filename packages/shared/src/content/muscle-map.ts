/**
 * From which side of the body each muscle is seen. Every side of it is a layer over the drawing of the
 * whole body, and so is every part of a muscle that has parts: apps/web/public/muscles/<muscle>-<side>.webp over body-<side>.webp, made by
 * apps/web/scripts/build-muscle-map.mjs.
 */
import type { MusclePart } from '../domain/muscles'
import type { Muscle } from '../domain/training'

export const BODY_SIDES = ['front', 'back'] as const
export type BodySide = (typeof BODY_SIDES)[number]

export const MUSCLE_SIDES: Record<Muscle, BodySide[]> = {
  chest: ['front'],
  shoulders: ['front', 'back'],
  triceps: ['front', 'back'],
  lats: ['back'],
  middle_back: ['back'],
  traps: ['front', 'back'],
  biceps: ['front'],
  forearms: ['front', 'back'],
  lower_back: ['back'],
  abdominals: ['front'],
  glutes: ['back'],
  quadriceps: ['front'],
  hamstrings: ['back'],
  adductors: ['front', 'back'],
  abductors: ['back'],
  calves: ['front', 'back'],
  neck: ['front', 'back']
}

export const PART_SIDES: Record<MusclePart, BodySide[]> = {
  upper_chest: ['front'],
  mid_chest: ['front'],
  lower_chest: ['front'],
  front_delts: ['front'],
  side_delts: ['front'],
  rear_delts: ['back'],
  upper_traps: ['front', 'back'],
  lower_traps: ['back'],
  upper_abs: ['front'],
  lower_abs: ['front'],
  obliques: ['front']
}
