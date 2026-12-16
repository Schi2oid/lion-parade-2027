import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './standalone.css';
import './backdrop.css';
import { BackdropApp } from './BackdropApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BackdropApp />
  </StrictMode>,
);
