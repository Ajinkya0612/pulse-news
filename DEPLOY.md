# Deploying Pulse News 24/7 (Access from iPhone & Android Anywhere)

Pulse News uses **Node 24's built-in `node:sqlite`**, so you can deploy it with zero external database setup by mounting a small persistent disk at `/app/data`.

---

## Step 1: Push this project to GitHub

From `C:\Users\Pallavi\.gemini\antigravity\scratch\ai-pulse`:

```powershell
# Create a new EMPTY repository on https://github.com/new (e.g. "pulse-news"), then:
git remote add origin https://github.com/<YOUR_USERNAME>/pulse-news.git
git branch -M main
git push -u origin main
```

*(Local `data/` and `.env.local` files are already ignored by `.gitignore`.)*

---

## Step 2: Pick a Cloud Host

### Option A — Railway (Fastest UI, great persistent volumes)
1. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo** → select `pulse-news`.
2. Railway automatically detects the `Dockerfile` and builds it.
3. Open your service → **Volumes** → **Add Volume** → mount path: **`/app/data`**.
4. Open **Variables** and add `DATA_DIR=/app/data` (plus optional `GEMINI_API_KEY`, `DISCORD_WEBHOOK_URL`, etc.).
5. Open **Settings → Networking → Generate Domain** to get your live **`https://...up.railway.app`** URL.

### Option B — Render (One-click Blueprint using `render.yaml`)
1. Go to [dashboard.render.com](https://dashboard.render.com) → **New** → **Blueprint**.
2. Connect your `pulse-news` GitHub repo — Render automatically reads `render.yaml`, builds the `Dockerfile`, attaches a 1 GB persistent disk at `/app/data`, and sets up the `/api/status` health check.
3. *(Note: Persistent disks on Render require a paid Starter plan; if you want a free test run without a disk, remove the `disk:` block in `render.yaml`.)*

### Option C — Fly.io (Near-free in Mumbai `bom` region)
1. Install `flyctl` (`winget install Fly.io.flyctl`) and run `fly auth login`.
2. Update `app = "your-unique-name"` in `fly.toml`.
3. Run:
   ```powershell
   fly launch --copy-config --no-deploy
   fly volumes create pulse_data --size 1 --region bom
   fly deploy
   ```
4. Fly prints your live **`https://your-unique-name.fly.dev`** URL!

---

## Step 3: Install on iPhone (iOS) & Android

Once your live `https://` URL is ready:
1. Open the URL on your phone (**works on 4G/5G/any Wi-Fi, even when your PC is OFF**).
2. **iPhone (Safari):** Tap **Share (`□↑`)** → **Add to Home Screen**.
3. **Android (Chrome):** Tap **`⋮`** → **Install app** / **Add to Home screen**.
4. Tap **Refresh** once on first launch (or wait — Pulse News auto-fetches all 34 live feeds on an empty database!).

Because it runs over **real HTTPS**, full **PWA offline caching** (`sw.js`), **Audio Briefing**, and **Copy/Share** work seamlessly.

---

## Optional: Environment Variables

All of these are optional (Pulse News works 100% free in Smart Local mode without them):

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Upgrades summaries, Daily Digest, and Ask the News to Gemini |
| `OPENAI_API_KEY` | Alternative LLM provider (`gpt-4o-mini`) |
| `DISCORD_WEBHOOK_URL` | Default Discord webhook for digest delivery |
| `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` | Default Telegram bot delivery |
| `RESEND_API_KEY` & `DIGEST_EMAIL_TO` | Email digest delivery via Resend |

---

## Optional: Daily Auto-Ingest / Digest Delivery

If you want the cloud app to refresh feeds or send your morning digest automatically every day, trigger these endpoints from [cron-job.org](https://cron-job.org) (free) or GitHub Actions:
- Every 30 min: `POST https://<your-domain>/api/ingest`
- Daily at 8 AM: `POST https://<your-domain>/api/digest/deliver`
