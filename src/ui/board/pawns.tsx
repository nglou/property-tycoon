/** The pawns standing on one tile. */
import type { PlayerState } from '../../engine/types';
import { playerColour } from '../theme';

// Where each pawn stands from the middle of the tile, listed from far to near.
const SPOTS: Record<number, [dx: number, dy: number][]> = {
  1: [[0, 0]],
  2: [[-10, 0], [10, 0]],
  3: [[0, -7], [-14, 3], [14, 3]],
  4: [[0, -8], [-16, 0], [16, 0], [0, 8]],
};

export function Pawns({ at, players }: { at: { x: number; y: number }; players: PlayerState[] }) {
  const scale = players.length === 1 ? 1.4 : 1;
  return (
    <>
      {players.map((player, i) => {
        const [dx, dy] = SPOTS[players.length]![i]!;
        const colour = playerColour(player);
        return (
          <g key={player.id} class="pawn" transform={`translate(${at.x + dx},${at.y - 6 + dy}) scale(${scale})`}
            fill={colour} stroke="#fff" stroke-width="1.5">
            <path d="M-9 10 L9 10 L4 -4 L-4 -4 Z" />
            <circle cy="-9" r="6.5" />
          </g>
        );
      })}
    </>
  );
}
