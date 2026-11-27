// Captions, pinned labels, readouts and the scrubbable timeline.
// Shared by both editions: it knows nothing about how the scene is drawn, only
// how to turn an anchor into a screen position through `project`.

const $ = (s) => document.querySelector(s);
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * @param {object} o
 * @param {number} o.duration
 * @param {Array} o.phases      [{ index, name, start, end, color }]
 * @param {Array} o.captions    [{ from, to, kicker, title, body }]
 * @param {Array} o.labels      [{ anchor, text, sub?, from, to }]
 * @param {object} o.anchors    named points; "name.2" indexes into an array
 * @param {(point) => {x, y, visible}} o.project  anchor to CSS pixels
 * @param {[number, number]} o.titleRange  when the opening title shows
 */
export function createHud({ duration, phases, captions, labels, anchors, project, titleRange = [0.6, 8.2], onSeek, onToggle }) {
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
  const outs = [...document.querySelectorAll('[data-readout]')];

  const phaseAt = (t) => phases.find((p) => t < p.end) || phases[phases.length - 1];

  clock.querySelector('span').textContent = `/ ${fmt(duration)}`;
  timeline.setAttribute('aria-valuemax', String(Math.round(duration)));
  root.style.setProperty('--p1', `${(phases[0].end / duration) * 100}%`);
  root.style.setProperty('--p2', `${(phases[1].end / duration) * 100}%`);

  // Timeline: phase names sized to their share of the running time, chapter ticks
  const phaseRow = timeline.querySelector('.tl-phases');
  const phaseBtns = phases.map((p) => {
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
  for (const p of phases.slice(1)) {
    const i = document.createElement('i');
    i.className = 'major';
    i.style.left = `${(p.start / duration) * 100}%`;
    ticks.appendChild(i);
  }
  for (const c of captions) {
    const i = document.createElement('i');
    i.style.left = `${(c.from / duration) * 100}%`;
    ticks.appendChild(i);
  }

  // Scrubbing
  const seekFromEvent = (e) => {
    const r = track.getBoundingClientRect();
    onSeek(clamp((e.clientX - r.left) / r.width, 0, 0.9995) * duration);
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
  const pins = labels
    .map((l) => {
      const [name, idx] = l.anchor.split('.');
      const point = idx === undefined ? anchors[name] : anchors[name]?.[Number(idx)];
      const el = document.createElement('div');
      el.className = 'pin';
      el.innerHTML = `<span>${l.text}${l.sub ? `<small>${l.sub}</small>` : ''}</span>`;
      layer.appendChild(el);
      return { ...l, point, el, shown: 0 };
    })
    .filter((p) => p.point);

  let activeCaption = null;
  let lastPhase = null;
  let frame = 0;

  /** @param {string[]} readouts values for the [data-readout] cells, in order */
  function update(t, playing, readouts = []) {
    frame++;
    const phase = phaseAt(t);
    if (phase !== lastPhase) {
      lastPhase = phase;
      root.style.setProperty('--phase', phase.color);
      rPhase.textContent = `${phase.index} ${phase.name}`;
      phaseBtns.forEach((b, i) => b.classList.toggle('on', phases[i] === phase));
    }

    const f = t / duration;
    fill.style.width = `${f * 100}%`;
    head.style.left = `${f * 100}%`;

    if (frame % 6 === 0) {
      clock.firstChild.textContent = `${fmt(t)} `;
      outs.forEach((el, i) => {
        if (readouts[i] !== undefined && el.textContent !== readouts[i]) el.textContent = readouts[i];
      });
      timeline.setAttribute('aria-valuenow', String(Math.round(t)));
    }

    playBtn.classList.toggle('paused', !playing);
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');

    titleCard.classList.toggle('on', t > titleRange[0] && t < titleRange[1]);

    const cap = captions.find((c) => t >= c.from && t < c.to) || null;
    if (cap !== activeCaption) {
      activeCaption = cap;
      if (cap) {
        capKicker.textContent = cap.kicker;
        capTitle.textContent = cap.title;
        capBody.textContent = cap.body;
      }
      caption.classList.toggle('on', !!cap);
    }

    // Pinned labels give way to the caption rather than sitting on top of it.
    const box = cap ? caption.getBoundingClientRect() : null;
    for (const p of pins) {
      let want = t >= p.from && t < p.to ? 1 : 0;
      const s = project(p.point);
      if (!s.visible) want = 0;
      // The label sits up and to the right of its pin.
      if (box && want && s.x + 220 > box.left && s.x < box.right + 12 && s.y > box.top - 14 && s.y - 60 < box.bottom) want = 0;
      p.shown += (want - p.shown) * 0.09;
      if (p.shown < 0.01) {
        if (p.el.style.opacity !== '0') p.el.style.opacity = '0';
        continue;
      }
      p.el.style.opacity = p.shown.toFixed(3);
      p.el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
    }
  }

  return { update };
}
