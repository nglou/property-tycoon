/** Everything about one space, and what its owner can do with it. */
import { buildOptions, eventInfo, moneyOptions, spaceInfo, type SpaceInfo } from '../../engine/query';
import { TUNING } from '../../engine/tuning';
import type { GameState } from '../../engine/types';
import { money, ZONE_NAMES } from '../theme';
import { type Act, Choice } from './action-button';
import { MoneyChoice } from './money-choice';

export function zoneText({ kind, zone }: SpaceInfo): string {
  return zone === null ? (kind === 'station' ? 'Station' : 'City') : ZONE_NAMES[zone];
}

/** What landing there costs, or what each number of stations would charge while nobody owns this one. */
export function rentText({ charge, owner, stationRents }: SpaceInfo): string {
  if (owner !== null || stationRents === null) return money(charge);
  const amounts = stationRents.map(money);
  return `${amounts.slice(0, -1).join(', ')} or ${amounts.at(-1)}, for one to four owned`;
}

/** How a lot's rent comes about, one reason to a line. */
function rentReasons(view: GameState, { rent, building }: SpaceInfo): string[] {
  if (rent === null) return [];
  const { base, factor, modifiers, eventMult } = rent;
  return [
    `Base rent ${money(base)}`,
    ...(building ? [`×${factor} ${building.name} level ${building.level}`] : factor !== 1 ? [`×${factor} whole district owned`] : []),
    ...modifiers.map(({ source, pct }) => `${pct > 0 ? '+' : '−'}${Math.round(Math.abs(pct) * 100)}% ${source}`),
    ...(eventMult !== 1 ? [`×${eventMult} ${eventInfo(view)!.name}`] : []),
  ];
}

function Details({ view, info }: { view: GameState; info: SpaceInfo }) {
  const { district, owner, price, mortgaged, building } = info;
  return (
    <>
      <dl>
        <dt>Zone</dt><dd>{zoneText(info)}</dd>
        {district && <><dt>District</dt><dd>{district.name}</dd></>}
        <dt>Owner</dt>
        <dd>{owner === null ? `For sale at ${money(price)}` : view.players[owner]!.name}</dd>
        {building && <><dt>Building</dt><dd>{building.name} level {building.level}</dd></>}
        <dt>Rent</dt><dd>{rentText(info)}</dd>
      </dl>
      {mortgaged
        ? <p>Mortgaged, so it charges no rent.</p>
        : <ul class="reasons">{rentReasons(view, info).map((reason, i) => <li key={i}>{reason}</li>)}</ul>}
    </>
  );
}

/** What the building does. It comes after the buttons, which have to be in view in a small window. */
function Effects({ info: { building, income, fee } }: { info: SpaceInfo }) {
  return (
    <>
      {building && <p>{building.description}</p>}
      {income > 0 && <p>Earns its owner {money(income)} a turn.</p>}
      {fee > 0 && <p>Takes {money(fee)} from each rival who passes.</p>}
    </>
  );
}

function Management({ view, spaceId, act }: { view: GameState; spaceId: number; act: Act }) {
  const human = view.humanSeat!;
  const moneyChoices = moneyOptions(view, human, spaceId);
  const buildChoices = buildOptions(view, human, spaceId);
  const refusals = new Set([...moneyChoices, ...buildChoices].map(({ refusal }) => refusal));
  const shared = refusals.size === 1 ? [...refusals][0]! : null;
  // Refusals that hold for every building are given once above the list, not beside each.
  const buildRefusals = new Set(buildChoices.map(({ refusal }) => refusal));
  const noBuilding = buildRefusals.size === 1 ? [...buildRefusals][0]! : null;
  return (
    <>
      {shared !== null && <p class="refusal">{shared}</p>}
      {/* Above the buildings, which come and go with each sale, so that the button stays under the pointer. */}
      {moneyChoices.map((option) => (
        <MoneyChoice key={option.action.type} view={view} act={act} option={option} quiet={shared !== null} />
      ))}
      {buildChoices.length > 0 && <h3>{view.holdings[spaceId]!.building === null ? 'Build' : 'Add a level'}</h3>}
      {shared === null && noBuilding !== null && <p class="refusal">{noBuilding}</p>}
      {buildChoices.map(({ building, name, description, level, cost }) => (
        <div key={`${building}-${level}`} class="build">
          <Choice view={view} act={act} action={{ type: 'build', spaceId, building }} minor quiet={noBuilding !== null}>
            {name}{level > 1 && ` level ${level}`} {money(cost)}
          </Choice>
          {level === 1 && <p class="hint">{description}</p>}
        </div>
      ))}
    </>
  );
}

export function SpaceCard({ view, spaceId, act }: { view: GameState; spaceId: number; act: Act }) {
  const info = spaceInfo(view, spaceId);
  return (
    <section class="panel card" aria-label="Space details">
      <h2>{info.name}</h2>
      {info.kind === 'go' && <p>Collect {money(TUNING.goReward)} each time you pass or land here.</p>}
      {info.kind === 'event' && <p>Landing here draws a city event that affects everyone.</p>}
      {(info.kind === 'lot' || info.kind === 'station') && <Details view={view} info={info} />}
      <Management view={view} spaceId={spaceId} act={act} />
      <Effects info={info} />
    </section>
  );
}
