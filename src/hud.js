import * as THREE from 'three';
import { PHASES, CAPTIONS, LABELS, phaseAt } from './story.js';

const $ = (s) => document.querySelector(s);
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function createHud({ duration, anchors, onSeek, onToggle }) {
  const root = document.documentElement;
  const caption = $('#caption');
  const capKicker = caption.querySelector('.kicker');
  const capTitle = caption.querySelector('h2');
  const capBody = caption.querySelector('.body');
  const titleCard = $('#title-card');
  const timeline = $('#timeline');
  const fill = timeline.querySelector('.tl-fill');
  const head = timeline.querySelector('.tl-head');
  const track = timeline.querySelector('.tl-track');
  const clock = $('#clock');
  const playBtn = $('#play');
  const rPhase = $('#r-phase');
  const rStation = $('#r-station');
  const rAlt = $('#r-alt');
  const rVel = $('#r-vel');

  // Timeline: phase names sized to their share of the flight, chapter ticks
  const phaseRow = timeline.querySelector('.tl-phases');
  const phaseBtns = PHASES.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.style.width = `${((p.end - p.start) / duration) * 100}%`;
    b.style.setProperty('--c', p.color);
    b.innerHTML = `<b>${p.index}</b>${p.name}`;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onSeek(p.start + 0.01);
    });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    phaseRow.appendChild(b);
    return b;
  });
  const ticks = timeline.querySelector('.tl-ticks');
  for (const p of PHASES.slice(1)) {
    const i = document.createElement('i');
    i.className = 'major';
    i.style.left = `${(p.start / duration) * 100}%`;
    ticks.appendChild(i);
  }
  for (const c of CAPTIONS) {
    const i = document.createElement('i');
    i.style.left = `${(c.from / duration) * 100}%`;
    ticks.appendChild(i);
  }

  // Scrubbing
  const seekFromEvent = (e) => {
    const r = track.getBoundingClientRect();
    onSeek(THREE.MathUtils.clamp((e.clientX - r.left) / r.width, 0, 0.9995) * duration);
  };
  let dragging = false;
  timeline.addEventListener('pointerdown', (e) => {
    dragging = true;
    timeline.setPointerCapture(e.pointerId);
    seekFromEvent(e);
  });
  timeline.addEventListener('pointermove', (e) => dragging && seekFromEvent(e));
  const stop = () => (dragging = false);
  timeline.addEventListener('pointerup', stop);
  timeline.addEventListener('pointercancel', stop);
  playBtn.addEventListener('click', onToggle);

  const measure = () => root.style.setProperty('--tl-w', `${track.getBoundingClientRect().width}px`);
  measure();
  addEventListener('resize', measure);

  // Pinned labels
  const layer = $('#labels');
  const pins = LABELS.map((l) => {
    const [name, idx] = l.anchor.split('.');
    const point = idx === undefined ? anchors[name] : anchors[name]?.[Number(idx)];
    const el = document.createElement('div');
    el.className = 'pin';
    el.innerHTML = `<span>${l.text}${l.sub ? `<small>${l.sub}</small>` : ''}</span>`;
    layer.appendChild(el);
    return { ...l, point, el, shown: 0 };
  }).filter((p) => p.point);

  const v = new THREE.Vector3();
  let activeCaption = null;
  let lastPhase = null;
  let frame = 0;

  function update(t, camera, info, playing) {
    frame++;
    const phase = phaseAt(t);
    if (phase !== lastPhase) {
      lastPhase = phase;
      root.style.setProperty('--phase', phase.color);
      rPhase.textContent = `${phase.index} ${phase.name}`;
      phaseBtns.forEach((b, i) => b.classList.toggle('on', PHASES[i] === phase));
    }

    const f = t / duration;
    fill.style.width = `${f * 100}%`;
    head.style.left = `${f * 100}%`;

    if (frame % 6 === 0) {
      clock.firstChild.textContent = `${fmt(t)} `;
      rStation.textContent = String(Math.round(info.head + 1500)).padStart(4, '0');
      rAlt.textContent = `${String(Math.round(info.altitude)).padStart(3, '0')} m`;
      rVel.textContent = `${String(Math.round(info.speed)).padStart(2, '0')} m/s`;
      timeline.setAttribute('aria-valuenow', String(Math.round(t)));
    }

    playBtn.classList.toggle('paused', !playing);
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');

    titleCard.classList.toggle('on', t > 0.6 && t < 8.2);

    const cap = CAPTIONS.find((c) => t >= c.from && t < c.to) || null;
    if (cap !== activeCaption) {
      activeCaption = cap;
      if (cap) {
        capKicker.textContent = cap.kicker;
        capTitle.textContent = cap.title;
        capBody.textContent = cap.body;
      }
      caption.classList.toggle('on', !!cap);
    }

    const w = innerWidth;
    const h = innerHeight;
    // Pinned labels give way to the caption rather than sitting on top of it.
    const box = cap ? caption.getBoundingClientRect() : null;
    for (const p of pins) {
      let want = t >= p.from && t < p.to ? 1 : 0;
      v.copy(p.point).project(camera);
      const onScreen = v.z < 1 && Math.abs(v.x) < 0.96 && v.y > -0.72 && v.y < 0.72;
      if (!onScreen) want = 0;
      if (box && want) {
        const px = (v.x * 0.5 + 0.5) * w;
        const py = (-v.y * 0.5 + 0.5) * h;
        // The label sits up and to the right of its pin.
        if (px + 220 > box.left && px < box.right + 12 && py > box.top - 14 && py - 60 < box.bottom) want = 0;
      }
      p.shown += (want - p.shown) * 0.09;
      if (p.shown < 0.01) {
        if (p.el.style.opacity !== '0') p.el.style.opacity = '0';
        continue;
      }
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      p.el.style.opacity = p.shown.toFixed(3);
      p.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  return { update };
}
