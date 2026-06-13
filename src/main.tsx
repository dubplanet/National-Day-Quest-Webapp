import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

// Remove lingering static SEO containers (detail pages) once React has rendered.
function removeStaticFallback() {
  document.querySelectorAll('.static-seo-container').forEach((el) => {
    (el as HTMLElement).style.display = 'none';
  });
}

const root = createRoot(document.getElementById('root')!);
root.render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Run cleanup after the first paint so React content is already visible
requestAnimationFrame(() => {
  requestAnimationFrame(removeStaticFallback);
});
