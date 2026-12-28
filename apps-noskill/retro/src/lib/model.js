// Board data model, templates, validation and Markdown export.

export const APP_ID = 'penguin-retro';
export const FILE_VERSION = 1;

export const PHASES = [
  { id: 'write', label: 'Write', hint: 'Everyone adds sticky notes' },
  { id: 'vote', label: 'Vote', hint: 'Spend your vote dots on what matters' },
  { id: 'discuss', label: 'Discuss', hint: 'Talk through the top notes, tick them off' },
  { id: 'done', label: 'Closed', hint: 'Board is locked; export and celebrate' },
];

export const COLORS = ['green', 'red', 'blue', 'orange', 'violet', 'teal', 'gold', 'pink'];

let counter = 0;
export function uid(prefix = 'x') {
  counter += 1;
  return prefix + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6) + counter.toString(36);
}

export function col(title, hint, color) {
  return { id: uid('c'), title, hint, color };
}

export const TEMPLATES = [
  {
    id: 'ssc',
    name: 'Start · Stop · Continue',
    blurb: 'The classic. What should we begin, quit, or keep doing?',
    columns: () => [
      col('Start', 'Things we should begin doing', 'green'),
      col('Stop', 'Things that are hurting us', 'red'),
      col('Continue', 'Things that work well', 'blue'),
    ],
  },
  {
    id: 'msg',
    name: 'Mad · Sad · Glad',
    blurb: 'A feelings-first look back, good for tough stretches.',
    columns: () => [
      col('Mad', 'What frustrated us', 'red'),
      col('Sad', 'What disappointed us', 'blue'),
      col('Glad', 'What made us happy', 'green'),
    ],
  },
  {
    id: '4l',
    name: '4 Ls',
    blurb: 'Liked, Learned, Lacked, Longed for.',
    columns: () => [
      col('Liked', 'What we enjoyed', 'green'),
      col('Learned', 'What we found out', 'blue'),
      col('Lacked', 'What was missing', 'orange'),
      col('Longed for', 'What we wished for', 'violet'),
    ],
  },
  {
    id: 'floe',
    name: 'Ice floe',
    blurb: 'Tailwinds, anchors, cracks and a destination.',
    columns: () => [
      col('Tailwind', 'What pushes us forward', 'teal'),
      col('Anchors', 'What holds us back', 'violet'),
      col('Cracks', 'Risks ahead of us', 'orange'),
      col('Destination', 'Where we want to land', 'gold'),
    ],
  },
  {
    id: 'rbt',
    name: 'Rose · Bud · Thorn',
    blurb: 'Highlights, new possibilities, and pain points.',
    columns: () => [
      col('Rose', 'Something that went well', 'pink'),
      col('Bud', 'Something with potential', 'green'),
      col('Thorn', 'Something that hurt', 'red'),
    ],
  },
  {
    id: 'plain',
    name: 'Well · Better · Ideas',
    blurb: 'Plain and friendly. Three simple columns.',
    columns: () => [
      col('Went well', '', 'green'),
      col('Could be better', '', 'orange'),
      col('Ideas', '', 'blue'),
    ],
  },
];

export function makeBoard({ title, subtitle = '', columns, voteBudget = 10, phase = 'write', cards = [], actions = [], sortVotes = false }) {
  return {
    title,
    subtitle,
    columns,
    cards,
    actions,
    voteBudget,
    phase,
    sortVotes,
  };
}

export function newBoardFromTemplate(tid) {
  const t = TEMPLATES.find((x) => x.id === tid) || TEMPLATES[0];
  return makeBoard({ title: 'Untitled retrospective', subtitle: t.name, columns: t.columns() });
}

const str = (v, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, d = 0, lo = 0, hi = 999) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
};

// Validate and normalise untrusted JSON. Throws Error with a human message.
export function sanitizeBoard(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('The file is not a Penguin Retro board (expected a JSON object).');
  const b = raw.board && typeof raw.board === 'object' ? raw.board : raw;
  if (!Array.isArray(b.columns) || b.columns.length === 0) throw new Error('The file has no columns, so it does not look like a Penguin Retro board.');
  if (raw.app && raw.app !== APP_ID) throw new Error('This file was saved by a different app (' + str(raw.app, 40) + ').');
  if (raw.version && raw.version > FILE_VERSION) throw new Error('This file was made by a newer version of Penguin Retro.');
  const seen = new Set();
  const fresh = (id, p) => {
    let v = typeof id === 'string' && id && !seen.has(id) ? id.slice(0, 40) : uid(p);
    seen.add(v);
    return v;
  };
  const columns = b.columns.slice(0, 12).map((c) => ({
    id: fresh(c && c.id, 'c'),
    title: str(c && c.title, 60) || 'Column',
    hint: str(c && c.hint, 120),
    color: COLORS.includes(c && c.color) ? c.color : 'blue',
  }));
  const colIds = new Set(columns.map((c) => c.id));
  const cards = (Array.isArray(b.cards) ? b.cards : []).slice(0, 2000).flatMap((c) => {
    if (!c || !colIds.has(c.col)) return [];
    return [{ id: fresh(c.id, 'k'), col: c.col, text: str(c.text, 1000), votes: num(c.votes, 0, 0, 99), by: str(c.by, 30), done: !!c.done }];
  });
  const actions = (Array.isArray(b.actions) ? b.actions : []).slice(0, 500).map((a) => ({
    id: fresh(a && a.id, 'a'),
    text: str(a && a.text, 500),
    owner: str(a && a.owner, 40),
    done: !!(a && a.done),
  }));
  return {
    title: str(b.title, 120) || 'Untitled retrospective',
    subtitle: str(b.subtitle, 120),
    columns,
    cards,
    actions,
    voteBudget: num(b.voteBudget, 10, 1, 99),
    phase: PHASES.some((p) => p.id === b.phase) ? b.phase : 'write',
    sortVotes: !!b.sortVotes,
  };
}

export function serialize(board) {
  return JSON.stringify({ app: APP_ID, version: FILE_VERSION, savedAt: new Date().toISOString(), board }, null, 2);
}

export function slug(s) {
  return (
    String(s || 'board')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'board'
  );
}

export function initials(name) {
  const p = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '?';
  return (p[0][0] + (p[1] ? p[1][0] : '')).toUpperCase();
}

export function votesUsed(board) {
  return board.cards.reduce((n, c) => n + c.votes, 0);
}

export function toMarkdown(board) {
  const lines = [];
  lines.push('# ' + board.title);
  if (board.subtitle) lines.push('_' + board.subtitle + '_');
  lines.push('');
  for (const c of board.columns) {
    const cs = board.cards.filter((k) => k.col === c.id).sort((a, b) => b.votes - a.votes);
    lines.push('## ' + c.title + ' (' + cs.length + ')');
    if (!cs.length) lines.push('_nothing here_');
    for (const k of cs) {
      const oneLine = k.text.replace(/\s*\n\s*/g, ' ');
      lines.push('- ' + (k.done ? '~~' + oneLine + '~~' : oneLine) + (k.votes ? ' **(+' + k.votes + ')**' : '') + (k.by ? ' — ' + k.by : ''));
    }
    lines.push('');
  }
  lines.push('## Action items (' + board.actions.filter((a) => a.done).length + '/' + board.actions.length + ' done)');
  if (!board.actions.length) lines.push('_none yet_');
  for (const a of board.actions) lines.push('- [' + (a.done ? 'x' : ' ') + '] ' + a.text + (a.owner ? ' — @' + a.owner.replace(/\s+/g, '') : ''));
  lines.push('');
  return lines.join('\n');
}
