import '../fonts.css';
import './camp.css';
import { api } from '../api.ts';
import { CampApp } from './app.ts';

void new CampApp(document.querySelector<HTMLDivElement>('#app')!, api).start();
