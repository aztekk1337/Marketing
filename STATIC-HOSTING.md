# Host Aztekk Digital on Cloudflare

The files in `static-site/` are ready to serve as-is. They do not use Python, a database, Streamlit or an iframe. Leave the existing Streamlit deployment on `main` if you want to keep it online.

## If aztekkdigital.com is attached to an existing Cloudflare Worker

Open the Worker whose **Settings → Domains & Routes** lists aztekkdigital.com. Deploy `static-site/` to that same Worker rather than creating another one. From the repository root on this branch, after signing in to Cloudflare through Wrangler:

```sh
npx wrangler deploy --assets ./static-site --name YOUR_EXISTING_WORKER_NAME
```

Use the actual Worker name shown in the dashboard, not necessarily the domain. For a Git-connected Worker, select this branch and put that same command in its deploy settings. No build command is necessary. Production deployments replace that Worker’s current code, so verify that it’s the intended Worker before deploying.

## If using Cloudflare Pages instead

Select this Git branch, framework preset **None**, project root repository root, build command `exit 0`, and build output directory `static-site`. Test the resulting `.pages.dev` URL before pointing the domain at Pages. A Direct Upload project can instead take a ZIP containing the contents of `static-site/`; the dashboard does not accept drag-and-drop to a Git-integrated Pages project. Do not change DNS until you know which project should serve the domain.

## Check after deployment

Open the homepage and a demo in both languages. Send one clearly labeled quote from the new domain, verify its reference number against the inbox, and check the Web3Forms domain allowlist if delivery is blocked. No new form provider is required by the conversion. Test the social share card on the actual public URL after deployment.
