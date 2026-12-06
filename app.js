// Front-end logic. It only talks to OUR /api/* routes, never to AccuWeather directly,
// so the API key stays secret on the server.

const AQ_REFRESH_MS = 10 * 60 * 1000; // re-check air quality every 10 minutes
const $ = (id) => document.getElementById(id);
let currentLocation = null;
let aqTimer = null;

// ---------- helpers ----------
async function api(path) {
  const res = await fetch(path);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function setStatus(msg, isError = false) {
  const el = $('status');
  el.textContent = msg || '';
  el.hidden = !msg;
  el.classList.toggle('error', isError);
}

// AccuWeather icon numbers (1–44) mapped to emoji, so we need no image files.
function weatherEmoji(n) {
  if ([1, 2, 30].includes(n)) return '☀️';
  if ([3, 4, 5, 6].includes(n)) return '⛅';
  if ([7, 8, 11].includes(n)) return '☁️';
  if ([12, 13, 14, 18, 39, 40].includes(n)) return '🌧️';
  if ([15, 16, 17, 41, 42].includes(n)) return '⛈️';
  if ([19, 20, 21, 22, 23, 24, 25, 26, 29, 43, 44].includes(n)) return '🌨️';
  if (n === 31) return '🥶';
  if (n === 32) return '💨';
  if ([33, 34].includes(n)) return '🌙';
  if ([35, 36, 37, 38].includes(n)) return '☁️';
  return '🌡️';
}

const round = (v) => (v === undefined || v === null ? '–' : Math.round(v));
const hourLabel = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayLabel = (iso) => new Date(iso).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

// US EPA breakpoints in µg/m³ (PM2.5 updated 2024). Used to label PM levels.
const PM_LEVELS = {
  'PM2.5': [[9, 'Good', '#00b050'], [35.4, 'Moderate', '#e6c200'], [55.4, 'Unhealthy for sensitive groups', '#ff7e00'],
            [125.4, 'Unhealthy', '#e00000'], [225.4, 'Very unhealthy', '#8f3f97'], [Infinity, 'Hazardous', '#7e0023']],
  'PM10':  [[54, 'Good', '#00b050'], [154, 'Moderate', '#e6c200'], [254, 'Unhealthy for sensitive groups', '#ff7e00'],
            [354, 'Unhealthy', '#e00000'], [424, 'Very unhealthy', '#8f3f97'], [Infinity, 'Hazardous', '#7e0023']],
};
function pmLevel(type, value) {
  const levels = PM_LEVELS[type];
  const idx = levels.findIndex(([max]) => value <= max);
  const [, label, color] = levels[idx];
  return { label, color, pct: Math.min(100, ((idx + 1) / levels.length) * 100) };
}

// ---------- search ----------
$('search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('search-input').value.trim();
  if (!q) return;
  setStatus('Searching…');
  try {
    const list = await api(`/api/search?q=${encodeURIComponent(q)}`);
    showResults(list);
    setStatus(list.length ? '' : 'No cities found. Try another spelling.');
  } catch (err) {
    setStatus(err.message, true);
  }
});

function showResults(list) {
  const ul = $('results');
  ul.innerHTML = '';
  list.forEach((loc) => {
    const li = document.createElement('li');
    li.textContent = [loc.name, loc.region, loc.country].filter(Boolean).join(', ');
    li.addEventListener('click', () => { ul.hidden = true; loadLocation(loc); });
    ul.appendChild(li);
  });
  ul.hidden = list.length === 0;
}
document.addEventListener('click', (e) => { if (!e.target.closest('.top')) $('results').hidden = true; });

$('locate-btn').addEventListener('click', () => {
  if (!navigator.geolocation) return setStatus('Your browser does not support location.', true);
  setStatus('Finding your location…');
  navigator.geolocation.getCurrentPosition(async (pos) => {
    try {
      const loc = await api(`/api/geo?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`);
      loadLocation(loc);
    } catch (err) { setStatus(err.message, true); }
  }, () => setStatus('Location permission denied. Search for a city instead.', true));
});

// ---------- load data ----------
async function loadLocation(loc) {
  currentLocation = loc;
  localStorage.setItem('lastLocation', JSON.stringify(loc));
  $('place-name').textContent = [loc.name, loc.region, loc.country].filter(Boolean).join(', ');
  setStatus('Loading weather…');
  $('app').hidden = false;

  // Load weather and air quality independently: one failing should not hide the other.
  loadWeather(loc.key).catch((err) => setStatus(`Weather: ${err.message}`, true));
  loadAirQuality(loc.key);

  clearInterval(aqTimer);
  aqTimer = setInterval(() => loadAirQuality(currentLocation.key), AQ_REFRESH_MS);
}

async function loadWeather(key) {
  const w = await api(`/api/weather?key=${encodeURIComponent(key)}`);
  const c = w.current;
  $('now-icon').textContent = weatherEmoji(c.icon);
  $('now-temp').textContent = `${round(c.tempC)}°C`;
  $('now-text').textContent = c.text || '';
  $('now-facts').innerHTML = `
    <div><dt>Feels like</dt><dd>${round(c.feelsLikeC)}°C</dd></div>
    <div><dt>Humidity</dt><dd>${c.humidity ?? '–'}%</dd></div>
    <div><dt>Wind</dt><dd>${round(c.windKmh)} km/h ${c.windDir || ''}</dd></div>
    <div><dt>UV index</dt><dd>${c.uvIndex ?? '–'} ${c.uvText ? `(${c.uvText})` : ''}</dd></div>`;

  $('hourly').innerHTML = w.hourly.map((h) => `
    <div class="hour">
      <div class="t">${hourLabel(h.time)}</div>
      <div class="i" title="${h.text}">${weatherEmoji(h.icon)}</div>
      <div>${round(h.tempC)}°</div>
      <div class="rain">💧${h.rainChance ?? 0}%</div>
    </div>`).join('');

  $('headline').textContent = w.headline || '';
  $('daily').innerHTML = w.daily.map((d) => `
    <div class="day">
      <span>${dayLabel(d.date)}</span>
      <span class="i">${weatherEmoji(d.dayIcon)}</span>
      <span class="muted">${d.dayText}</span>
      <strong>${round(d.minC)}° / ${round(d.maxC)}°</strong>
    </div>`).join('');
  setStatus('');
}

async function loadAirQuality(key) {
  try {
    const aq = await api(`/api/airquality?key=${encodeURIComponent(key)}`);
    const badge = $('aq-index');
    badge.textContent = round(aq.overallIndex);
    badge.style.background = aq.categoryColor || '#888';
    $('aq-category').textContent = aq.category || 'Unknown';
    $('aq-statement').textContent = aq.hazardStatement || '';
    renderPm('pm25', 'PM2.5', aq.pm25, aq.pollutantsAvailable);
    renderPm('pm10', 'PM10', aq.pm10, aq.pollutantsAvailable);
    $('aq-updated').textContent = `Updated ${new Date().toLocaleTimeString()} · refreshes every 10 min`;
  } catch (err) {
    $('aq-category').textContent = 'Air quality unavailable';
    $('aq-statement').textContent = err.message;
    renderPm('pm25', 'PM2.5', null, false);
    renderPm('pm10', 'PM10', null, false);
  }
}

function renderPm(elId, type, p, available) {
  const el = $(elId);
  if (!p || p.value === undefined || p.value === null) {
    el.innerHTML = `<div class="label">${type}</div><div class="value">–</div>
      <div class="small muted">${available ? 'No reading for this location' : 'Needs AccuWeather premium air-quality access'}</div>`;
    return;
  }
  const lvl = pmLevel(type, p.value);
  el.innerHTML = `
    <div class="label">${type}</div>
    <div><span class="value">${round(p.value)}</span> <span class="unit">${p.unit || 'µg/m³'}</span></div>
    <div class="level" style="color:${lvl.color}">${lvl.label}</div>
    <div class="bar"><span style="width:${lvl.pct}%;background:${lvl.color}"></span></div>`;
}

$('refresh-aq').addEventListener('click', () => currentLocation && loadAirQuality(currentLocation.key));

// Re-open the last city the user looked at.
try {
  const saved = JSON.parse(localStorage.getItem('lastLocation'));
  if (saved && saved.key) loadLocation(saved);
} catch { /* ignore */ }
