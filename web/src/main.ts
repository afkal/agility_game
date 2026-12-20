import './fonts.css';
import './ui/style.css';
import { api } from './api.ts';
import { App } from './ui/router.ts';

const root = document.querySelector<HTMLDivElement>('#app')!;

// The outfit studio and the course editor exist only on the development server; the built game drops these branches.
if (import.meta.env.DEV && location.pathname === '/asustestudio') {
  void import('./studio/studio.ts').then(({ startStudio }) => startStudio(root));
} else if (import.meta.env.DEV && location.pathname === '/luukauppa') {
  void import('./studio/shopSheet.ts').then(({ startShopSheet }) => startShopSheet(root));
} else if (import.meta.env.DEV && location.pathname === '/ratastudio') {
  void import('./editor/editor.ts').then(({ startEditor }) => startEditor(root));
} else {
  void new App(root, api).start();
}
