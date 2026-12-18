import { createRoot } from 'react-dom/client';
import { App } from './App';
import './style.css';

const root = createRoot(document.getElementById('root')!);
if (location.hostname === 'nextharbor.davidlwatsonjr.com') {
  void import('./Account').then(({ AccountApp }) => root.render(<AccountApp />), () => root.render(<App />));
} else {
  root.render(<App />);
}

if (import.meta.env.PROD && location.protocol !== 'file:' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), { updateViaCache: 'none' }).catch(error =>
      console.warn('Offline setup failed', error));
  });
}
