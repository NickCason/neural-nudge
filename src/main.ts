import '@fontsource-variable/recursive';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

// A newer version has arrived while the page was opening: go over to it, but never under somebody's hands.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let touched = false;
  for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(e, () => (touched = true), { once: true, passive: true, capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!touched && performance.now() < 20_000) location.reload();
  });
}

// The first words already stand in the page: they are there before anything else is.
const target = document.getElementById('app')!;
target.replaceChildren();
mount(App, { target });

// For tests and for visits from other machines.
if (import.meta.env.DEV || new URLSearchParams(location.search).has('diag')) import('./story/story.svelte').then(({ story, ui }) => Object.assign(window, { story, ui }));
