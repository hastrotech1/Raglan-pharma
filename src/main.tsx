import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/src/App';
import '@/src/index.css';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
