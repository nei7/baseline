/**
 * From which side of the body each muscle is seen. Every side of it is a layer over the drawing of the
 * whole body: apps/web/public/muscles/<muscle>-<side>.webp over body-<side>.webp, made by
 * apps/web/scripts/build-muscle-map.mjs.
 */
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
