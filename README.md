# inventory-pos-frontend

SelectCode POS web app (Next.js 16). Deploy from this repo on Vercel.

Required env:

- `API_PROXY_TARGET` — public Railway API origin (no trailing slash)
- `NEXT_PUBLIC_ROOT_DOMAIN` — your Vercel production hostname (e.g. `your-project.vercel.app`)

## URLs on Vercel (no custom domain)

Wildcard subdomains such as `admin.*.vercel.app` are not available. The app uses **path-based** routes on `*.vercel.app`:

| Purpose | URL |
|--------|-----|
| Landing | `https://<project>.vercel.app/` |
| **Platform admin login** | `https://<project>.vercel.app/login` |
| Platform console | `https://<project>.vercel.app/platform` |
| Shop app | `https://<project>.vercel.app/s/<shop-code>/…` |