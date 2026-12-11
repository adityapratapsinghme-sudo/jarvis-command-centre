/**
 * Bundled Earth observation dataset, equirectangular continent geometry,
 * and mathematical solar-position / terminator calculations.
 */

export const MAP_W = 720;
export const MAP_H = 360;

/**
 * Project [lon, lat] degrees to SVG [x, y] in 720x360 equirectangular space.
 * @param {number} lon
 * @param {number} lat
 * @returns {[number, number]}
 */
export function projectLonLat(lon, lat) {
  return [(lon + 180) * 2, (90 - lat) * 2];
}

/**
 * Inverse-project SVG [x, y] back to [lon, lat] degrees.
 * @param {number} x
 * @param {number} y
 * @returns {{ lon: number, lat: number }}
 */
export function unprojectXY(x, y) {
  const lon = Math.max(-180, Math.min(180, x / 2 - 180));
  const lat = Math.max(-90, Math.min(90, 90 - y / 2));
  return { lon, lat };
}

function toPath(coords) {
  return (
    coords
      .map(([lon, lat], i) => {
        const [x, y] = projectLonLat(lon, lat);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

// Simplified equirectangular [lon, lat] polygons for major landmasses
const LAND_POLYGONS = [
  // North & Central America
  [
    [-168, 65], [-162, 70], [-140, 70], [-125, 71], [-105, 73], [-82, 72],
    [-65, 62], [-55, 52], [-64, 44], [-70, 41], [-76, 35], [-81, 25],
    [-83, 29], [-90, 29], [-97, 26], [-96, 19], [-88, 21], [-83, 14],
    [-78, 8], [-82, 8], [-88, 13], [-95, 16], [-105, 20], [-112, 28],
    [-117, 32], [-124, 40], [-124, 49], [-136, 58], [-152, 60], [-165, 56]
  ],
  // Greenland
  [
    [-55, 60], [-42, 60], [-30, 68], [-18, 76], [-28, 83], [-52, 82],
    [-68, 77], [-56, 70]
  ],
  // South America
  [
    [-78, 9], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-38, -14],
    [-40, -22], [-48, -26], [-54, -34], [-63, -41], [-66, -50], [-68, -55],
    [-74, -52], [-73, -42], [-71, -30], [-70, -18], [-77, -12], [-81, -5]
  ],
  // Europe (mainland + Scandinavia)
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 58],
    [5, 61], [14, 68], [28, 71], [42, 68], [40, 60], [28, 60], [21, 55],
    [14, 54], [24, 46], [30, 46], [28, 41], [23, 38], [16, 38], [12, 43],
    [7, 43], [3, 41], [-5, 36]
  ],
  // Great Britain & Ireland
  [[-6, 50], [1.5, 51], [0, 55], [-5, 58], [-6, 54]],
  // Africa
  [
    [-17, 15], [-16, 22], [-6, 35], [10, 37], [12, 33], [24, 32], [32, 31],
    [35, 26], [43, 12], [51, 12], [47, 2], [40, -5], [40, -15], [35, -24],
    [28, -33], [18, -34], [15, -26], [12, -16], [10, -5], [9, 4], [2, 6],
    [-8, 5], [-15, 11]
  ],
  // Madagascar
  [[44, -25], [47, -25], [50, -15], [48, -12], [44, -18]],
  // Asia
  [
    [27, 41], [36, 37], [35, 31], [43, 13], [59, 22], [56, 26], [49, 29],
    [60, 25], [68, 23], [77, 8], [81, 16], [90, 22], [98, 16], [103, 2],
    [104, 10], [109, 13], [108, 21], [121, 24], [122, 31], [119, 38],
    [126, 36], [129, 35], [131, 43], [141, 52], [140, 58], [156, 51],
    [162, 60], [178, 66], [165, 70], [130, 72], [104, 77], [78, 73],
    [60, 70], [42, 68], [40, 56], [46, 44], [38, 45]
  ],
  // Japan
  [[130, 32], [136, 34], [141, 38], [145, 44], [140, 42], [135, 36]],
  // Indonesia / Borneo / Sumatra (simplified)
  [[96, 5], [105, -6], [115, -8], [119, -4], [116, 4], [109, 1]],
  // Australia
  [
    [114, -22], [122, -17], [131, -12], [136, -12], [136, -15], [142, -11],
    [146, -18], [153, -26], [151, -34], [146, -38], [138, -35], [130, -32],
    [121, -34], [115, -34], [113, -27]
  ],
  // New Zealand
  [[167, -46], [173, -41], [178, -37], [174, -35], [170, -42]],
  // Antarctica Shelf
  [
    [-180, -72], [-120, -74], [-60, -64], [-40, -74], [0, -70],
    [60, -68], [120, -67], [170, -72], [180, -72], [180, -90], [-180, -90]
  ]
];

export const WORLD_LAND_PATHS = LAND_POLYGONS.map(toPath);

/**
 * Curated global observation stations and reference cities.
 */
export const EARTH_STATIONS = [
  {
    id: 'london',
    name: 'London',
    code: 'LON',
    region: 'United Kingdom · Europe',
    lat: 51.507,
    lon: -0.128,
    tz: 'Europe/London',
    notes: 'Prime Meridian reference sector (0° longitude).'
  },
  {
    id: 'new-york',
    name: 'New York',
    code: 'NYC',
    region: 'United States · North America',
    lat: 40.713,
    lon: -74.006,
    tz: 'America/New_York',
    notes: 'North Atlantic metropolitan telemetry node.'
  },
  {
    id: 'san-francisco',
    name: 'San Francisco',
    code: 'SFO',
    region: 'United States · North America',
    lat: 37.775,
    lon: -122.419,
    tz: 'America/Los_Angeles',
    notes: 'Eastern Pacific coastal observation point.'
  },
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    code: 'BLR',
    region: 'India · South Asia',
    lat: 12.972,
    lon: 77.595,
    tz: 'Asia/Kolkata',
    notes: 'Deccan plateau aerospace & telemetry station.'
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    code: 'TYO',
    region: 'Japan · East Asia',
    lat: 35.676,
    lon: 139.65,
    tz: 'Asia/Tokyo',
    notes: 'Western Pacific rim high-density reference.'
  },
  {
    id: 'singapore',
    name: 'Singapore',
    code: 'SIN',
    region: 'Singapore · Southeast Asia',
    lat: 1.352,
    lon: 103.82,
    tz: 'Asia/Singapore',
    notes: 'Equatorial maritime corridor (1.3° N).'
  },
  {
    id: 'sydney',
    name: 'Sydney',
    code: 'SYD',
    region: 'Australia · Oceania',
    lat: -33.869,
    lon: 151.209,
    tz: 'Australia/Sydney',
    notes: 'Southern Hemisphere Tasman tracking station.'
  },
  {
    id: 'cape-town',
    name: 'Cape Town',
    code: 'CPT',
    region: 'South Africa · Africa',
    lat: -33.925,
    lon: 18.424,
    tz: 'Africa/Johannesburg',
    notes: 'South Atlantic / Indian Ocean convergence point.'
  },
  {
    id: 'sao-paulo',
    name: 'São Paulo',
    code: 'GRU',
    region: 'Brazil · South America',
    lat: -23.551,
    lon: -46.633,
    tz: 'America/Sao_Paulo',
    notes: 'Tropic of Capricorn South American sector.'
  },
  {
    id: 'reykjavik',
    name: 'Reykjavík',
    code: 'REK',
    region: 'Iceland · North Atlantic',
    lat: 64.147,
    lon: -21.943,
    tz: 'Atlantic/Reykjavik',
    notes: 'Sub-polar high-latitude daylight variation node.'
  }
];

/**
 * Compute solar declination (deg), equation of time (min), and subsolar [lon, lat]
 * for a given JS Date using standard astronomical approximations.
 * @param {Date} date
 */
export function computeSolarPosition(date) {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1, 0, 0, 0);
  const dayOfYear = (date.getTime() - startOfYear) / 86_400_000 + 1;
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;

  // Fractional year gamma (radians)
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);

  // Equation of time (minutes)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Solar declination (radians)
  const declRad =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const declDeg = (declRad * 180) / Math.PI;

  // Subsolar longitude (-180..180)
  const trueSolarTimeMin = utcHours * 60 + eqTime;
  let subsolarLon = (720 - trueSolarTimeMin) / 4;
  if (subsolarLon > 180) subsolarLon -= 360;
  if (subsolarLon < -180) subsolarLon += 360;

  return {
    declDeg,
    declRad,
    subsolarLat: declDeg,
    subsolarLon
  };
}

/**
 * Compute solar elevation angle (degrees) at a given [lat, lon] and Date.
 * @param {number} latDeg
 * @param {number} lonDeg
 * @param {Date} date
 */
export function computeSolarElevation(latDeg, lonDeg, date) {
  const { declRad, subsolarLon } = computeSolarPosition(date);
  const latRad = (latDeg * Math.PI) / 180;
  const hourAngleRad = ((lonDeg - subsolarLon) * Math.PI) / 180;
  const sinElev =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad);
  const elevDeg = (Math.asin(Math.max(-1, Math.min(1, sinElev))) * 180) / Math.PI;

  let phase = 'Night';
  if (elevDeg > 0) phase = 'Daylight';
  else if (elevDeg > -6) phase = 'Civil Twilight';
  else if (elevDeg > -18) phase = 'Astronomical Twilight';

  return { elevDeg, phase };
}

/**
 * Build an SVG path for the night-side hemisphere polygon in 720x360 space.
 * @param {Date} date
 * @returns {{ nightPath: string, terminatorPath: string }}
 */
export function computeTerminatorPaths(date) {
  const { declRad, subsolarLon } = computeSolarPosition(date);
  // Avoid division by zero exactly at equinoxes
  const safeDecl = Math.abs(declRad) < 0.002 ? (declRad >= 0 ? 0.002 : -0.002) : declRad;
  const tanDecl = Math.tan(safeDecl);

  const pts = [];
  for (let lon = -180; lon <= 180; lon += 4) {
    const dLonRad = ((lon - subsolarLon) * Math.PI) / 180;
    const latRad = Math.atan(-Math.cos(dLonRad) / tanDecl);
    const latDeg = (latRad * 180) / Math.PI;
    pts.push(projectLonLat(lon, latDeg));
  }

  const terminatorPath = pts
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');

  // When Sun is in northern hemisphere (decl > 0), South Pole (y=360) is in night; else North Pole (y=0) is in night.
  const nightEdgeY = safeDecl > 0 ? MAP_H : 0;
  const nightPath = `${terminatorPath} L ${MAP_W} ${nightEdgeY} L 0 ${nightEdgeY} Z`;

  return { nightPath, terminatorPath };
}
