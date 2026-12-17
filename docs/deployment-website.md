# Website deployment

[Convey](https://convey.kks.sh) uses the Cloudflare Pages project `convey` with production branch `main` and default hostname `convey-9pt.pages.dev`. The API, gateway and workers deploy separately.

## GitHub Actions

[The pipeline](../.github/workflows/website.yml) builds the site for pull requests and main. Only main can publish the tested artifact with Wrangler. Cloudflare calls this deployment mode [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/).

Configure the repository under **Settings → Secrets and variables → Actions**.

| Variable | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | Repository variable for the account containing the Pages project |
| `CLOUDFLARE_API_TOKEN` | Repository secret with Cloudflare Pages Edit for this account |

The project has a custom domain, `convey.kks.sh`, with a CNAME targeting `convey-9pt.pages.dev`. Check its status under **Custom domains**. To redeploy, run the Website workflow on main. See [Cloudflare custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/). The deployment token needs no DNS privileges.

## Local checks

From the repository root, use Node 24 and Bun 1.4.5.

```sh
bun install --frozen-lockfile
bun --filter @convey/website build:pages
bun apps/website/check-pages.mjs
```

The export in `apps/website/out/` contains directory indexes for nested docs routes. Fumadocs loads the static index at `/api/search` and searches in the browser. The check verifies that searching for gateway finds the Recipient Gateway page. The static `/healthz` file measures website availability only.

For local development use `bun run dev:website` on port 5174. The existing `bun run build:website` command produces a standalone build for Docker. The legacy Traefik and SSH files are independent of Pages.
