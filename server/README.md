# سرور آنلاین قفون

یک Cloudflare Worker با دو Durable Object: `TableObject` (هر میز یکی) و `LobbyObject` (بازی سریع).

روی https://qafoon.aalihosseiny1.workers.dev روشن است. Cloudflare با هر push به شاخه‌ی `main`، از روی `wrangler.jsonc` در ریشه‌ی مخزن، سرور و خود بازی را دوباره منتشر می‌کند.

`worker.js` از روی سورس بازی ساخته شده است (`npm run build:server`). مبدأهای مجاز در `ORIGINS` داخل همان `wrangler.jsonc` است.
