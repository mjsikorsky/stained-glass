// Writes src/places.js from the public-domain IANA zone table, plus large cities that have no zone of their own.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = process.argv[2] ?? '/usr/share/zoneinfo';
const rows = (f) => readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t'));
const country = Object.fromEntries(rows('iso3166.tab'));
const deg = (s) => { const n = s.slice(1), d = n.length > 5 ? n.length - 4 : n.length - 2; return +((s[0] === '-' ? -1 : 1) * (+n.slice(0, d) + +n.slice(d, d + 2) / 60 + +(n.slice(d + 2) || 0) / 3600)).toFixed(2); };
const out = rows('zone.tab').map(([cc, c, tz]) => {
  const m = c.match(/^([+-]\d+)([+-]\d+)$/);
  return [tz.split('/').pop().replaceAll('_', ' '), country[cc], deg(m[1]), deg(m[2]), tz];
});
const more = `San Francisco|United States|37.77|-122.42|America/Los_Angeles
Seattle|United States|47.61|-122.33|America/Los_Angeles
San Diego|United States|32.72|-117.16|America/Los_Angeles
Portland|United States|45.52|-122.68|America/Los_Angeles
Las Vegas|United States|36.17|-115.14|America/Los_Angeles
Salt Lake City|United States|40.76|-111.89|America/Denver
Austin|United States|30.27|-97.74|America/Chicago
Dallas|United States|32.78|-96.8|America/Chicago
Houston|United States|29.76|-95.37|America/Chicago
Minneapolis|United States|44.98|-93.27|America/Chicago
New Orleans|United States|29.95|-90.07|America/Chicago
Nashville|United States|36.16|-86.78|America/Chicago
Atlanta|United States|33.75|-84.39|America/New_York
Boston|United States|42.36|-71.06|America/New_York
Philadelphia|United States|39.95|-75.17|America/New_York
Washington DC|United States|38.91|-77.04|America/New_York
Miami|United States|25.76|-80.19|America/New_York
Pittsburgh|United States|40.44|-80|America/New_York
Montreal|Canada|45.5|-73.57|America/Toronto
Ottawa|Canada|45.42|-75.7|America/Toronto
Calgary|Canada|51.05|-114.07|America/Edmonton
Rio de Janeiro|Brazil|-22.91|-43.17|America/Sao_Paulo
Edinburgh|Britain (UK)|55.95|-3.19|Europe/London
Manchester|Britain (UK)|53.48|-2.24|Europe/London
Chartres|France|48.45|1.48|Europe/Paris
Lyon|France|45.76|4.84|Europe/Paris
Munich|Germany|48.14|11.58|Europe/Berlin
Hamburg|Germany|53.55|9.99|Europe/Berlin
Cologne|Germany|50.94|6.96|Europe/Berlin
Milan|Italy|45.46|9.19|Europe/Rome
Venice|Italy|45.44|12.32|Europe/Rome
Barcelona|Spain|41.39|2.17|Europe/Madrid
Seville|Spain|37.39|-5.98|Europe/Madrid
Porto|Portugal|41.15|-8.61|Europe/Lisbon
Geneva|Switzerland|46.2|6.14|Europe/Zurich
Reykjavik|Iceland|64.15|-21.94|Atlantic/Reykjavik
Tromso|Norway|69.65|18.96|Europe/Oslo
Beijing|China|39.9|116.4|Asia/Shanghai
Shenzhen|China|22.54|114.06|Asia/Shanghai
Delhi|India|28.61|77.21|Asia/Kolkata
Mumbai|India|19.08|72.88|Asia/Kolkata
Bengaluru|India|12.97|77.59|Asia/Kolkata
Osaka|Japan|34.69|135.5|Asia/Tokyo
Kyoto|Japan|35.01|135.77|Asia/Tokyo
Abu Dhabi|United Arab Emirates|24.45|54.38|Asia/Dubai
Tel Aviv|Israel|32.09|34.78|Asia/Jerusalem
Hanoi|Vietnam|21.03|105.85|Asia/Bangkok
Cape Town|South Africa|-33.92|18.42|Africa/Johannesburg
Canberra|Australia|-35.28|149.13|Australia/Sydney
Wellington|New Zealand|-41.29|174.78|Pacific/Auckland`.split('\n').map((l) => { const [n, c, a, o, z] = l.split('|'); return [n, c, +a, +o, z]; });
const seen = new Set(more.map((p) => p[0] + p[1]));
const all = [...more, ...out.filter((p) => !seen.has(p[0] + p[1]))].sort((a, b) => a[0].localeCompare(b[0], 'en') || a[1].localeCompare(b[1], 'en'));
writeFileSync(new URL('../src/places.js', import.meta.url), `// Written by scripts/make-places.mjs: [name, country, latitude, longitude, time zone]\nexport const PLACES = [\n${all.map((p) => '  ' + JSON.stringify(p) + ',').join('\n')}\n];\n`);
console.log(all.length, 'places');
