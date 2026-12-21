import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Gently bootstrap & pre-seed the persistent local squad database after initial paint
// so the title screen opens immediately without firing a large module burst at boot.
const scheduleIdleDbBootstrap = () => {
  const runBootstrap = () => {
    void import('./data/football/offlineDb').then(
      ({ initializeOfflineDatabase, preseedAllLeaguesToLocalDb }) => {
        void initializeOfflineDatabase().then((meta) => {
          if (meta.persistedLeagues.length < meta.leagueCount) {
            window.setTimeout(() => {
              void preseedAllLeaguesToLocalDb();
            }, 900);
          }
        });
      }
    );
  };

  if (typeof window !== 'undefined') {
    window.setTimeout(runBootstrap, 1600);
  }
};

scheduleIdleDbBootstrap();

// Register offline-first Service Worker silently in production builds
if (import.meta.env.PROD) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Offline / restricted environment — bundled local database still works cleanly
      },
    });
  } catch {
    // Ignore SW registration failures in non-SW environments
  }
}

createRoot(document.getElementById('root')!).render(<App />);
