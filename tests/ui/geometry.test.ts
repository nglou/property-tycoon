import { describe, expect, it } from 'vitest';
import { depthOf, drawOrder, project, tileOf, VIEW } from '../../src/ui/board/geometry';

const IDS = Array.from({ length: 48 }, (_, id) => id);

describe('board geometry', () => {
  it('places the corners as in the mockup', () => {
    expect(tileOf(0)).toEqual({ x: 0, y: 7 });
    expect(tileOf(8)).toEqual({ x: 1.4, y: 0 });
    expect(tileOf(16)).toEqual({ x: 1.4, y: 1 });
    expect(tileOf(24)).toEqual({ x: 9.8, y: 0 });
    expect(tileOf(32)).toEqual({ x: 8.4, y: 7 });
    expect(tileOf(47)).toEqual({ x: 1.4, y: 6 });
  });

  it('projects as the mockup does', () => {
    expect(project(0, 0)).toEqual({ x: 447, y: 130 });
    expect(project(2, 1, 10)).toEqual({ x: 485, y: 177 });
  });

  it('gives every space its own tile inside the view', () => {
    expect(new Set(IDS.map((id) => JSON.stringify(tileOf(id)))).size).toBe(48);
    for (const id of IDS) {
      const { x, y } = tileOf(id);
      for (const corner of [project(x, y), project(x + 1, y), project(x, y + 1), project(x + 1, y + 1)]) {
        expect(corner.x).toBeGreaterThanOrEqual(0);
        expect(corner.x).toBeLessThanOrEqual(VIEW.width);
        expect(corner.y).toBeGreaterThanOrEqual(0);
        expect(corner.y).toBeLessThanOrEqual(VIEW.height);
      }
    }
  });

  it('puts the two sides of a split next to each other', () => {
    for (const first of [8, 32]) {
      for (let p = 0; p < 8; p++) {
        const a = tileOf(first + p);
        const b = tileOf(first + 8 + p);
        expect(b.x).toBe(a.x);
        expect(Math.abs(a.y - b.y)).toBe(1);
      }
    }
  });

  it('draws far tiles before near ones', () => {
    const order = drawOrder();
    expect([...order].sort((a, b) => a - b)).toEqual(IDS);
    const depths = order.map(depthOf);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    expect(depthOf(0)).toBeGreaterThan(depthOf(7));
  });
});
