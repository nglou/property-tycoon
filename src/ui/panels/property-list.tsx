/** The human's spaces, by district. */
import { moneyOptions, spaceInfo } from '../../engine/query';
import type { GameState } from '../../engine/types';
import type { Act } from './action-button';
import { MoneyChoice } from './money-choice';

/** The groups in lap order of their first space, with the stations as one more group. */
function groupsOf(view: GameState): { name: string; spaceIds: number[] }[] {
  const stations = view.board.spaces.filter(({ kind }) => kind === 'station').map(({ id }) => id);
  return [
    ...view.board.districts.map(({ name, lotIds }) => ({ name, spaceIds: lotIds })),
    { name: 'Stations', spaceIds: stations },
  ];
}

interface SpacesProps {
  view: GameState;
  onSelect(id: number): void;
  raise?: Act;                    // also offers to sell or mortgage each space
}

export function SpacesByDistrict({ view, onSelect, raise }: SpacesProps) {
  const human = view.humanSeat!;
  return (
    <>
      {groupsOf(view).map(({ name, spaceIds }) => {
        const mine = spaceIds.filter((id) => view.holdings[id]!.owner === human);
        return mine.length > 0 && (
          <div key={name} class="group">
            <h3>{name} <span class="hint">{mine.length} of {spaceIds.length}</span></h3>
            <ul>
              {mine.map((id) => {
                const { name: space, building, mortgaged } = spaceInfo(view, id);
                return (
                  <li key={id}>
                    <button type="button" class="link" onClick={() => onSelect(id)}>{space}</button>
                    {building && <span> {building.name} level {building.level}</span>}
                    {mortgaged && <span> Mortgaged</span>}
                    {raise && moneyOptions(view, human, id).filter(({ amount }) => amount > 0)
                      .map((option) => <MoneyChoice key={option.action.type} view={view} act={raise} option={option} />)}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

export function PropertyList({ view, onSelect }: { view: GameState; onSelect(id: number): void }) {
  const none = view.holdings.every(({ owner }) => owner !== view.humanSeat);
  return (
    <section class="panel list" aria-label="Your spaces">
      <h2>Your spaces</h2>
      {none ? <p>You don't own any spaces yet.</p> : <SpacesByDistrict view={view} onSelect={onSelect} />}
    </section>
  );
}
