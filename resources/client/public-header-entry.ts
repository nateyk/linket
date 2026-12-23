import './app.css';

// Guide content is server rendered. Hydrate its navigation after the first paint.
let started = false;
function loadHeader() {
  if (started) return;
  started = true;
  void import('@app/public-header');
}

requestAnimationFrame(() => requestAnimationFrame(loadHeader));
// Background tabs may pause animation frames.
setTimeout(loadHeader, 250);
