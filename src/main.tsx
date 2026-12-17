import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { carregarPool } from './features/characters/pool';
import { Root } from './app/Root';
import './styles/app.css';
import './features/room/ui/online.css';
import './ui/photo.css';
import { PhotoViewer } from './ui/photo';

// Depois de um redeploy, uma aba aberta antes pede arquivos que não existem mais: recarrega (uma vez) e segue.
window.addEventListener('vite:preloadError', (e) => {
  const ultima = Number(sessionStorage.getItem('tfight:recarregou') ?? 0);
  if (Date.now() - ultima < 30_000) return;
  sessionStorage.setItem('tfight:recarregou', String(Date.now()));
  e.preventDefault();
  window.location.reload();
});

// Já na entrada, para as fotos trocadas no painel valerem em qualquer tela.
void carregarPool();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
    <PhotoViewer />
  </StrictMode>,
);
