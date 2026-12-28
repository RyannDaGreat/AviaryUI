import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

const target = document.getElementById('app');
try {
  mount(App, { target });
} catch (e) {
  console.error(e);
  target.innerHTML =
    '<div style="font:16px system-ui;padding:24px;max-width:560px;margin:40px auto"><h2>Penguin Store could not start</h2><p>' +
    String((e && e.message) || e).replace(/</g, '&lt;') +
    '</p><p>Try reloading. If this keeps happening, clear this site’s storage for this address.</p></div>';
}
