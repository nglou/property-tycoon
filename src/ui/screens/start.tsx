import { useState } from 'preact/hooks';
import { decodeSetup, type GameLength, type GameSetup } from '../../engine/setup';
import { freshSeed } from '../seed';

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

export function StartScreen({ onStart }: { onStart(setup: GameSetup): void }) {
  const [form, setForm] = useState<StartForm>({ rivals: 3, length: 'medium', code: '' });
  const [badCode, setBadCode] = useState(false);

  const submit = (event: Event) => {
    event.preventDefault();
    const setup = setupFrom(form, freshSeed());
    if (setup) onStart(setup);
    else setBadCode(true);
  };

  return (
    <main class="start">
      <h1>Property Tycoon</h1>
      <form onSubmit={submit}>
        <fieldset>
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
        <button type="submit">Start game</button>
      </form>
    </main>
  );
}
