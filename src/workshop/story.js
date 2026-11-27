// The narrative for the workshop edition. Times are seconds on the timeline
// and line up with the choreography in script.js.

export const PHASES = [
  { id: 'inception', index: '01', name: 'Inception', start: 0, end: 39.4, color: '#1492bd' },
  { id: 'construction', index: '02', name: 'Construction', start: 39.4, end: 67.8, color: '#ee7a1b' },
  { id: 'operations', index: '03', name: 'Operations', start: 67.8, end: 96, color: '#7453dc' },
];

export const CAPTIONS = [
  {
    from: 7,
    to: 13.6,
    kicker: 'Inception',
    title: 'Intent',
    body: 'It starts with what somebody wants: one rough sketch on a napkin, handed in at the hatch.',
  },
  {
    from: 15.2,
    to: 25.8,
    kicker: 'Inception · Ritual',
    title: 'Mob Elaboration',
    body: 'Everyone gathers round the sketch. The robot fires out questions and ideas by the dozen. The people bin some and pin the rest.',
  },
  {
    from: 26.6,
    to: 34,
    kicker: 'Inception · Output',
    title: 'Units',
    body: 'The job is split into Units: five crates, each one something that can be built on its own.',
  },
  {
    from: 34.8,
    to: 40.2,
    kicker: 'Checkpoint',
    title: 'Human validation',
    body: 'The robots plan. A person signs it off. Nothing moves on without the stamp.',
  },
  {
    from: 41,
    to: 48.6,
    kicker: 'Construction',
    title: 'Bolts',
    body: 'No two-week sprints here. Work happens in Bolts: short bursts measured in hours, on every lane at once.',
  },
  {
    from: 49.2,
    to: 56.6,
    kicker: 'Construction · Each Bolt',
    title: 'Design, then build',
    body: 'Every Unit passes the same four stations in order: domain design, logical design, code, then tests.',
  },
  {
    from: 57.6,
    to: 63.9,
    kicker: 'Construction · Ritual',
    title: 'Mob Construction',
    body: 'When the parts come together, so does the crew. People and robots work out the fit as one team.',
  },
  {
    from: 64.6,
    to: 68.3,
    kicker: 'Checkpoint',
    title: 'Ready to roll?',
    body: 'One more signature before the doors go up.',
  },
  {
    from: 69.2,
    to: 77,
    kicker: 'Operations',
    title: 'Deployment',
    body: 'Out it rolls: a running thing, in the real world, doing the job it was asked for.',
  },
  {
    from: 78,
    to: 85.4,
    kicker: 'Operations · Run',
    title: 'Observe',
    body: 'The tower watches every signal the car sends back. The robot spots what is drifting. A person decides what to do about it.',
  },
  {
    from: 86.8,
    to: 93.4,
    kicker: 'And again',
    title: 'The loop closes',
    body: 'What the road teaches flies home and becomes the next napkin.',
  },
];

export const LABELS = [
  { anchor: 'intent', text: 'Intent', sub: 'the napkin', from: 7.2, to: 15.2 },
  { anchor: 'ai', text: 'The AI', sub: 'proposes', from: 16.2, to: 23.5 },
  { anchor: 'team', text: 'The team', sub: 'decides', from: 17.2, to: 23.5 },
  { anchor: 'gate1', text: 'Validation gate', from: 35, to: 39.4 },
  { anchor: 'bolt', text: 'One Bolt', sub: 'a few hours', from: 42.6, to: 48.4 },
  { anchor: 'mobc', text: 'Mob Construction', from: 58.4, to: 62 },
  { anchor: 'gate2', text: 'Validation gate', from: 65, to: 68 },
  { anchor: 'car', text: 'Deployment unit', sub: 'live', from: 70.2, to: 77 },
  { anchor: 'tower', text: 'Telemetry', from: 78.4, to: 84.5 },
  { anchor: 'plane', text: 'Feedback', sub: 'the next Intent', from: 85.2, to: 94 },
];
