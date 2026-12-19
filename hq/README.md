# Aztekk Digital HQ on Cloudflare Workers
Private single-owner dashboard at /admin/. Public marketing pages and quote routing are unchanged.
- D1: bind the dedicated aztekk-hq database as DB (already declared in Wrangler), and apply hq/schema.sql.
- No Zero Trust subscription is needed. In Cloudflare Workers > aztekkdigital > Settings > Variables and Secrets, add a **Secret** named HQ_ADMIN_PASSWORD. Generate a unique 32–128 character password using a password manager. Never commit it to GitHub or share it in chat. Dashboard routes return 503 until the secret is configured.
- The Worker requires HTTPS and the production hostname, limits sign-in attempts, keys opaque revocable sessions to the password, and uses HttpOnly Secure SameSite cookies. Password rotation invalidates all earlier sessions.
- Run tests: node --test hq/worker.test.mjs. After activation, test owner sign-in, record creation and logout with sample data before adding real records. This does not import quote submissions or process payments.
