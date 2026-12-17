import { createApp } from 'vue';
import { createPinia } from 'pinia';
import './style.css';
import Options from './Options.vue';

createApp(Options).use(createPinia()).mount('#app');
