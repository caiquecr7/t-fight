import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { carregarPool } from './online/pool';
import { Root } from './Root';
import './styles/app.css';
import './styles/online.css';
import './styles/balance.css';
import './styles/photo.css';
import { PhotoViewer } from './ui/photo';

// Já na entrada, para as fotos trocadas no painel valerem em qualquer tela.
void carregarPool();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
    <PhotoViewer />
  </StrictMode>,
);
