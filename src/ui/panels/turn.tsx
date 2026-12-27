/** The decision the game is waiting for, or whose move it is. */
import { actorOf } from '../../engine/game';
import type { GameState } from '../../engine/types';
import { type Act, Choice } from './action-button';
import { AuctionPanel } from './auction';
import { BuyPanel } from './buy';
import { DebtPanel } from './debt';
import { OfferPanel } from './offer';
import { SideChoice } from './side-choice';

export interface TurnPanelProps { view: GameState; act: Act; onSelect(id: number): void }

function RollPanel({ view, act }: TurnPanelProps) {
  return (
    <>
      <h2>Your turn.</h2>
      {view.turn.extraRollUsed && <p>You rolled doubles, so roll again.</p>}
      <Choice view={view} act={act} action={{ type: 'roll' }}>Roll dice</Choice>
    </>
  );
}

function ManagePanel({ view, act }: TurnPanelProps) {
  return (
    <>
      <h2>Build, or manage your spaces.</h2>
      <p>Choose one of your spaces to see what you can do with it.</p>
      <Choice view={view} act={act} action={{ type: 'endTurn' }}>End turn</Choice>
    </>
  );
}

function Decision(props: TurnPanelProps) {
  switch (props.view.phase.kind) {
    case 'roll': return <RollPanel {...props} />;
    case 'chooseSide': return <SideChoice {...props} />;
    case 'buy': return <BuyPanel {...props} />;
    case 'auction': return <AuctionPanel {...props} />;
    case 'pay': return <DebtPanel {...props} />;
    case 'trade': return <OfferPanel {...props} />;
    case 'manage': return <ManagePanel {...props} />;
    case 'over': return null;
  }
}

export function TurnPanel(props: TurnPanelProps) {
  const { view } = props;
  const actor = actorOf(view);
  const yours = actor === view.humanSeat;
  // A new key for each decision: its buttons are then new too and ignore a leftover click, and it starts scrolled to the top.
  const decision = [view.round, view.current, view.phase.kind, view.turn.extraRollUsed, view.payments.length].join();
  return (
    <section key={yours ? decision : 'waiting'} class={yours ? 'panel turn yours' : 'panel turn'} aria-label="Turn">
      {yours ? <Decision {...props} /> : actor !== null && <p>{view.players[actor]!.name}'s move.</p>}
    </section>
  );
}
