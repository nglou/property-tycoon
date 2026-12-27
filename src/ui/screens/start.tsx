import { useState } from 'preact/hooks';
import { decodeSetup, type GameLength, type GameSetup } from '../../engine/setup';
import { netWorth } from '../../engine/worth';
import { ActionButton } from '../panels/action-button';
import { freshSeed } from '../seed';
import type { Loaded, SaveFile } from '../storage';
import { money } from '../theme';

interface StartForm { rivals: 1 | 2 | 3; length: GameLength; code: string }

const RIVALS = [1, 2, 3] as const;
const LENGTHS: { value: GameLength; label: string; minutes: number }[] = [
  { value: 'short', label: 'Short', minutes: 25 },
  { value: 'medium', label: 'Medium', minutes: 45 },
  { value: 'long', label: 'Long', minutes: 75 },
];

/** A typed code decides everything; without one the form and the seed do. Null if the code can't be read. */
export function setupFrom(form: StartForm, seed: number): GameSetup | null {
  return form.code.trim() === '' ? { seed, rivals: form.rivals, length: form.length } : decodeSetup(form.code);
}

function SavedGame({ file: { state }, onContinue }: { file: SaveFile; onContinue(): void }) {
  const over = state.phase.kind === 'over';
  return (
    <section class="saved" aria-label="Saved game">
      <p>{over ? 'Your last game is over.' : `Round ${state.round}, your net worth ${money(netWorth(state, state.humanSeat!))}`}</p>
      <button type="button" onClick={onContinue}>{over ? 'See the result' : 'Continue'}</button>
    </section>
  );
}

/** What went wrong with the saved game: it wouldn't open, or it broke off while being played. */
export type Trouble = 'resume' | 'playing';

export interface StartScreenProps { saved: Loaded; trouble?: Trouble | null; onStart(setup: GameSetup): void; onContinue(): void }

export function StartScreen({ saved, trouble = null, onStart, onContinue }: StartScreenProps) {
  const [form, setForm] = useState<StartForm>({ rivals: 3, length: 'medium', code: '' });
  const [badCode, setBadCode] = useState(false);
  /** Set while asking whether to replace the game in progress. */
  const [replacing, setReplacing] = useState<GameSetup | null>(null);
  const inProgress = saved.kind === 'ok' && saved.file.state.phase.kind !== 'over' ? saved.file.state : null;

  const submit = (event: Event) => {
    event.preventDefault();
    const setup = setupFrom(form, freshSeed());
    if (!setup) setBadCode(true);
    else if (inProgress) setReplacing(setup);
    else onStart(setup);
  };

  return (
    <main class="start">
      <h1>Property Tycoon</h1>
      {trouble === 'playing' && (
        <p class="error" role="alert">Something went wrong and your game was closed. You can continue it from the last move.</p>
      )}
      {saved.kind === 'ok' && trouble !== 'resume' && <SavedGame file={saved.file} onContinue={onContinue} />}
      {(saved.kind === 'unreadable' || trouble === 'resume') && <p class="error" role="alert">Your saved game couldn't be opened. You can start a new one.</p>}
      <form onSubmit={submit} onInput={() => setReplacing(null)}>
        <fieldset class="row">
          <legend>Rivals</legend>
          {RIVALS.map((n) => (
            <label key={n}>
              <input type="radio" name="rivals" checked={form.rivals === n} onChange={() => setForm({ ...form, rivals: n })} />
              {n === 1 ? '1 rival' : `${n} rivals`}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Game length</legend>
          {LENGTHS.map(({ value, label, minutes }) => (
            <label key={value}>
              <input type="radio" name="length" checked={form.length === value} onChange={() => setForm({ ...form, length: value })} />
              {label} <span class="hint">about {minutes} minutes</span>
            </label>
          ))}
        </fieldset>
        <label class="code">
          Setup code (optional)
          <input
            type="text"
            value={form.code}
            onInput={(event) => {
              setForm({ ...form, code: event.currentTarget.value });
              setBadCode(false);
            }}
          />
        </label>
        {badCode && <p class="error" role="alert">That setup code isn't valid. It looks like M3-00ABCD.</p>}
        {replacing && inProgress ? (
          <div class="replace" role="alert">
            <p>Start a new game? This replaces your game in round {inProgress.round}.</p>
            <div class="pair">
              <ActionButton onClick={() => onStart(replacing)}>Replace it</ActionButton>
              <button type="button" class="plain" onClick={() => setReplacing(null)}>Keep it</button>
            </div>
          </div>
        ) : <button type="submit">Start game</button>}
      </form>
    </main>
  );
}
