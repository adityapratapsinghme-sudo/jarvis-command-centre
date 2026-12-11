/**
 * Bundled J2000.0 astronomical dataset for the Sun and eight planets.
 * Distances and visual radii are compressed for observatory legibility while
 * orbital periods and J2000 mean longitudes use real astronomical approximations.
 */

export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
export const MS_PER_DAY = 86_400_000;

/**
 * Convert a JS Date (or timestamp) to fractional days since J2000.0 epoch.
 * @param {number} [timestampMs]
 * @returns {number}
 */
export function daysSinceJ2000(timestampMs = Date.now()) {
  return (timestampMs - J2000_MS) / MS_PER_DAY;
}

/**
 * Compute approximate heliocentric ecliptic longitude (degrees 0..360)
 * from J2000.0 mean longitude L0 and sidereal orbital period.
 * @param {{ l0Deg: number, periodDays: number }} body
 * @param {number} j2000Days
 * @returns {number}
 */
export function computeLongitudeDeg(body, j2000Days) {
  if (!body.periodDays) return 0;
  const meanMotion = 360 / body.periodDays; // deg/day
  const deg = (body.l0Deg + meanMotion * j2000Days) % 360;
  return deg < 0 ? deg + 360 : deg;
}

export const SOLAR_BODIES = [
  {
    id: 'sun',
    name: 'Sun',
    code: 'SOL',
    classification: 'G2V Main-Sequence Star',
    summary:
      'Contains 99.86% of the Solar System’s mass, anchoring planetary orbits through gravitational equilibrium.',
    orbitIndex: 0,
    distanceAU: 0,
    distanceMKm: 0,
    periodDays: 0,
    periodLabel: '225M yr (Galactic)',
    diameterKm: 1_392_700,
    rotationLabel: '25.4 d (equator)',
    gravityMs2: 274.0,
    moons: 0,
    tempC: '5,500 °C (photosphere)',
    l0Deg: 0,
    visualRadius: 15,
    color: '#e6b86a',
    hasRings: false
  },
  {
    id: 'mercury',
    name: 'Mercury',
    code: 'MER',
    classification: 'Terrestrial Planet',
    summary:
      'The innermost and smallest planet, locked in a 3:2 spin-orbit resonance with extreme diurnal thermal swings.',
    orbitIndex: 1,
    distanceAU: 0.39,
    distanceMKm: 57.9,
    periodDays: 87.97,
    periodLabel: '88.0 d',
    diameterKm: 4_879,
    rotationLabel: '58.6 d',
    gravityMs2: 3.7,
    moons: 0,
    tempC: '167 °C (mean)',
    l0Deg: 252.25,
    visualRadius: 3.5,
    color: '#9aa4b2',
    hasRings: false
  },
  {
    id: 'venus',
    name: 'Venus',
    code: 'VEN',
    classification: 'Terrestrial Planet',
    summary:
      'Shrouded in dense sulfuric acid clouds with a runaway greenhouse atmosphere and retrograde axial rotation.',
    orbitIndex: 2,
    distanceAU: 0.72,
    distanceMKm: 108.2,
    periodDays: 224.7,
    periodLabel: '224.7 d',
    diameterKm: 12_104,
    rotationLabel: '243.0 d (retrograde)',
    gravityMs2: 8.87,
    moons: 0,
    tempC: '464 °C (mean)',
    l0Deg: 181.98,
    visualRadius: 5.2,
    color: '#d4b88c',
    hasRings: false
  },
  {
    id: 'earth',
    name: 'Earth',
    code: 'EAR',
    classification: 'Terrestrial Planet',
    summary:
      'Liquid-water ocean world protected by a dipole magnetosphere and nitrogen-oxygen atmosphere.',
    orbitIndex: 3,
    distanceAU: 1.0,
    distanceMKm: 149.6,
    periodDays: 365.25,
    periodLabel: '365.25 d',
    diameterKm: 12_742,
    rotationLabel: '23h 56m',
    gravityMs2: 9.81,
    moons: 1,
    tempC: '15 °C (mean)',
    l0Deg: 100.46,
    visualRadius: 5.6,
    color: '#66c7e2',
    hasRings: false
  },
  {
    id: 'mars',
    name: 'Mars',
    code: 'MAR',
    classification: 'Terrestrial Planet',
    summary:
      'Cold desert world bearing iron-oxide regolith, polar CO₂/water ice caps, and the Solar System’s tallest shield volcanoes.',
    orbitIndex: 4,
    distanceAU: 1.52,
    distanceMKm: 227.9,
    periodDays: 686.98,
    periodLabel: '687.0 d',
    diameterKm: 6_779,
    rotationLabel: '24h 37m',
    gravityMs2: 3.72,
    moons: 2,
    tempC: '-65 °C (mean)',
    l0Deg: 355.45,
    visualRadius: 4.3,
    color: '#c97b5d',
    hasRings: false
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    code: 'JUP',
    classification: 'Gas Giant',
    summary:
      'The most massive planet, dominated by banded hydrogen-helium cloud decks and the Galilean moon system.',
    orbitIndex: 5,
    distanceAU: 5.2,
    distanceMKm: 778.5,
    periodDays: 4_332.59,
    periodLabel: '11.86 yr',
    diameterKm: 139_820,
    rotationLabel: '9h 55m',
    gravityMs2: 24.79,
    moons: 95,
    tempC: '-110 °C (cloud top)',
    l0Deg: 34.4,
    visualRadius: 10.5,
    color: '#c8a986',
    hasRings: false
  },
  {
    id: 'saturn',
    name: 'Saturn',
    code: 'SAT',
    classification: 'Gas Giant',
    summary:
      'Distinguished by an expansive water-ice ring system and a mean bulk density lower than liquid water.',
    orbitIndex: 6,
    distanceAU: 9.58,
    distanceMKm: 1_434.0,
    periodDays: 10_759.22,
    periodLabel: '29.46 yr',
    diameterKm: 116_460,
    rotationLabel: '10h 33m',
    gravityMs2: 10.44,
    moons: 146,
    tempC: '-140 °C (cloud top)',
    l0Deg: 49.94,
    visualRadius: 9.0,
    color: '#d2c29d',
    hasRings: true
  },
  {
    id: 'uranus',
    name: 'Uranus',
    code: 'URA',
    classification: 'Ice Giant',
    summary:
      'Methane-tinted ice giant rotating on a 97.8° axial tilt, producing decades-long polar seasons.',
    orbitIndex: 7,
    distanceAU: 19.2,
    distanceMKm: 2_871.0,
    periodDays: 30_688.5,
    periodLabel: '84.01 yr',
    diameterKm: 50_724,
    rotationLabel: '17h 14m (retrograde)',
    gravityMs2: 8.69,
    moons: 28,
    tempC: '-195 °C (cloud top)',
    l0Deg: 313.23,
    visualRadius: 7.0,
    color: '#88c5cc',
    hasRings: false
  },
  {
    id: 'neptune',
    name: 'Neptune',
    code: 'NEP',
    classification: 'Ice Giant',
    summary:
      'The outermost major planet, driven by supersonic methane-cloud winds and resonant Kuiper Belt dynamics.',
    orbitIndex: 8,
    distanceAU: 30.05,
    distanceMKm: 4_495.0,
    periodDays: 60_182.0,
    periodLabel: '164.8 yr',
    diameterKm: 49_244,
    rotationLabel: '16h 06m',
    gravityMs2: 11.15,
    moons: 16,
    tempC: '-200 °C (cloud top)',
    l0Deg: 304.88,
    visualRadius: 6.8,
    color: '#5b89c4',
    hasRings: false
  }
];
