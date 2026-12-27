/** The tilted board: the ground, a tile for every space, and what stands on them. */
import { useRef, useState } from 'preact/hooks';
import { BUILDINGS } from '../../engine/buildings';
import { spaceInfo, type SpaceInfo } from '../../engine/query';
import type { GameState } from '../../engine/types';
import { money, playerColour, ZONE_COLOURS, ZONE_NAMES } from '../theme';
import { drawOrder, project, tileOf, VIEW } from './geometry';
import { Pawns } from './pawns';
import { points, Solids } from './solids';

export interface BoardProps {
  view: GameState;
  selected: number | null;
  highlights: number[];
  onSelect(id: number): void;
  onPoint(id: number | null): void;
}

const BLOCK_HEIGHTS = [13, 27, 48];
// How the spaces without a zone look.
const PLAIN = {
  go: { fill: '#fff', mark: 'GO' },
  station: { fill: '#d9d9d9', mark: 'T' },
  event: { fill: '#fff7d1', mark: '?' },
};

/** The part of the tile at `id` that lies between the given fractions of its width and depth. */
function patch(id: number, x0: number, y0: number, x1: number, y1: number): string {
  const { x, y } = tileOf(id);
  return points([[x + x0, y + y0], [x + x1, y + y0], [x + x1, y + y1], [x + x0, y + y1]]);
}
const face = (id: number): string => patch(id, 0.04, 0.04, 0.96, 0.96);

function middle(id: number): { x: number; y: number } {
  const { x, y } = tileOf(id);
  return project(x + 0.5, y + 0.5);
}

/** A space in one line: its name, zone, owner and building. */
export function labelOf(view: GameState, info: SpaceInfo): string {
  if (info.kind === 'go' || info.kind === 'event') return info.name;
  const { name, zone, owner, price, mortgaged, building } = info;
  return [
    name,
    zone && ZONE_NAMES[zone],
    owner === null ? `for sale at ${money(price)}` : `owned by ${owner === view.humanSeat ? 'you' : view.players[owner]!.name}`,
    mortgaged && 'mortgaged',
    building && `${building.name} level ${building.level}`,
  ].filter(Boolean).join(', ');
}

interface TileProps {
  view: GameState; info: SpaceInfo;
  onSelect(id: number): void;
  onHover(id: number | null): void;
  onFocus(id: number | null, byKeyboard: boolean): void;
}

function Tile({ view, info, onSelect, onHover, onFocus }: TileProps) {
  const { id, kind, zone, owner, mortgaged } = info;
  const colours = zone === null ? null : ZONE_COLOURS[zone];
  const plain = kind === 'lot' ? null : PLAIN[kind];
  const centre = middle(id);
  return (
    <g class="tile" role="button" tabindex={0} aria-label={labelOf(view, info)} data-space={id}
      onClick={() => onSelect(id)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect(id);
      }}
      onPointerEnter={() => onHover(id)} onPointerLeave={() => onHover(null)}
      onFocus={(event) => onFocus(id, event.currentTarget.matches(':focus-visible'))} onBlur={() => onFocus(null, false)}>
      <polygon class="face" points={face(id)} fill={colours?.fill ?? plain?.fill}
        stroke={colours?.edge ?? '#8d877a'} />
      {mortgaged && <polygon class="hatch" points={face(id)} fill="url(#mortgage-hatch)" />}
      {owner !== null && (
        <polygon class="owner" points={patch(id, 0.06, 0.8, 0.94, 0.94)} fill={playerColour(view.players[owner]!)} />
      )}
      {plain && <text x={centre.x} y={centre.y + 5} font-size="14" font-weight="700" text-anchor="middle">{plain.mark}</text>}
    </g>
  );
}

function Ground() {
  const area = (x0: number, y0: number, x1: number, y1: number) => points([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  return (
    <g>
      <rect width={VIEW.width} height={VIEW.height} fill="#cfe3ee" />
      <polygon points={area(-0.35, -0.35, 11.15, 8.35)} fill="#9db894" />
      <polygon points={area(1.6, 2.2, 9.2, 5.8)} fill="#84ad78" />
      {Array.from({ length: 12 }, (_, k) => {
        const { x, y } = project(2.1 + (k % 6) * 1.25, k < 6 ? 2.9 : 5, 9);
        return <circle cx={x} cy={y} r="8" fill="#4f8048" />;
      })}
    </g>
  );
}

export function Board({ view, selected, highlights, onSelect, onPoint }: BoardProps) {
  const spaces = view.board.spaces.map(({ id }) => spaceInfo(view, id));
  const [keyboardFocus, setKeyboardFocus] = useState<number | null>(null);
  // The latest of the two is reported, and the other again once that one goes away.
  const pointed = useRef<{ pointer: number | null; focus: number | null }>({ pointer: null, focus: null });
  const hover = (id: number | null) => {
    pointed.current.pointer = id;
    onPoint(id ?? pointed.current.focus);
  };
  const focus = (id: number | null, byKeyboard: boolean) => {
    pointed.current.focus = id;
    setKeyboardFocus(byKeyboard ? id : null);
    onPoint(id ?? pointed.current.pointer);
  };
  return (
    // Kept to the left, which leaves the room at the right for the panels.
    <svg class="board" viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} preserveAspectRatio="xMinYMid meet" role="group" aria-label="Board">
      <defs>
        <pattern id="mortgage-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="7" fill="#26241f" fill-opacity="0.45" />
        </pattern>
      </defs>
      <Ground />
      {/* In lap order, which is also the order Tab goes through them. */}
      {spaces.map((info) => <Tile key={info.id} view={view} info={info} onSelect={onSelect} onHover={hover} onFocus={focus} />)}
      {/* Above every tile, so that a nearer tile cannot cover part of an outline. */}
      <g class="outlines">
        {selected !== null && <polygon class="outline selected" points={face(selected)} />}
        {highlights.map((id) => <polygon key={id} class="outline highlight" points={face(id)} />)}
        {/* Around the tile rather than on it, so that the other outlines can't hide it. */}
        {keyboardFocus !== null && <polygon class="outline focus" points={patch(keyboardFocus, -0.08, -0.08, 1.08, 1.08)} />}
      </g>
      {/* Far to near, so that nearer things cover farther ones. */}
      <g class="standing">
        {drawOrder().map((id) => {
          const { building } = spaces[id]!;
          const players = view.players.filter((player) => !player.bankrupt && player.position === id);
          return (
            <g key={id}>
              {building && (
                <Solids at={tileOf(id)} solids={[{
                  kind: 'box', x: 0.24, y: 0.2, w: 0.52, d: 0.5, z: 0,
                  h: BLOCK_HEIGHTS[building.level - 1]!, colour: ZONE_COLOURS[BUILDINGS[building.id].zone].bld,
                }]} />
              )}
              <Pawns at={middle(id)} players={players} />
            </g>
          );
        })}
      </g>
    </svg>
  );
}
