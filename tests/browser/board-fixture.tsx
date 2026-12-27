// A page holding only the board, in the middle of a game, for the browser tests.
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { viewFor } from '../../src/ai/view';
import { give, place, testState } from '../../src/engine/testing';
import type { BuildingId } from '../../src/engine/types';
import { Board } from '../../src/ui/board/board';

declare global {
  interface Window { calls: { select: number[]; point: (number | null)[] } }
}

const state = testState();
const BUILT: [owner: number, spaceId: number, building: BuildingId, level: 1 | 2 | 3][] = [
  [0, 1, 'townhouses', 1], [2, 6, 'cinema', 2], [1, 8, 'apartments', 1], [1, 9, 'condo', 2], [1, 10, 'condo', 3],
  [3, 12, 'park', 1], [2, 16, 'shoppingMall', 3], [2, 18, 'foodCourt', 1], [0, 20, 'cornerShops', 2],
  [3, 26, 'hotel', 3], [3, 33, 'workshop', 1], [0, 35, 'factory', 3], [1, 38, 'warehouse', 2],
  [0, 41, 'smallOffice', 1], [2, 43, 'skyscraper', 3], [3, 46, 'businessPark', 2],
];
for (const [owner, spaceId, building, level] of BUILT) give(state, owner, spaceId, building, level);
for (const [owner, spaceId] of [[0, 2], [1, 3], [2, 25], [3, 31], [0, 22], [1, 44]] as const) give(state, owner, spaceId);
for (const spaceId of [3, 22, 25]) state.holdings[spaceId]!.mortgaged = true;
for (const player of state.players) place(state, player.id, 6);

window.calls = { select: [], point: [] };

function Fixture() {
  const [selected, setSelected] = useState<number | null>(11);
  return (
    <Board view={viewFor(state, 0)} selected={selected} highlights={[13, 21]}
      onSelect={(id) => { window.calls.select.push(id); setSelected(id); }}
      onPoint={(id) => window.calls.point.push(id)} />
  );
}

render(<Fixture />, document.getElementById('app')!);
