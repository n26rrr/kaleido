import '@fontsource-variable/google-sans-flex';
import './styles/tokens.css';
import './styles/themes.css';
import './styles/global.css';
import { mount } from 'svelte';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
