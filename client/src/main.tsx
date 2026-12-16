import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FleetProvider } from './state/fleetStore';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FleetProvider>
      <App />
    </FleetProvider>
  </StrictMode>,
);
