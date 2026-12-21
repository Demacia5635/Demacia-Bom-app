import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import App from './App';
import { installRequestTracking } from '../shared/util/api/slowRequests';
import SlowRequestNotice from '../shared/components/SlowRequestNotice';
import SiteIntro from './layout/SiteIntro';
import { confirmSession } from './auth/auth';
// The "being updated" screen hears every request (util/serverStatus.ts).
import { handleSiteUpdated } from './util/serverStatus';
import { applyLanguage } from '../shared/i18n/language';

// English or Hebrew (right-to-left) on <html>, before the first paint.
applyLanguage();

// Signed in with a team Google account (util/auth.ts): the token goes with every
// request, and the server records who saved from it. Check a stored one on load.
void confirmSession();

// Pages load on first visit (App.tsx). After a new deploy, a tab opened before it
// asks for page files that no longer exist: reload to get the new version.
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault();
  handleSiteUpdated(); // reload once; if that just happened, "The website was just updated"
});

// Show what the user is waiting for when a request takes more than 3 s.
installRequestTracking();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <SlowRequestNotice />
    {/* The opening animation, once per visit (skippable; none with reduce motion). */}
    <SiteIntro />
  </StrictMode>,
)
