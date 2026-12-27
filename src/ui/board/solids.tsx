/** Raised shapes standing on a tile. */
import { project } from './geometry';

/** `x`, `y`, `w` and `d` are in tile units from the tile's far corner; `z` (the base) and `h` are in pixels. */
export type Solid = { kind: 'box'; x: number; y: number; w: number; d: number; z: number; h: number; colour: string };

type Corner = [x: number, y: number, z?: number];

export function points(corners: Corner[]): string {
  return corners.map((corner) => {
    const { x, y } = project(...corner);
    return `${x},${y}`;
  }).join(' ');
}

function shade(colour: string, factor: number): string {
  return '#' + [1, 3, 5]
    .map((i) => Math.min(255, Math.round(parseInt(colour.slice(i, i + 2), 16) * factor)).toString(16).padStart(2, '0'))
    .join('');
}

export function Solids({ at, solids }: { at: { x: number; y: number }; solids: Solid[] }) {
  return (
    <g>
      {solids.map(({ x, y, w, d, z, h, colour }) => {
        const [left, right, far, near, top] = [at.x + x, at.x + x + w, at.y + y, at.y + y + d, z + h];
        return (
          <g data-height={h} data-colour={colour}>
            <polygon points={points([[left, near, z], [right, near, z], [right, near, top], [left, near, top]])} fill={shade(colour, 0.95)} />
            <polygon points={points([[right, far, z], [right, near, z], [right, near, top], [right, far, top]])} fill={shade(colour, 0.72)} />
            <polygon points={points([[left, far, top], [right, far, top], [right, near, top], [left, near, top]])} fill={shade(colour, 1.35)} />
          </g>
        );
      })}
    </g>
  );
}
