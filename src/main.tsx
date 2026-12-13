import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { carregarPool } from './features/characters/pool';
import { Root } from './app/Root';
import './styles/app.css';
import './features/room/ui/online.css';
import './ui/photo.css';
import { PhotoViewer } from './ui/photo';

// Já na entrada, para as fotos trocadas no painel valerem em qualquer tela.
void carregarPool();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
    <PhotoViewer />
  </StrictMode>,
);
