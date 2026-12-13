// The narrative laid over the night. Times are seconds on the timeline. Those
// not taken from T are typed by hand to match choreo.js: objectives change on
// camera cuts and Operations starts on the 78 cut.

import { T } from './choreo.js';

export const PHASES = [
  { id: 'inception', index: '01', name: 'Inception', start: 0, end: T.launch1, color: '#3fdcff' },
  { id: 'construction', index: '02', name: 'Construction', start: T.launch1, end: 78, color: '#ff9438' },
  { id: 'operations', index: '03', name: 'Operations', start: 78, end: 108, color: '#9a7dff' },
];

export const CAPTIONS = [
  {
    from: 10.8,
    to: 18.2,
    kicker: 'Inception',
    title: 'Intent',
    body: 'Every job starts as one line of purpose. A road map on a board in an empty lot. The destination is marked, and no route is drawn yet.',
  },
  {
    from: 19,
    to: 29.8,
    kicker: 'Inception · Ritual',
    title: 'Mob Elaboration',
    body: 'The whole crew pulls in around the Intent. The AI throws out routes, risks and questions by the dozen. People cut them down, there and then.',
  },
  {
    from: 31,
    to: 42.4,
    kicker: 'Inception · Output',
    title: 'Units',
    body: 'What is left is five Units: self-contained pieces of value, each with a street of its own.',
  },
  {
    from: 43.1,
    to: 47.5,
    kicker: 'Checkpoint',
    title: 'Human validation',
    body: 'AI plans. People decide. Nothing leaves Inception until someone accountable lifts the barrier.',
  },
  {
    from: 50.6,
    to: 57.7,
    kicker: 'Construction',
    title: 'Bolts',
    body: 'Sprints give way to Bolts: flat-out runs measured in hours or days, on every lane at once.',
  },
  {
    from: 58.2,
    to: 64.5,
    kicker: 'Construction · Each Bolt',
    title: 'Design, then code',
    body: 'Every Bolt passes the same four gantries in order: domain design, logical design, code, tests. Each is validated before the next.',
  },
  {
    from: 65,
    to: 72.1,
    kicker: 'Construction · Ritual',
    title: 'Mob Construction',
    body: 'At the interchange the crew and the AI fall in behind the Units, and the hard decisions get taken together.',
  },
  {
    from: 79.6,
    to: 87.8,
    kicker: 'Operations',
    title: 'Deployment',
    body: 'The Units cross into downtown and go live, one tower each. Infrastructure is code, shipped under the same human oversight.',
  },
  {
    from: 90.2,
    to: 96.2,
    kicker: 'Operations · Run',
    title: 'Observe',
    body: 'Eyes over the estate. The AI watches the signals, spots what is drifting and proposes what to do about it.',
  },
  {
    from: 97,
    to: 105.6,
    kicker: 'And again',
    title: 'The loop closes',
    body: 'What Operations learns takes the orbital road home, where a clean map is lit for the next Intent.',
  },
];

/** Labels pinned to things in the world. `anchor` names a point from choreo.anchors. */
export const LABELS = [
  { anchor: 'intent', text: 'Intent', from: 12, to: 18.4 },
  { anchor: 'ai', text: 'The AI', sub: 'in the circle', from: 19.6, to: 24.4 },
  { anchor: 'units.0', text: 'Unit 01', from: 35.4, to: 42.5 },
  { anchor: 'units.1', text: 'Unit 02', from: 35.7, to: 42.5 },
  { anchor: 'units.2', text: 'Unit 03', from: 36.0, to: 42.5 },
  { anchor: 'units.3', text: 'Unit 04', from: 36.3, to: 42.5 },
  { anchor: 'units.4', text: 'Unit 05', from: 36.6, to: 42.5 },
  { anchor: 'gate1', text: 'Validation gate', sub: 'human approval', from: 43.6, to: 48.3 },
  { anchor: 'ai', text: 'Crew + AI', sub: 'rejoin the Units', from: 66.2, to: 71.8 },
  { anchor: 'gate2', text: 'Validation gate', sub: 'ready to operate', from: 73, to: 77.7 },
  { anchor: 'towers.2', text: 'Deployment units', sub: 'five of five live', from: 91, to: 96.4 },
  { anchor: 'heli', text: 'Telemetry', sub: 'observe + respond', from: 90.4, to: 96.4 },
  { anchor: 'pulse', text: 'Feedback', sub: 'to the next Intent', from: 98, to: 104 },
  { anchor: 'intent', text: 'The next Intent', from: 104.6, to: 107.4 },
];

/** The line under the minimap: what the crew is trying to do right now. */
export const OBJECTIVES = [
  [0, 'Find the Intent'],
  [10.4, 'Wait for the crew'],
  [19, 'Agree the plan'],
  [T.depart, 'Take a street each'],
  [42.8, 'Stop for approval'],
  [T.gate1, 'Run your Bolts'],
  [58, 'Clear all four gantries'],
  [64.8, 'Form up at the interchange'],
  [72.4, 'Stop for approval'],
  [T.gate2, 'Deliver the Units downtown'],
  [T.deploy, 'Watch the signals'],
  [96.6, 'Bring it home'],
];

/** Full-width banners for the moments a game would stop and tell you. */
export const STINGERS = [
  { from: T.gate1 + 0.2, to: 50.4, title: 'Checkpoint cleared', sub: 'Approved by a human · Inception signed off' },
  { from: T.gate2 + 0.2, to: 79.4, title: 'Checkpoint cleared', sub: 'Approved by a human · Construction signed off' },
  { from: T.relight + 0.3, to: 107.3, title: 'Loop closed', sub: 'The next Intent is waiting' },
];
