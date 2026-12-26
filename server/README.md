# سرور آنلاین قفون

یک Cloudflare Worker با دو Durable Object: `TableObject` (هر میز یکی) و `LobbyObject` (بازی سریع).

## وصل کردن به Cloudflare
در داشبورد Cloudflare: Workers & Pages، بعد Create، بعد Import a repository و همین مخزن.
- Project name: `qafoon`
- Root directory: `server`
- Build command: خالی
- Deploy command: `npx wrangler deploy`

آدرسی که می‌دهد (`https://qafoon.<نام شما>.workers.dev`) هنگام ساخت بازی در `VITE_ONLINE` قرار می‌گیرد.

`worker.js` از روی سورس بازی ساخته شده است (`npm run build:server`). مبدأهای مجاز در `ORIGINS` داخل `wrangler.jsonc` است.
