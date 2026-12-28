import './fonts.css'
import './app.css'
import './demos/all.js'
import { mount } from 'svelte'
import App from './App.svelte'

mount(App, { target: document.getElementById('app') })
