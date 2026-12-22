import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import StandaloneAdminApp from './StandaloneAdminApp';
import './admin.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StandaloneAdminApp />
  </StrictMode>
);
