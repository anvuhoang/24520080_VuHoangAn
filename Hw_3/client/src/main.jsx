import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { readClientConfig } from './lib/config.js';
import { createServices } from './lib/services.js';
import './index.css';

const { config, missing } = readClientConfig(import.meta.env);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App services={config ? createServices(config) : null} missing={missing} />
  </StrictMode>
);
