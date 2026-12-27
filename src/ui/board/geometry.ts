/** Where each space sits on the tilted board, in the mockup's units. */
import { segmentOf } from '../../engine/board';

export const VIEW = { width: 1000, height: 530 };

const ORIGIN = { x: 447, y: 130 };
const TILE = { halfWidth: 38, halfDepth: 19 };
const ROAD_GAP = 0.4;

/** The far corner of a space's tile on the grid, one tile to the unit, with gaps beside the two roads. */
export function tileOf(id: number): { x: number; y: number } {
  const { segment, side, pos } = segmentOf(id);
  const { x, y } = {
    road1: { x: 0, y: 7 - pos },
    split1: { x: pos + 1, y: side === 'A' ? 0 : 1 },
    road2: { x: 9, y: pos },
    split2: { x: 8 - pos, y: side === 'A' ? 7 : 6 },
  }[segment];
  // Added in one step so that the far road lands on exactly 9.8.
  return { x: x + (x > 8 ? 2 * ROAD_GAP : x > 0 ? ROAD_GAP : 0), y };
}

/** A point of the grid, `z` units above the ground, as a point of the view box. */
export function project(x: number, y: number, z = 0): { x: number; y: number } {
  return { x: ORIGIN.x + (x - y) * TILE.halfWidth, y: ORIGIN.y + (x + y) * TILE.halfDepth - z };
}

/** Larger is nearer the viewer. */
export function depthOf(id: number): number {
  const { x, y } = tileOf(id);
  return x + y;
}

export function drawOrder(): number[] {
  return Array.from({ length: 48 }, (_, id) => id).sort((a, b) => depthOf(a) - depthOf(b));
}
