import { useState } from 'preact/hooks';
import { encodeSetup, type GameSetup } from '../engine/setup';
import { StartScreen } from './screens/start';

export function App() {
  const [setup, setSetup] = useState<GameSetup | null>(null);
  if (!setup) return <StartScreen onStart={setSetup} />;
  // Stands in for the game until there is a game screen.
  return (
    <main class="start">
      <h1>Property Tycoon</h1>
      <p>Setup code: {encodeSetup(setup)}</p>
    </main>
  );
}
