# Public documentation site

This directory is a static GitHub Pages site. It does not connect to a Saltcorn
instance or store credentials. Screenshots show only the plugin's documentation
and example schemas.

## Synchronize the agent resources

Run from the repository root whenever `SKILL.md` or `openapi.json` changes:

```sh
node scripts/sync-docs.js
```

Check that the published copies match the source files:

```sh
node scripts/sync-docs.js --check
```

## Preview locally

```sh
python3 -m http.server 4173 --directory docs
```

Open `http://localhost:4173/`. The public Swagger reference loads its UI from
unpkg and has interactive requests disabled. The OpenAPI JSON and skill remain
available as plain files even when the CDN is unavailable.

## GitHub Pages

After committing and pushing the desired changes to GitHub, configure the
repository's **Settings → Pages → Build and deployment** to deploy from the
`main` branch and the `/docs` folder. The repository owner controls that setting.
The expected project URL is:

`https://oscarsanchezsavne.github.io/savne-saltcorn-agent-api/`

The URL is not active until GitHub Pages is configured and deployment succeeds.
Do not add instance URLs, access tokens, credentials, or customer data to the
site or screenshots.
