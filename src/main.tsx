import React from 'react';
import ReactDOM from 'react-dom/client';
import { ClerkProvider } from '@clerk/react';
import App from './App';
import './styles/portal.css';

declare const process: { env: { CLERK_PUBLISHABLE_KEY?: string } };

const PUBLISHABLE_KEY =
  process.env.CLERK_PUBLISHABLE_KEY ||
  'pk_test_Y29uY3JldGUtaG9ybmV0LTI5MzguY2xlcmsuYWNjb3VudHMuZGV2JA';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ClerkProvider publishableKey={PUBLISHABLE_KEY} afterSignOutUrl="/">
      <App />
    </ClerkProvider>
  </React.StrictMode>
);
