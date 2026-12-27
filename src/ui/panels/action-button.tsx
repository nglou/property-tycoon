/** The buttons that change the game. */
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { refusal } from '../../engine/refusals';
import type { Action, GameState } from '../../engine/types';

export type Act = (a: Action) => void;

/** Long enough to swallow the second half of a double-click on the button that was here before. */
const IGNORE_MS = 300;

export function ActionButton({ onClick, disabled, children }: { onClick(): void; disabled?: boolean; children: ComponentChildren }) {
  const appearedAt = useRef(performance.now());
  return (
    <button type="button" disabled={disabled}
      onClick={() => { if (performance.now() - appearedAt.current >= IGNORE_MS) onClick(); }}>
      {children}
    </button>
  );
}

interface ChoiceProps {
  view: GameState; act: Act; action: Action;
  minor?: boolean;                // not the main thing to do here
  quiet?: boolean;                // the reason for a refusal is shown elsewhere
  children: ComponentChildren;
}

/** An action the human can take, or the reason why not. */
export function Choice({ view, act, action, minor, quiet, children }: ChoiceProps) {
  const refused = refusal(view, view.humanSeat!, action);
  return (
    <div class={minor ? 'choice minor' : 'choice'}>
      <ActionButton disabled={refused !== null} onClick={() => act(action)}>{children}</ActionButton>
      {refused !== null && !quiet && <span class="refusal">{refused}</span>}
    </div>
  );
}
