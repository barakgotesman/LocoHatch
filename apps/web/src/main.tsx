import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GAME_NAME } from '@loco/shared';
import './index.css';

/** Placeholder shell; replaced by the router in M1. */
function App() {
  return <div className="grid h-full place-items-center text-2xl">{GAME_NAME}</div>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
