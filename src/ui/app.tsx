/** Moves between the start screen and the game, and keeps the game that can be continued. */
import { useEffect, useErrorBoundary, useRef, useState } from 'preact/hooks';
import { newGame } from '../engine/game';
import type { GameSetup } from '../engine/setup';
import { GameScreen } from './screens/game';
import { StartScreen, type Trouble } from './screens/start';
import { createSession, type Clock, type Session } from './session';
import { loadGame, saveGame, type Loaded, type SaveFile, type Store } from './storage';

// Looked up at each use, since a browser that blocks storage throws at the lookup.
const store: Store = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};

const clock: Clock = {
  now: () => performance.now(), // unaffected by changes to the computer's clock
  after(ms, run) {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

export function App() {
  const [saved, setSaved] = useState<Loaded>(() => loadGame(store));
  const [session, setSession] = useState<Session | null>(null);
  /** The game as last played, which the browser's storage may have refused. */
  const latest = useRef<{ file: SaveFile; saving: boolean } | null>(null);

  const save = (file: SaveFile): boolean => {
    const saving = saveGame(store, file);
    latest.current = { file, saving };
    return saving;
  };

  const [trouble, setTrouble] = useState<Trouble | null>(null);
  /** True from choosing Continue until the game is on screen. */
  const resuming = useRef(false);
  useEffect(() => { if (session) resuming.current = false; }, [session]);

  /** Closes a game that can't be shown. It may still be good, so it is kept, and not replaced without asking. */
  const giveUp = (error: unknown): void => {
    console.error(error);
    session?.stop();
    setSession(null);
    if (latest.current) setSaved({ kind: 'ok', file: latest.current.file });
    // Without a latest game, it was the start screen that couldn't show the save.
    setTrouble(resuming.current || !latest.current ? 'resume' : 'playing');
  };
  useErrorBoundary(giveUp);

  const play = (file: SaveFile, saving: boolean): void => {
    setTrouble(null);
    try {
      setSession(createSession(file, { clock, save, saving }));
    } catch (error) {
      giveUp(error);
    }
  };

  const start = (setup: GameSetup): void => {
    resuming.current = false;
    const file: SaveFile = { format: 1, state: newGame(setup), playedMs: 0 };
    play(file, save(file)); // saved at once, so that a reload can't bring back the game before it
  };

  const leave = (): void => {
    session?.stop();
    setSession(null);
    setSaved({ kind: 'ok', file: latest.current!.file });
  };

  if (session) return <GameScreen session={session} onMenu={leave} onNewGame={leave} />;
  return (
    <StartScreen saved={saved} trouble={trouble} onStart={start}
      onContinue={() => {
        if (saved.kind !== 'ok') return;
        const saving = latest.current?.saving ?? true;
        latest.current = { file: saved.file, saving };
        resuming.current = true;
        play(saved.file, saving);
      }} />
  );
}
