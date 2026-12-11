# ADR 0004: Same-origin SPA delivery

Status: accepted. Express optionally serves the built Vite SPA and keeps API routes separate. This avoids cross-origin cookie complexity and lets one free web service demonstrate the synchronous mock flow. Separate frontend hosting remains possible in development via Vite. Browser routes fall back to index.html, whereas missing assets and API routes do not. Production uses HTTPS and Secure cookies; local HTTP is development-only.
