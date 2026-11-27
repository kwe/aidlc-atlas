// The narrative laid over the flight. Times are seconds on the timeline and
// line up with the camera keyframes in flight.js.

export const PHASES = [
  { id: 'inception', index: '01', name: 'Inception', start: 0, end: 48.5, color: '#3fdcff' },
  { id: 'construction', index: '02', name: 'Construction', start: 48.5, end: 76.5, color: '#ff9438' },
  { id: 'operations', index: '03', name: 'Operations', start: 76.5, end: 106, color: '#9a7dff' },
];

export const CAPTIONS = [
  {
    from: 10.5,
    to: 18.5,
    kicker: 'Inception',
    title: 'Intent',
    body: 'Everything begins as one statement of purpose. A single light in terrain nobody has mapped yet.',
  },
  {
    from: 19,
    to: 29,
    kicker: 'Inception · Ritual',
    title: 'Mob Elaboration',
    body: 'The whole team gathers round the intent. AI proposes the questions, stories and risks. People sharpen them in real time.',
  },
  {
    from: 31,
    to: 42.5,
    kicker: 'Inception · Output',
    title: 'Units',
    body: 'The intent resolves into Units: cohesive, loosely coupled blocks of value, each ready to be built on its own.',
  },
  {
    from: 42.8,
    to: 49.6,
    kicker: 'Checkpoint',
    title: 'Human validation',
    body: 'AI plans. People decide. Nothing crosses a phase boundary without someone accountable saying yes.',
  },
  {
    from: 50.8,
    to: 57.6,
    kicker: 'Construction',
    title: 'Bolts',
    body: 'Sprints give way to Bolts: intense cycles measured in hours or days, racing in parallel down each Unit’s lane.',
  },
  {
    from: 58,
    to: 64.4,
    kicker: 'Construction · Each Bolt',
    title: 'Design, then code',
    body: 'Every Bolt builds upward in order: domain design, logical design, then code and tests. Each layer is validated before the next.',
  },
  {
    from: 64.8,
    to: 72,
    kicker: 'Construction · Ritual',
    title: 'Mob Construction',
    body: 'Teams and AI converge on the hard decisions together, keeping every lane in step with the rest.',
  },
  {
    from: 77,
    to: 87.5,
    kicker: 'Operations',
    title: 'Deployment',
    body: 'Units leave the canyon as running systems. Infrastructure is code, shipped under the same human oversight.',
  },
  {
    from: 88,
    to: 95.5,
    kicker: 'Operations · Run',
    title: 'Observe',
    body: 'Telemetry circles the estate. AI watches the signals, spots what is drifting and proposes what to do next.',
  },
  {
    from: 96.2,
    to: 104.6,
    kicker: 'And again',
    title: 'The loop closes',
    body: 'What Operations learns arcs back to the source and becomes the next Intent.',
  },
];

/** Labels pinned to things in the world. `anchor` names a point from landmarks. */
export const LABELS = [
  { anchor: 'intent', text: 'Intent', from: 12.5, to: 27 },
  { anchor: 'mob', text: 'Mob Elaboration', sub: 'team + AI', from: 18, to: 28.5 },
  { anchor: 'units.0', text: 'Unit 01', from: 33, to: 45 },
  { anchor: 'units.1', text: 'Unit 02', from: 33.4, to: 45 },
  { anchor: 'units.2', text: 'Unit 03', from: 33.8, to: 45 },
  { anchor: 'units.3', text: 'Unit 04', from: 34.2, to: 45 },
  { anchor: 'units.4', text: 'Unit 05', from: 34.6, to: 45 },
  { anchor: 'gate1', text: 'Validation gate', sub: 'human approval', from: 41.5, to: 47.6 },
  { anchor: 'domain', text: 'Domain design', from: 55.2, to: 61.6 },
  { anchor: 'logical', text: 'Logical design', from: 56, to: 61.6 },
  { anchor: 'code', text: 'Code', from: 56.8, to: 61.6 },
  { anchor: 'tests', text: 'Tests', from: 57.6, to: 61.6 },
  { anchor: 'forge', text: 'Mob Construction', from: 61.5, to: 68.5 },
  { anchor: 'gate2', text: 'Validation gate', sub: 'ready to operate', from: 70.5, to: 76 },
  { anchor: 'deploy', text: 'Deployment units', from: 83, to: 91 },
  { anchor: 'observe', text: 'Telemetry', sub: 'observe + respond', from: 84.5, to: 94.5 },
  { anchor: 'feedback', text: 'Feedback', sub: 'to the next Intent', from: 93.5, to: 103 },
];

export function phaseAt(t) {
  for (const p of PHASES) if (t < p.end) return p;
  return PHASES[PHASES.length - 1];
}
