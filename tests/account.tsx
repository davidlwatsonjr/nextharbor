// Test-only entry; never included in the production build.
import { createRoot } from 'react-dom/client';
import { AccountApp } from '../src/Account';
import '../src/style.css';

createRoot(document.getElementById('root')!).render(<AccountApp />);
