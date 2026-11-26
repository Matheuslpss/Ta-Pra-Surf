/**
 * Builds the Brazilian beach catalog: src/data/praias-brasil.json
 *
 *   npm run build:praias
 *
 * Sources (all open data):
 *  - OpenStreetMap (Overpass): everything tagged natural=beach with a name, in the 17 coastal states
 *  - Wikidata: Brazilian beaches with coordinates (fills gaps in OSM)
 *  - IBGE: municipality polygons → OFFICIAL city and state of each beach (point in polygon)
 *  - OSM coastline (natural=coastline): land is on the LEFT of the line and
 *    sea on the RIGHT. The closest segment tells if it's a sea beach (coast
 *    less than 3 km away) and which way the sea is.
 *
 * Things done so beaches don't get mixed up:
 *  - names cleaned and standardized ("Praia de Ponta Verde" = "Praia da Ponta Verde")
 *  - same name less than 4 km apart = same beach (merged); same name far away = different beaches
 *  - drops lakes, rivers, dams (fresh water) and things that aren't beaches
 *  - drops anything without a coastline within 3 km (river/lake beaches)
 *  - unique id: name + city + state
 *
 * Downloads are cached in scripts/.cache (running it again doesn't download everything).
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const CACHE = path.join(ROOT, 'scripts', '.cache');
const OUT = path.join(ROOT, 'src', 'data', 'praias-brasil.json');
fs.mkdirSync(CACHE, { recursive: true });

const UA = 'ta-pra-surf-build/1.0 (projeto de portfólio)';
const STATES = ['AP', 'PA', 'MA', 'PI', 'CE', 'RN', 'PB', 'PE', 'AL', 'SE', 'BA', 'ES', 'RJ', 'SP', 'PR', 'SC', 'RS'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cached(name, fn) {
  const file = path.join(CACHE, name);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const data = await fn();
  fs.writeFileSync(file, JSON.stringify(data));
  return data;
}

async function getJson(url, opts = {}, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      // IBGE answers 403 to custom User-Agents, so send the default one there
      const ua = url.includes('ibge.gov.br') ? {} : { 'User-Agent': UA };
      const res = await fetch(url, { ...opts, headers: { ...ua, ...(opts.headers ?? {}) } });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url.slice(0, 80)}`);
      return await res.json();
    } catch (err) {
      if (i >= tries) throw err;
      console.warn(`  tentando de novo (${err.message})…`);
      await sleep(5000 * i);
    }
  }
}

// ---------- text ----------

const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** "Praia da Ponta Verde" and "Praia de Ponta Verde" → "ponta verde" */
const keyOf = (name) => norm(name).replace(/^(praia|prainha)( (de|da|do|das|dos|d))? /, '');

const SMALL = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'no', 'na']);
function tidyName(raw) {
  let s = raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  // only fix the case when it came all lower/upper case or with lowercase words in the middle
  s = s
    .split(' ')
    .map((w, i) => {
      const lw = w.toLocaleLowerCase('pt-BR');
      if (i > 0 && SMALL.has(lw)) return lw;
      return w === lw || w === w.toLocaleUpperCase('pt-BR') ? lw.charAt(0).toLocaleUpperCase('pt-BR') + lw.slice(1) : w;
    })
    .join(' ');
  return s;
}

const slug = (s) => norm(s).replace(/ /g, '-');

const FRESHWATER = /\b(lagoa|lago|rio|represa|acude|barragem|cachoeira|riacho|igarape)\b/;
const NOT_BEACH =
  /\b(vegetacao|duna|dunas|restinga|faixa|parque|trilha|area|estacionamento|quiosque|mirante|piscina|campo|quadra|pier)\b/;

// ---------- geo ----------

const toRad = (d) => (d * Math.PI) / 180;
function km(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function inRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inPolygon(lon, lat, geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.some((rings) => inRing(lon, lat, rings[0]) && !rings.slice(1).some((h) => inRing(lon, lat, h)));
}
function distToGeom(p, geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  let best = Infinity;
  for (const rings of polys) for (const [lon, lat] of rings[0]) best = Math.min(best, km(p, { lat, lon }));
  return best;
}

/** Point `dist` km away in direction `deg` (0 = north) */
function offset(p, deg, dist) {
  const dLat = (dist / 111.32) * Math.cos(toRad(deg));
  const dLon = (dist / (111.32 * Math.cos(toRad(p.lat)))) * Math.sin(toRad(deg));
  return { lat: +(p.lat + dLat).toFixed(5), lon: +(p.lon + dLon).toFixed(5) };
}

// ---------- 1. OSM ----------

async function osmState(uf) {
  return cached(`osm-${uf}.json`, async () => {
    const q = `[out:json][timeout:180];
area["ISO3166-2"="BR-${uf}"]->.st;
nwr["natural"="beach"]["name"](area.st);
out center tags;`;
    console.log(`OSM ${uf}…`);
    const j = await getJson('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(q),
    });
    await sleep(3000); // be nice to the public server
    return j.elements.map((e) => ({
      name: e.tags.name,
      lat: e.center?.lat ?? e.lat,
      lon: e.center?.lon ?? e.lon,
      src: `osm:${e.type}/${e.id}`,
    }));
  });
}

// ---------- 2. Wikidata ----------

async function wikidata() {
  return cached('wikidata.json', async () => {
    console.log('Wikidata…');
    const sparql = `SELECT ?item ?label ?coord WHERE {
      ?item wdt:P31/wdt:P279* wd:Q40080; wdt:P17 wd:Q155; wdt:P625 ?coord.
      ?item rdfs:label ?label. FILTER(LANG(?label) = "pt")
    }`;
    const j = await getJson('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparql), {
      headers: { Accept: 'application/sparql-results+json' },
    });
    const seen = new Set();
    return j.results.bindings
      .filter((r) => !seen.has(r.item.value) && seen.add(r.item.value))
      .map((r) => {
        const m = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(r.coord.value);
        return m ? { name: r.label.value, lat: +m[2], lon: +m[1], src: `wd:${r.item.value.split('/').pop()}` } : null;
      })
      .filter(Boolean);
  });
}

// ---------- 3. IBGE ----------

async function ibgeState(uf) {
  return cached(`ibge-${uf}.json`, async () => {
    console.log(`IBGE ${uf}…`);
    const names = await getJson(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`);
    const mesh = await getJson(
      `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${uf}?intrarregiao=municipio&formato=application/vnd.geo%2Bjson&qualidade=intermediaria`,
    );
    const byId = new Map(names.map((m) => [String(m.id), m.nome]));
    return mesh.features.map((f) => ({ name: byId.get(String(f.properties.codarea)), geom: f.geometry }));
  });
}

// ---------- 4. Coastline ----------

async function coastState(uf) {
  return cached(`costa-${uf}.json`, async () => {
    console.log(`costa ${uf}…`);
    const q = `[out:json][timeout:300];
area["ISO3166-2"="BR-${uf}"]->.st;
nwr["natural"="beach"]["name"](area.st)->.b;
way["natural"="coastline"](around.b:3000);
out geom;`;
    const j = await getJson('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(q),
    });
    await sleep(3000);
    // just the points of each segment, in drawing order
    return j.elements
      .filter((e) => e.geometry)
      .map((e) => e.geometry.map((g) => [+g.lat.toFixed(5), +g.lon.toFixed(5)]));
  });
}

/** Coast segments in a 0.1° grid to find the closest one fast */
function indexSegments(ways) {
  const grid = new Map();
  const cell = (lat, lon) => `${Math.floor(lat * 10)},${Math.floor(lon * 10)}`;
  for (const w of ways)
    for (let i = 0; i < w.length - 1; i++) {
      const seg = [w[i], w[i + 1]];
      for (const p of seg) {
        const k = cell(p[0], p[1]);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(seg);
      }
    }
  return { grid, cell };
}

/**
 * Coast around a point: distance to the closest segment (km) and the sea
 * side. The sea side is the AVERAGE of the segments within 1.5 km, weighted
 * by length and closeness: a single segment is misleading near points, rocks
 * or river mouths. Uses a local flat projection (fine for a few km).
 */
function nearestCoast(p, index) {
  let sx = 0;
  let sy = 0;
  const kx = 111.32 * Math.cos(toRad(p.lat));
  const ky = 110.57;
  let best = null;
  const la = Math.floor(p.lat * 10);
  const lo = Math.floor(p.lon * 10);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      for (const [a, b] of index.grid.get(`${la + dy},${lo + dx}`) ?? []) {
        const ax = (a[1] - p.lon) * kx;
        const ay = (a[0] - p.lat) * ky;
        const bx = (b[1] - p.lon) * kx;
        const by = (b[0] - p.lat) * ky;
        const vx = bx - ax;
        const vy = by - ay;
        const len2 = vx * vx + vy * vy || 1e-9;
        const t = Math.max(0, Math.min(1, -(ax * vx + ay * vy) / len2));
        const d = Math.hypot(ax + t * vx, ay + t * vy);
        // segment direction (0 = north); the sea is on the right: +90°
        const bearing = (Math.atan2(vx, vy) * 180) / Math.PI;
        const facing = (bearing + 90 + 360) % 360;
        if (!best || d < best.d) best = { d, facing };
        if (d <= 1.5) {
          const w = Math.sqrt(len2) / (d + 0.2);
          sx += Math.sin(toRad(facing)) * w;
          sy += Math.cos(toRad(facing)) * w;
        }
      }
    }
  if (!best) return null;
  const avg = sx || sy ? ((Math.atan2(sx, sy) * 180) / Math.PI + 360) % 360 : best.facing;
  return { d: best.d, facing: Math.round(avg) };
}

// ---------- build ----------

const raw = [];
for (const uf of STATES) raw.push(...(await osmState(uf)).map((b) => ({ ...b, ufHint: uf })));
raw.push(...(await wikidata()));
console.log(`brutas: ${raw.length}`);

const ibge = {};
for (const uf of STATES) ibge[uf] = await ibgeState(uf);

// bounding box of each municipality: quickly skip the far ones
for (const uf of STATES)
  for (const m of ibge[uf]) {
    const polys = m.geom.type === 'Polygon' ? [m.geom.coordinates] : m.geom.coordinates;
    let [w, so, e, n] = [180, 90, -180, -90];
    for (const rings of polys)
      for (const [lon, lat] of rings[0]) {
        w = Math.min(w, lon);
        e = Math.max(e, lon);
        so = Math.min(so, lat);
        n = Math.max(n, lat);
      }
    m.bbox = [w, so, e, n];
  }
const inBox = (p, bb, pad = 0) =>
  p.lon >= bb[0] - pad && p.lon <= bb[2] + pad && p.lat >= bb[1] - pad && p.lat <= bb[3] + pad;

/**
 * Official city/state: the IBGE polygon that contains the point. If the beach
 * falls a bit outside (sand spit, small island), use the closest
 * municipality up to 8 km away.
 */
function locate(p) {
  const order = p.ufHint ? [p.ufHint, ...STATES.filter((u) => u !== p.ufHint)] : STATES;
  for (const uf of order)
    for (const m of ibge[uf])
      if (inBox(p, m.bbox) && inPolygon(p.lon, p.lat, m.geom)) return { city: m.name, state: uf };
  let best = null;
  for (const uf of order)
    for (const m of ibge[uf]) {
      if (!inBox(p, m.bbox, 0.08)) continue;
      const d = distToGeom(p, m.geom);
      if (d < 8 && (!best || d < best.d)) best = { city: m.name, state: uf, d };
    }
  return best ? { city: best.city, state: best.state } : null;
}

// 1) clean names and drop what isn't a sea beach
const dropped = { agua_doce: 0, nao_praia: 0, sem_nome: 0, fora_do_brasil: 0, interior: 0, sub_area: 0 };
let items = [];
for (const b of raw) {
  if (b.lat == null || b.lon == null) continue;
  const name = tidyName(b.name ?? '');
  const n = norm(name);
  if (!n || n === 'praia' || n === 'prainha' || /^q\d+$/.test(n)) {
    dropped.sem_nome++;
    continue;
  }
  const isPraia = /\b(praia|prainha|beach)\b/.test(n);
  if (FRESHWATER.test(n)) {
    dropped.agua_doce++;
    continue;
  }
  if (!isPraia && NOT_BEACH.test(n)) {
    dropped.nao_praia++;
    continue;
  }
  items.push({ ...b, name, key: keyOf(name), isPraia });
}

// 2) city and state
const located = [];
for (const b of items) {
  const loc = locate(b);
  if (!loc) {
    dropped.fora_do_brasil++;
    continue;
  }
  located.push({ ...b, ...loc });
}
items = located;

// 3) merge duplicates: same name (key) less than 4 km apart
const clusters = [];
for (const b of items) {
  const c = clusters.find((c) => c.key === b.key && km(c, b) < 4);
  if (c) {
    c.members.push(b);
    c.lat = c.members.reduce((a, m) => a + m.lat, 0) / c.members.length;
    c.lon = c.members.reduce((a, m) => a + m.lon, 0) / c.members.length;
  } else clusters.push({ key: b.key, lat: b.lat, lon: b.lon, members: [b] });
}

// 4) a name without "praia" right next to a real beach (< 1 km) is part of it, drop it
const merged = clusters.filter((c) => {
  if (c.members.some((m) => m.isPraia)) return true;
  const inside = clusters.some((o) => o !== c && o.members.some((m) => m.isPraia) && km(o, c) < 1);
  if (inside) dropped.sub_area++;
  return !inside;
});

// 5 and 6) coastal check and sea side: closest coast segment (up to 3 km)
const coastWays = [];
for (const uf of STATES) coastWays.push(...(await coastState(uf)));
const coastIndex = indexSegments(coastWays);
const facing = [];
const coastal = merged.filter((c) => {
  const near = nearestCoast(c, coastIndex);
  if (!near || near.d > 3) {
    dropped.interior++;
    return false;
  }
  facing.push(near.facing);
  return true;
});

const mode = (arr) => {
  const count = new Map();
  for (const v of arr) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
};

// 6b) "Aterro da Praia de Iracema" next to "Praia de Iracema" is part of it, drop it.
//     Same name in the SAME city up to 10 km apart = same beach (merge).
const cityOf = (c) => mode(c.members.map((m) => m.city));
const displayKey = (c) => norm(mode(c.members.map((m) => m.name)));
const keep = coastal.map(() => true);
for (let i = 0; i < coastal.length; i++) {
  for (let j = 0; j < coastal.length; j++) {
    if (i === j || !keep[i] || !keep[j]) continue;
    const a = coastal[i];
    const b = coastal[j];
    const an = displayKey(a);
    const bn = displayKey(b);
    if (an !== bn && an.includes(bn) && /^(praia|prainha) /.test(bn) && km(a, b) < 1.5) {
      keep[i] = false; // "a" contains the name of "b", so it's part of "b"
      dropped.sub_area++;
    } else if (j > i && a.key === b.key && cityOf(a) === cityOf(b) && km(a, b) < 10) {
      a.members.push(...b.members);
      a.lat = a.members.reduce((s, m) => s + m.lat, 0) / a.members.length;
      a.lon = a.members.reduce((s, m) => s + m.lon, 0) / a.members.length;
      keep[j] = false;
      dropped.duplicada_mesma_cidade = (dropped.duplicada_mesma_cidade ?? 0) + 1;
    }
  }
}
const finalClusters = coastal.filter((_, i) => keep[i]);
// recompute the sea side for the final center of each beach
const finalFacing = finalClusters.map((c) => nearestCoast(c, coastIndex).facing);

// 7) display name, city/state (majority vote) and unique id
const usedIds = new Set();
const out = finalClusters.map((c, i) => {
  const names = c.members.map((m) => m.name);
  const praiaNames = names.filter((n) => /^(Praia|Prainha)\b/.test(n));
  const name = mode(praiaNames.length ? praiaNames : names);
  const city = mode(c.members.map((m) => m.city));
  const state = mode(c.members.map((m) => m.state));
  let id = `${slug(c.key) || slug(name)}-${state.toLowerCase()}`;
  if (usedIds.has(id)) id = `${slug(c.key)}-${slug(city)}-${state.toLowerCase()}`;
  let k = 2;
  while (usedIds.has(id)) id = `${slug(c.key)}-${slug(city)}-${state.toLowerCase()}-${k++}`;
  usedIds.add(id);
  return {
    id,
    name,
    city,
    state,
    lat: +c.lat.toFixed(5),
    lon: +c.lon.toFixed(5),
    facing: finalFacing[i],
    sources: c.members.map((m) => m.src),
  };
});

// 8) Same name in the same city but far apart (e.g. several "Praia Brava" in Paraty):
//    different beaches. Add the position to the name so they don't get confused.
const groups = new Map();
for (const b of out) {
  const k = `${norm(b.name)}|${b.city}|${b.state}`;
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(b);
}
for (const list of groups.values()) {
  if (list.length < 2) continue;
  const latSpread = Math.max(...list.map((b) => b.lat)) - Math.min(...list.map((b) => b.lat));
  const lonSpread = Math.max(...list.map((b) => b.lon)) - Math.min(...list.map((b) => b.lon));
  const byLat = latSpread >= lonSpread;
  // sort north to south (or west to east) and name them by the ends
  list.sort((a, b) => (byLat ? b.lat - a.lat : a.lon - b.lon));
  const words = byLat ? ['norte', 'centro', 'sul'] : ['oeste', 'centro', 'leste'];
  list.forEach((b, i) => {
    const word = list.length === 2 ? words[i === 0 ? 0 : 2] : list.length === 3 ? words[i] : `${i + 1}`;
    b.name = `${b.name} (${word})`;
    dropped.renomeadas_por_posicao = (dropped.renomeadas_por_posicao ?? 0) + 1;
  });
}

out.sort((a, b) => a.state.localeCompare(b.state) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name));

// Compact file: [id, name, city, state, lat, lon, facing (degrees or null)]
fs.writeFileSync(OUT, JSON.stringify(out.map((b) => [b.id, b.name, b.city, b.state, b.lat, b.lon, b.facing])));
fs.writeFileSync(
  path.join(CACHE, 'relatorio.json'),
  JSON.stringify({ total: out.length, dropped, praias: out }, null, 1),
);

const perState = {};
for (const b of out) perState[b.state] = (perState[b.state] ?? 0) + 1;
console.log('\nPRONTO:', out.length, 'praias →', path.relative(ROOT, OUT));
console.log('por estado:', perState);
console.log('descartadas:', dropped);
console.log('sem lado do mar (vai usar o modelo):', out.filter((b) => b.facing == null).length);
