import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App.jsx'

// StrictMode intentionally double-invokes effects in development to help
// surface side-effects. We've added a hasRestoredRef guard in App.jsx to
// handle this correctly, so you can safely keep StrictMode enabled.
// If you still see duplicate requests in dev, that is expected StrictMode
// behaviour — it does NOT happen in production builds.
import { StrictMode } from 'react'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
)