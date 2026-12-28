// Built-in demo boards. All names, teams and content are invented.
import { col, uid, makeBoard } from './model.js';

// card rows: [columnIndex, text, votes, author, discussed?]
function build({ title, subtitle, columns, rows, actions, phase, voteBudget, sortVotes }) {
  const cols = columns.map(([t, h, c]) => col(t, h, c));
  const cards = rows.map(([ci, text, votes, by, done]) => ({
    id: uid('k'),
    col: cols[ci].id,
    text,
    votes: votes || 0,
    by: by || '',
    done: !!done,
  }));
  const acts = actions.map(([text, owner, done]) => ({ id: uid('a'), text, owner, done: !!done }));
  return makeBoard({ title, subtitle, columns: cols, cards, actions: acts, phase, voteBudget, sortVotes });
}

export const DEMOS = [
  {
    id: 'sprint',
    name: 'Sprint 42 · Iceberg Inventory',
    blurb: 'A Start / Stop / Continue board mid-vote, with a lively mix of notes and a few action items already agreed.',
    make: () =>
      build({
        title: 'Sprint 42 · Iceberg Inventory',
        subtitle: 'Start · Stop · Continue — the checkout squad',
        phase: 'vote',
        voteBudget: 30,
        columns: [
          ['Start', 'Things we should begin doing', 'green'],
          ['Stop', 'Things that are hurting us', 'red'],
          ['Continue', 'Things that work well', 'blue'],
        ],
        rows: [
          [0, 'A daily 10-minute "ice check" on blocked tickets', 3, 'Ada Frost'],
          [0, 'Pairing rota for the checkout service so knowledge spreads', 2, 'Bo Marsh'],
          [0, 'Write a one-page design note before any change over three days', 1, 'Cleo Ng'],
          [0, 'Record short demo clips for teammates in other time zones', 0, 'Dev Rao'],
          [0, 'Add a staging smoke test to the release checklist', 2, 'Emi Sato'],
          [1, 'Merging on Friday afternoons', 4, 'Finn Olsen'],
          [1, 'Adding scope in the middle of the sprint', 3, 'Ada Frost'],
          [1, 'Pinging reviewers in three different channels at once', 1, 'Gus Lind'],
          [1, 'Estimating tickets nobody has understood yet', 0, 'Bo Marsh'],
          [2, 'Friday show-and-tell (the snacks help)', 3, 'Cleo Ng'],
          [2, 'Rotating the facilitator role every sprint', 1, 'Dev Rao'],
          [2, 'Short, focused stand-ups with a hard stop', 1, 'Emi Sato'],
          [2, 'Celebrating small wins in the wins channel', 2, 'Gus Lind'],
          [2, 'Keeping the changelog up to date as we go', 0, 'Finn Olsen'],
        ],
        actions: [
          ['Try a "no-merge Friday" rule for two sprints', 'Finn', false],
          ['Draft a mid-sprint scope-change checklist', 'Ada', false],
          ['Set up the staging smoke test in CI', 'Emi', false],
          ['Book the pairing rota in the team calendar', 'Bo', true],
        ],
      }),
  },
  {
    id: 'colony',
    name: 'Colony Launch Post-mortem',
    blurb: 'Mad / Sad / Glad in the Discuss phase: notes sorted by votes, some already discussed, action items under way.',
    make: () =>
      build({
        title: 'Colony Launch Post-mortem',
        subtitle: 'Mad · Sad · Glad — platform migration, quarter 3',
        phase: 'discuss',
        voteBudget: 48,
        sortVotes: true,
        columns: [
          ['Mad', 'What frustrated us', 'red'],
          ['Sad', 'What disappointed us', 'blue'],
          ['Glad', 'What made us happy', 'green'],
        ],
        rows: [
          [0, 'Release notes were finished after the release', 3, 'Hana Voss', true],
          [0, 'Three dashboards disagreed about uptime', 4, 'Ivo Brandt'],
          [0, 'On-call handover happened in a hallway, with no notes', 5, 'Jun Park', true],
          [0, 'The load test ran against the wrong environment', 2, 'Kai Lund'],
          [0, 'A surprise freeze on the config repo', 1, 'Lena Fox'],
          [1, 'We missed the family-day demo because of the migration', 2, 'Mo Reyes'],
          [1, 'Two teammates were exhausted by the final week', 6, 'Hana Voss'],
          [1, 'The old status page was retired without a goodbye', 0, 'Ivo Brandt'],
          [1, 'Support never got the training session we promised', 3, 'Jun Park'],
          [2, 'Zero downtime during the cutover', 5, 'Kai Lund', true],
          [2, 'Support and engineering shared one channel and it just worked', 4, 'Lena Fox'],
          [2, 'The rollback rehearsal paid for itself twice', 3, 'Mo Reyes'],
          [2, 'New teammates shipped their first change on day three', 2, 'Hana Voss'],
          [2, 'Customers sent kind messages after launch', 1, 'Ivo Brandt'],
          [2, 'We finally deleted 40k lines of dead code', 2, 'Jun Park'],
        ],
        actions: [
          ['Write a one-page on-call handover template', 'Jun', false],
          ['Agree a workload cap for launch weeks', 'Hana', false],
          ['Pick one source of truth for uptime', 'Ivo', true],
          ['Schedule the support training (30 minutes, recorded)', 'Lena', false],
          ['Add release notes to the definition of done', 'Kai', true],
        ],
      }),
  },
  {
    id: 'floe',
    name: 'Ice-Floe Expedition',
    blurb: 'Four columns for a long project: tailwinds, anchors, cracks and where we want to land. Starts in the Write phase.',
    make: () =>
      build({
        title: 'Ice-Floe Expedition',
        subtitle: 'Tailwind · Anchors · Cracks · Destination — product discovery',
        phase: 'write',
        voteBudget: 10,
        columns: [
          ['Tailwind', 'What pushes us forward', 'teal'],
          ['Anchors', 'What holds us back', 'violet'],
          ['Cracks', 'Risks ahead of us', 'orange'],
          ['Destination', 'Where we want to land', 'gold'],
        ],
        rows: [
          [0, 'Customers are actively asking for the offline mode', 0, 'Nia Cole'],
          [0, 'The design system saves us days per screen', 0, 'Oz Weber'],
          [0, 'Leadership has promised two extra engineers in spring', 0, 'Pia Kern'],
          [0, 'A friendly beta group of twelve teams', 0, 'Quin Ash'],
          [1, 'Builds take 25 minutes on a good day', 0, 'Rex Dunn'],
          [1, 'Nobody owns the onboarding emails', 0, 'Nia Cole'],
          [1, 'Research notes live in five different places', 0, 'Oz Weber'],
          [1, 'Approval for copy changes takes a week', 0, 'Pia Kern'],
          [2, 'Our only mobile developer is leaving in March', 0, 'Quin Ash'],
          [2, 'The sync protocol has no versioning', 0, 'Rex Dunn'],
          [2, 'Pricing page change might confuse the beta group', 0, 'Nia Cole'],
          [3, 'A public beta by the end of June', 0, 'Oz Weber'],
          [3, 'New users reach their first board in under two minutes', 0, 'Pia Kern'],
          [3, 'A calm release cadence: every second Tuesday', 0, 'Quin Ash'],
        ],
        actions: [['Ask for a second mobile developer before March', 'Quin', false]],
      }),
  },
  {
    id: 'hatchery',
    name: 'Hatchery Offsite · 4 Ls',
    blurb: 'Liked, Learned, Lacked, Longed for: a team-offsite look back with votes spread across all four columns.',
    make: () =>
      build({
        title: 'Hatchery Offsite · 4 Ls',
        subtitle: 'Liked · Learned · Lacked · Longed for — two days by the lake',
        phase: 'vote',
        voteBudget: 32,
        columns: [
          ['Liked', 'What we enjoyed', 'green'],
          ['Learned', 'What we found out', 'blue'],
          ['Lacked', 'What was missing', 'orange'],
          ['Longed for', 'What we wished for', 'violet'],
        ],
        rows: [
          [0, 'The sunrise walk before the first session', 3, 'Sol Ito'],
          [0, 'Lightning talks: five minutes, no slides', 2, 'Tess Hart'],
          [0, 'Cooking dinner in mixed teams', 4, 'Uma Beck'],
          [0, 'Quiet room for people who needed a break', 1, 'Vik Roth'],
          [1, 'Our customers talk about "speed" and mean "predictability"', 3, 'Wes Gray'],
          [1, 'The support team has a lovely library of tiny fixes', 1, 'Sol Ito'],
          [1, 'We can map our whole delivery flow on one wall', 2, 'Tess Hart'],
          [2, 'A proper agenda sent out a week before', 2, 'Uma Beck'],
          [2, 'Enough time for the retro itself, it got squeezed', 3, 'Vik Roth'],
          [2, 'Vegetarian options at lunch on day two', 1, 'Wes Gray'],
          [3, 'A shared roadmap that people actually read', 2, 'Sol Ito'],
          [3, 'More time with the people from the other office', 3, 'Tess Hart'],
          [3, 'A repeat of this in six months, with partners invited', 1, 'Uma Beck'],
        ],
        actions: [
          ['Send the next offsite agenda one week early', 'Vik', false],
          ['Plan a half-day roadmap reading session', 'Sol', false],
        ],
      }),
  },
];
