import '@fontsource-variable/recursive';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

// The first words already stand in the page: they are there before anything else is.
const target = document.getElementById('app')!;
target.replaceChildren();
mount(App, { target });

// For tests and for visits from other machines.
if (import.meta.env.DEV || new URLSearchParams(location.search).has('diag')) import('./story/story.svelte').then(({ story, ui }) => Object.assign(window, { story, ui }));
