import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Root } from './Root';
import './styles/app.css';
import './styles/online.css';
import './styles/balance.css';
import './styles/photo.css';
import { PhotoViewer } from './ui/photo';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
    <PhotoViewer />
  </StrictMode>,
);
