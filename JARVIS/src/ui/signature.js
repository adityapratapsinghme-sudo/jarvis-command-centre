import { preferences } from '../core/preferences.js';

/**
 * Precision Observatory Signature Visualisation
 * SVG-based harmonic phase aperture & scanning waveform instrument.
 * Avoids glowing orbs/neon tropes in favor of hairline aerospace telemetry.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIZE = 420;
const CX = SIZE / 2;
const CY = SIZE / 2;

/**
 * Helper to create an SVG element with attributes.
 * @param {string} tag
 * @param {Record<string, string | number>} attrs
 * @returns {SVGElement}
 */
function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Generate an SVG arc path from startDeg to endDeg.
 * @param {number} cx
 * @param {number} cy
 * @param {number} r
 * @param {number} startDeg
 * @param {number} endDeg
 * @returns {string}
 */
function describeArc(cx, cy, r, startDeg, endDeg) {
  const rad = Math.PI / 180;
  const x1 = cx + r * Math.cos((startDeg - 90) * rad);
  const y1 = cy + r * Math.sin((startDeg - 90) * rad);
  const x2 = cx + r * Math.cos((endDeg - 90) * rad);
  const y2 = cy + r * Math.sin((endDeg - 90) * rad);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/**
 * Mount the interactive signature instrument into a container element.
 * @param {HTMLElement} container
 * @param {{ onAzimuthChange?: (deg: number) => void, onSweepComplete?: () => void }} [callbacks]
 * @returns {{ triggerSweep: () => void, destroy: () => void }}
 */
export function mountSignatureInstrument(container, callbacks = {}) {
  const svg = svgEl('svg', {
    class: 'signature-svg',
    viewBox: `0 0 ${SIZE} ${SIZE}`,
    role: 'img',
    'aria-label': 'Harmonic phase aperture and scanning waveform visualisation'
  });

  // Subtle defs for clipping waveform inside the inner aperture + faint area fill
  const defs = svgEl('defs');
  const clip = svgEl('clipPath', { id: 'aperture-wave-clip' });
  clip.appendChild(svgEl('circle', { cx: CX, cy: CY, r: 148 }));
  defs.appendChild(clip);

  const waveGrad = svgEl('linearGradient', {
    id: 'wave-area-grad',
    x1: '0',
    y1: '0',
    x2: '0',
    y2: '1'
  });
  waveGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#66c7e2', 'stop-opacity': '0.14' }));
  waveGrad.appendChild(svgEl('stop', { offset: '50%', 'stop-color': '#66c7e2', 'stop-opacity': '0.02' }));
  waveGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#66c7e2', 'stop-opacity': '0.10' }));
  defs.appendChild(waveGrad);

  svg.appendChild(defs);

  // 1. Subtle structural crosshair axes
  const axesGroup = svgEl('g', { stroke: 'rgba(168, 198, 228, 0.08)', 'stroke-width': 1 });
  axesGroup.appendChild(svgEl('line', { x1: 18, y1: CY, x2: CX - 24, y2: CY }));
  axesGroup.appendChild(svgEl('line', { x1: CX + 24, y1: CY, x2: SIZE - 18, y2: CY }));
  axesGroup.appendChild(svgEl('line', { x1: CX, y1: 18, x2: CX, y2: CY - 24 }));
  axesGroup.appendChild(svgEl('line', { x1: CX, y1: CY + 24, x2: CX, y2: SIZE - 18 }));
  svg.appendChild(axesGroup);

  // 2. Outer calibrated azimuth ring + degree ticks
  svg.appendChild(
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 184,
      fill: 'none',
      stroke: 'rgba(168, 198, 228, 0.11)',
      'stroke-width': 1
    })
  );

  const ticksGroup = svgEl('g');
  for (let deg = 0; deg < 360; deg += 5) {
    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 30 === 0;
    const rOuter = 184;
    const rInner = isCardinal ? 172 : isMajor ? 176 : 180;
    const rad = ((deg - 90) * Math.PI) / 180;
    const x1 = CX + rInner * Math.cos(rad);
    const y1 = CY + rInner * Math.sin(rad);
    const x2 = CX + rOuter * Math.cos(rad);
    const y2 = CY + rOuter * Math.sin(rad);

    ticksGroup.appendChild(
      svgEl('line', {
        x1: x1.toFixed(2),
        y1: y1.toFixed(2),
        x2: x2.toFixed(2),
        y2: y2.toFixed(2),
        stroke: isCardinal
          ? 'rgba(102, 199, 226, 0.52)'
          : isMajor
          ? 'rgba(168, 198, 228, 0.24)'
          : 'rgba(168, 198, 228, 0.10)',
        'stroke-width': isCardinal ? 1.2 : 1
      })
    );

    if (isCardinal) {
      const labelR = 197;
      const lx = CX + labelR * Math.cos(rad);
      const ly = CY + labelR * Math.sin(rad);
      const text = svgEl('text', {
        x: lx.toFixed(2),
        y: (ly + 3.5).toFixed(2),
        'text-anchor': 'middle',
        fill: 'rgba(165, 180, 198, 0.74)',
        'font-family': 'IBM Plex Mono, monospace',
        'font-size': '10',
        'letter-spacing': '0.08em'
      });
      text.textContent = String(deg).padStart(3, '0');
      ticksGroup.appendChild(text);
    }
  }
  svg.appendChild(ticksGroup);

  // 3. Rotating hairline segment ring A (outer harmonic track)
  const ringA = svgEl('g', { transform: `rotate(0 ${CX} ${CY})` });
  for (const [start, end, opacity] of [
    [12, 74, 0.42],
    [108, 152, 0.22],
    [194, 266, 0.42],
    [296, 338, 0.22]
  ]) {
    ringA.appendChild(
      svgEl('path', {
        d: describeArc(CX, CY, 160, start, end),
        fill: 'none',
        stroke: `rgba(102, 199, 226, ${opacity})`,
        'stroke-width': 1.25
      })
    );
  }
  svg.appendChild(ringA);

  // 4. Counter-rotating hairline segment ring B (inner reference track)
  const ringB = svgEl('g', { transform: `rotate(0 ${CX} ${CY})` });
  ringB.appendChild(
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 148,
      fill: 'none',
      stroke: 'rgba(168, 198, 228, 0.08)',
      'stroke-width': 1,
      'stroke-dasharray': '2 6'
    })
  );
  for (const [start, end] of [
    [36, 118],
    [216, 298]
  ]) {
    ringB.appendChild(
      svgEl('path', {
        d: describeArc(CX, CY, 134, start, end),
        fill: 'none',
        stroke: 'rgba(79, 124, 168, 0.42)',
        'stroke-width': 1
      })
    );
  }
  svg.appendChild(ringB);

  // 5. Azimuth vernier needle (tracks autonomous sweep or pointer angle)
  const vernier = svgEl('g', { transform: `rotate(42 ${CX} ${CY})` });
  vernier.appendChild(
    svgEl('line', {
      x1: CX,
      y1: CY - 166,
      x2: CX,
      y2: CY - 184,
      stroke: '#66c7e2',
      'stroke-width': 1.6
    })
  );
  vernier.appendChild(
    svgEl('circle', {
      cx: CX,
      cy: CY - 160,
      r: 2.4,
      fill: '#66c7e2'
    })
  );
  svg.appendChild(vernier);

  // 6. Central Harmonic Scanning Waveform (clipped cleanly inside r=148)
  const waveGroup = svgEl('g', { 'clip-path': 'url(#aperture-wave-clip)' });

  // Faint horizontal harmonic envelope ticks
  for (const offset of [-34, 34]) {
    waveGroup.appendChild(
      svgEl('line', {
        x1: CX - 148,
        y1: CY + offset,
        x2: CX + 148,
        y2: CY + offset,
        stroke: 'rgba(168, 198, 228, 0.06)',
        'stroke-width': 1,
        'stroke-dasharray': '1 5'
      })
    );
  }

  const waveArea = svgEl('path', {
    fill: 'url(#wave-area-grad)',
    stroke: 'none'
  });

  const waveSecondary = svgEl('path', {
    fill: 'none',
    stroke: 'rgba(92, 140, 188, 0.52)',
    'stroke-width': 1
  });

  const wavePrimary = svgEl('path', {
    fill: 'none',
    stroke: '#66c7e2',
    'stroke-width': 1.5,
    'stroke-linecap': 'round'
  });

  const scanBeam = svgEl('line', {
    x1: CX,
    y1: CY - 110,
    x2: CX,
    y2: CY + 110,
    stroke: 'rgba(102, 199, 226, 0.55)',
    'stroke-width': 1,
    opacity: 0
  });

  const scanNode = svgEl('circle', {
    cx: CX,
    cy: CY,
    r: 2.8,
    fill: '#e7eef6',
    stroke: '#66c7e2',
    'stroke-width': 1.2,
    opacity: 0
  });

  waveGroup.appendChild(waveArea);
  waveGroup.appendChild(waveSecondary);
  waveGroup.appendChild(wavePrimary);
  waveGroup.appendChild(scanBeam);
  waveGroup.appendChild(scanNode);
  svg.appendChild(waveGroup);

  // 7. Open central calibration reticle (no glowing orb)
  const reticle = svgEl('g', {
    class: 'signature-reticle',
    stroke: 'rgba(237, 243, 249, 0.52)',
    'stroke-width': 1,
    fill: 'none'
  });
  reticle.appendChild(svgEl('circle', { cx: CX, cy: CY, r: 22, stroke: 'rgba(168, 198, 228, 0.16)' }));
  reticle.appendChild(svgEl('path', { d: `M ${CX - 6} ${CY} L ${CX + 6} ${CY} M ${CX} ${CY - 6} L ${CX} ${CY + 6}` }));
  svg.appendChild(reticle);

  container.replaceChildren(svg);

  // Interactive & animation state
  const mediaReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isPaused = () =>
    mediaReduced || preferences.get().reducedMotion || preferences.get().waveformPaused;
  let angleA = 14;
  let angleB = -28;
  let azimuth = 42.0;
  let targetAzimuth = null;
  let sweepProgress = -1; // -1 = idle, 0..1 = active diagnostic scan
  let lastTs = performance.now();
  let rafId = 0;
  let destroyed = false;

  const SAMPLE_COUNT = 96;
  const X_START = CX - 144;
  const X_SPAN = 288;

  function renderWaveform(tSec) {
    let dPrimary = '';
    let dSecondary = '';
    const scanX = sweepProgress >= 0 ? X_START + sweepProgress * X_SPAN : -999;
    let scanY = CY;

    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const u = i / SAMPLE_COUNT; // 0..1
      const x = X_START + u * X_SPAN;
      // Smooth Hann-like envelope so waveform tapers cleanly into the circular aperture
      const envelope = Math.sin(Math.PI * u);
      const envPow = envelope * envelope;

      // Sweep boost if active scan head is near this x
      let boost = 1;
      if (sweepProgress >= 0) {
        const dist = Math.abs(u - sweepProgress);
        boost += 0.85 * Math.exp(-(dist * dist) / 0.008);
      }

      const carrier =
        Math.sin(u * Math.PI * 6 - tSec * 2.15) * 20 +
        Math.sin(u * Math.PI * 13 + tSec * 1.3) * 8 +
        Math.cos(u * Math.PI * 3 - tSec * 0.7) * 6;

      const secondary =
        Math.sin(u * Math.PI * 5 + tSec * 1.45) * 14 +
        Math.cos(u * Math.PI * 9 - tSec * 0.9) * 6;

      const y1 = CY + carrier * envPow * boost;
      const y2 = CY + secondary * envPow;

      dPrimary += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y1.toFixed(1)} `;
      dSecondary += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y2.toFixed(1)} `;

      if (sweepProgress >= 0 && Math.abs(x - scanX) < X_SPAN / SAMPLE_COUNT) {
        scanY = y1;
      }
    }

    wavePrimary.setAttribute('d', dPrimary);
    waveSecondary.setAttribute('d', dSecondary);
    waveArea.setAttribute('d', `${dPrimary} L ${X_START + X_SPAN} ${CY} L ${X_START} ${CY} Z`);

    if (sweepProgress >= 0) {
      scanBeam.setAttribute('x1', scanX.toFixed(1));
      scanBeam.setAttribute('x2', scanX.toFixed(1));
      scanBeam.setAttribute('opacity', String(Math.sin(sweepProgress * Math.PI) * 0.75));
      scanNode.setAttribute('cx', scanX.toFixed(1));
      scanNode.setAttribute('cy', scanY.toFixed(1));
      scanNode.setAttribute('opacity', String(Math.sin(sweepProgress * Math.PI)));
    } else {
      scanBeam.setAttribute('opacity', '0');
      scanNode.setAttribute('opacity', '0');
    }
  }

  function handlePointerMove(e) {
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * SIZE;
    const py = ((e.clientY - rect.top) / rect.height) * SIZE;
    const deg = (Math.atan2(py - CY, px - CX) * 180) / Math.PI + 90;
    targetAzimuth = (deg + 360) % 360;
  }

  function handlePointerLeave() {
    targetAzimuth = null;
  }

  svg.addEventListener('pointermove', handlePointerMove);
  svg.addEventListener('pointerleave', handlePointerLeave);

  function frame(now) {
    if (destroyed) return;
    const dt = Math.min((now - lastTs) / 1000, 0.08);
    lastTs = now;

    if (!document.hidden && !isPaused()) {
      const tSec = now / 1000;
      angleA = (angleA + dt * 4.5) % 360;
      angleB = (angleB - dt * 2.8) % 360;

      if (targetAzimuth !== null) {
        // Shortest-arc interpolation toward cursor angle
        let diff = ((targetAzimuth - azimuth + 540) % 360) - 180;
        azimuth = (azimuth + diff * Math.min(1, dt * 8) + 360) % 360;
      } else {
        azimuth = (azimuth + dt * 6.5) % 360;
      }

      if (sweepProgress >= 0) {
        sweepProgress += dt / 1.35;
        if (sweepProgress >= 1) {
          sweepProgress = -1;
          callbacks.onSweepComplete?.();
        }
      }

      ringA.setAttribute('transform', `rotate(${angleA.toFixed(2)} ${CX} ${CY})`);
      ringB.setAttribute('transform', `rotate(${angleB.toFixed(2)} ${CX} ${CY})`);
      vernier.setAttribute('transform', `rotate(${azimuth.toFixed(2)} ${CX} ${CY})`);
      renderWaveform(tSec);
      callbacks.onAzimuthChange?.(azimuth);
    }

    rafId = requestAnimationFrame(frame);
  }

  // Initial draw (works identically when paused or reduced-motion is enabled)
  renderWaveform(0);
  callbacks.onAzimuthChange?.(azimuth);
  rafId = requestAnimationFrame(frame);

  return {
    triggerSweep() {
      if (isPaused()) {
        callbacks.onSweepComplete?.();
        return;
      }
      sweepProgress = 0;
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      svg.removeEventListener('pointermove', handlePointerMove);
      svg.removeEventListener('pointerleave', handlePointerLeave);
    }
  };
}
