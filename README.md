# AI Daily

A daily AI briefing that writes and emails itself. Every morning it searches the web with Claude, picks what the frontier labs in the US and China shipped, adds a "why it matters" and a "try it" link to each item, and sends it in English or Chinese.

**Demo:** https://ai-daily.janezhang555l.workers.dev (landing page and the latest issue). The demo doesn't send email. To get the briefing, deploy your own copy with your own keys.

## What you need

- A Cloudflare account (Workers + D1, free tier is enough)
- An [Anthropic API key](https://console.anthropic.com/) (about $1 a day for one language)
- A [Resend](https://resend.com) API key and a domain verified in Resend

## Deploy

```bash
git clone https://github.com/jo1-yo/ai-daily && cd ai-daily/worker
npm install
npx wrangler login
npx wrangler d1 create tech-daily      # put the database_id into wrangler.toml
npm run db:init:remote
```

In `worker/wrangler.toml`, set `FROM_EMAIL` to an address on your Resend domain and `SITE_URL` / `ALLOWED_ORIGINS` to your Worker URL. Then:

```bash
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put ADMIN_TOKEN    # any long random string, e.g. openssl rand -hex 24
npm run deploy
```

Subscribe yourself (the code arrives by email):

```bash
curl -X POST https://<your-worker>/api/subscribe -H 'Content-Type: application/json' -d '{"email":"you@example.com","lang":"en"}'
curl -X POST https://<your-worker>/api/verify    -H 'Content-Type: application/json' -d '{"email":"you@example.com","code":"123456"}'
```

The cron runs daily at 12:30 UTC and only generates languages that have a verified subscriber. To run one now:

```bash
curl -X POST 'https://<your-worker>/api/admin/generate' -H "Authorization: Bearer $ADMIN_TOKEN"
```

## Customize

- `worker/src/prompt.ts`: sections, sources, tone
- `worker/src/i18n.ts`: languages and UI copy
- `worker/wrangler.toml`: schedule, model, sender

## Run locally

```bash
cd worker
cp .dev.vars.example .dev.vars   # DEV_ECHO_CODE=1 prints codes instead of emailing
npm run db:init:local
npm run dev                      # http://localhost:8787
```

## Stack

Cloudflare Workers + D1, Claude with server-side web search, Resend.

## License

MIT
