import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/requisition-index.css'
import './styles/requisition-discover.css'
import './styles/requisition-digest.css'
import './styles/requisition-company-directory.css'
import './styles/workflows.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
