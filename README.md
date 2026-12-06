# Weather & Air Quality (AccuWeather)

A small web app that shows:

- **Current weather**, a **12-hour** forecast and a **5-day** forecast
- **Real-time PM2.5 and PM10** readings (auto-refresh every 10 minutes)

Built with plain HTML/CSS/JavaScript plus a few **Vercel serverless functions** (in `/api`) that call the AccuWeather API. The functions keep your API key secret: the browser never sees it.

## Project structure

```
index.html          The page
style.css           Styling (light + dark mode)
app.js              Front-end logic (calls /api/*)
api/
  _lib/accuweather.js  Shared helper: adds the API key, handles errors and caching
  search.js         GET /api/search?q=London        → city search
  geo.js            GET /api/geo?lat=..&lon=..      → city from GPS position
  weather.js        GET /api/weather?key=LOCATIONKEY → current + 12h + 5-day
  airquality.js     GET /api/airquality?key=LOCATIONKEY → AQI, PM2.5, PM10
.env.example        Template for your API key
```

## 1. Get an AccuWeather API key

1. Sign up at <https://developer.accuweather.com>.
2. Create an app and copy its API key.

**Important — plan limits:**

- The free plan has a small daily call limit. Each city view uses about 4 calls, and every air-quality refresh uses 1. The app caches responses on Vercel's CDN to save calls.
- **PM2.5 and PM10 values need AccuWeather's premium air-quality option.** Without it, the app still shows the overall air-quality index and category, and the PM cards say "Needs AccuWeather premium air-quality access". If the air-quality endpoint is not in your plan at all, you'll see the error message from AccuWeather instead.

## 2. Run it locally

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install -g vercel        # one-time
cp .env.example .env.local   # then put your real key in .env.local
vercel dev                   # opens http://localhost:3000
```

The first time, `vercel dev` asks you to log in and link the project. Accept the defaults.

## 3. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/<your-username>/weather-aqi-app.git
git push -u origin main
```

`.env.local` is in `.gitignore`, so your key is never pushed.

## 4. Deploy on Vercel

1. Go to <https://vercel.com/new> and import your GitHub repo.
2. Framework preset: **Other**. Leave build settings empty.
3. Under **Environment Variables**, add `ACCUWEATHER_API_KEY` with your key.
4. Click **Deploy**.

Every push to `main` now redeploys automatically. If you change the env variable later, redeploy for it to take effect.

## Troubleshooting

| Message | Cause |
|---|---|
| `Server is missing ACCUWEATHER_API_KEY` | Env variable not set (or you didn't redeploy after adding it). |
| `401` / "Api Authorization failed" | Wrong API key. |
| `403` / "not authorized" | That endpoint (often air quality) isn't in your AccuWeather plan. |
| `503` / "allowed number of requests has been exceeded" | Daily free-tier limit reached; try again tomorrow. |

If your AccuWeather account uses a different API host, set `ACCUWEATHER_BASE_URL` (default `https://dataservice.accuweather.com`).

## How PM levels are labelled

PM2.5 and PM10 concentrations (µg/m³) are labelled with the US EPA breakpoints (PM2.5 updated in 2024): Good, Moderate, Unhealthy for sensitive groups, Unhealthy, Very unhealthy, Hazardous. Edit `PM_LEVELS` in `app.js` to use another scale.
