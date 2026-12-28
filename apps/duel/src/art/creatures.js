/**
 * Creature art entry: works out the species and gear from a card, calls the species drawer and wraps the result
 * with keyword effects, ground shadow, scale and mirroring. Penguins live here; other species have their own modules.
 *
 * A "creature spec" is what every drawer returns: {inner, scale, half, height, lift?, head, mouth, shoulder,
 * wingsDrawn?, flyer?, aquatic?, biped?}. Local units: facing right, feet on y=0, lit from the upper left.
 */
import { mix, darken, path, strokePath, circle, ellipse, smooth, group, lin, body, xf, groundShadow } from './kit.js'
import { hashString } from './rng.js'
import { coatOf, eye, gearFor, BEAK, kwSet, behindFx, frontFx } from './gear.js'
import { drawSeal, drawCanine } from './beasts.js'
import { drawBear, drawSkua, drawCrab } from './critters.js'
import { drawCetacean, drawSquid, drawKrill, drawEel } from './sea.js'
import { drawGolem, drawSpirit, drawImp, drawShaman, drawWyrm } from './beings.js'

const PENGUIN_KINDS = ['emperor', 'king', 'rockhopper', 'adelie', 'chinstrap', 'macaroni', 'gentoo']
const LIFT_SHADOW_FADE = 90 // shadow gets this much fainter per unit of height a creature floats
const VEIL_OPACITY = 0.88

/** Words that name a species (strong) and words that only hint at a penguin kind (weak: "king", "emperor"). */
const SPECIES_WORDS = {
  penguin: ['penguin', 'rockhopper', 'adelie', 'chinstrap', 'macaroni', 'gentoo'],
  seal: ['seal', 'sealion'], walrus: ['walrus'],
  orca: ['orca', 'dolphin', 'shark'], whale: ['whale', 'narwhal', 'leviathan'],
  skua: ['skua', 'gull', 'bird', 'albatross', 'petrel', 'tern', 'cormorant'],
  krill: ['krill', 'shrimp', 'swarm', 'copepod'],
  squid: ['squid', 'octopus', 'kraken', 'cuttlefish', 'jellyfish'],
  golem: ['golem', 'elemental', 'construct', 'statue', 'giant', 'colossus'],
  wyrm: ['wyrm', 'dragon', 'serpent', 'drake', 'hydra'],
  spirit: ['spirit', 'ghost', 'wisp', 'wraith', 'phantom', 'specter', 'shade'],
  imp: ['imp', 'demon', 'devil', 'goblin', 'gremlin', 'fiend'],
  crab: ['crab', 'lobster', 'crustacean'],
  eel: ['eel', 'fish', 'lamprey', 'moray', 'angler'],
  fox: ['fox'], wolf: ['wolf', 'hound'], bear: ['bear'],
}
const ROLE_SPECIES = { shaman: ['shaman', 'mage', 'wizard', 'priest', 'seer', 'oracle', 'witch', 'druid', 'sage'] }
const WEAK_PENGUIN_WORDS = ['king', 'emperor']
const AQUATIC = new Set(['orca', 'whale', 'squid', 'krill', 'eel'])
/** Species a faction reaches for when a card names none: keeps unknown subtypes on-theme. */
const FACTION_DEFAULTS = {
  F: ['penguin', 'golem', 'fox', 'bear', 'seal'], T: ['penguin', 'orca', 'skua', 'squid', 'crab'],
  A: ['eel', 'imp', 'wyrm', 'spirit', 'squid'], E: ['imp', 'wyrm', 'golem', 'crab', 'wolf'],
  K: ['crab', 'walrus', 'wolf', 'bear', 'penguin'], N: ['golem', 'penguin', 'shaman', 'skua', 'seal'],
}

/**
 * Pure function. Lower-case words that tell us which species and gear a card wants: subtypes first, then name words.
 *
 * @param {object} card
 * @returns {{subtypes:string[], name:string[]}}
 * @example cardWords({name: 'Ice Lance', subtypes: ['Penguin', 'Warrior']}) // {subtypes: ['penguin', 'warrior'], name: ['ice', 'lance']}
 */
export function cardWords(card) {
  return {
    subtypes: (card.subtypes || []).map((s) => String(s).toLowerCase()),
    name: String(card.name || '').toLowerCase().split(/[^a-z]+/).filter(Boolean),
  }
}

/**
 * Pure function. First species whose word list contains one of the words.
 *
 * @example firstSpecies(['penguin', 'warrior'], SPECIES_WORDS) // 'penguin'
 */
function firstSpecies(words, table) {
  for (const w of words) for (const [species, list] of Object.entries(table)) if (list.includes(w)) return species
  return null
}

/**
 * Pure function. Chooses the species (and penguin kind) for a card: subtypes beat name words, species beat roles, roles beat the faction default.
 *
 * @param {object} card - {id, name, faction, subtypes}
 * @returns {{species:string, kind:string, aquatic:boolean, words:string[]}}
 * @example pickSpecies({id: 'x', name: 'Scout', faction: 'E', subtypes: ['Penguin', 'Rockhopper']}) // {species: 'penguin', kind: 'rockhopper', aquatic: false, words: [...]}
 * @example pickSpecies({id: 'y', name: 'Deep Thing', faction: 'A', subtypes: ['Horror']}).species // one of A's defaults, always the same for id 'y'
 */
export function pickSpecies(card) {
  const w = cardWords(card)
  const all = [...w.subtypes, ...w.name]
  let species = firstSpecies(w.subtypes, SPECIES_WORDS) || firstSpecies(w.subtypes, ROLE_SPECIES)
  if (!species && w.subtypes.some((s) => WEAK_PENGUIN_WORDS.includes(s))) species = 'penguin'
  if (!species) species = firstSpecies(w.name, SPECIES_WORDS) || firstSpecies(w.name, ROLE_SPECIES)
  const h = hashString(String(card.id))
  if (!species) {
    const list = FACTION_DEFAULTS[card.faction] || FACTION_DEFAULTS.N
    species = list[h % list.length]
  }
  const kind = all.find((x) => PENGUIN_KINDS.includes(x)) || PENGUIN_KINDS[h % PENGUIN_KINDS.length]
  return { species, kind, aquatic: AQUATIC.has(species), words: all }
}

/**
 * Near-pure function (consumes ctx RNG). Role and keyword gear flags for standing figures.
 *
 * @param {string[]} words - from pickSpecies
 * @param {string[]} kw - card keywords, lower-case
 * @returns {{staff:boolean, helmet:boolean, spear:boolean, shield:boolean, crown:boolean, scarf:boolean, plume:boolean}}
 * @example gearFlags(['penguin', 'warrior'], ['lance'], rng).spear // true
 */
export function gearFlags(words, kw, rng) {
  const has = (re) => words.some((x) => re.test(x)) || kw.some((x) => re.test(x))
  const g = {
    staff: has(/shaman|mage|wizard|priest|seer|oracle|witch|sage|druid/),
    helmet: has(/warden|guard|knight|paladin|warrior|raider|captain|lancer|champion|soldier|defender/),
    spear: has(/lance|spear|reach|raider|lancer|hunter/),
    shield: has(/warden|guard|knight|defender|steady|shield/),
    crown: has(/^king$|queen|lord|chief|monarch|emperor/) && rng.chance(0.6),
    scarf: false,
  }
  g.plume = g.helmet && rng.chance(0.6)
  g.scarf = !g.helmet && !g.crown ? rng.chance(0.55) : rng.chance(0.3)
  return g
}

/**
 * Near-pure function. Penguin silhouette facing right, about 100 units tall. `kind` picks the species markings.
 *
 * @param {string} kind - one of PENGUIN_KINDS
 * @param {object} gear - see gearFor
 * @returns {object} creature spec
 * @example drawPenguin(ctx, 'rockhopper', {scarf: true}) // creature spec
 */
function drawPenguin(ctx, kind, gear) {
  const c = coatOf(ctx.code)
  const g = gearFor(ctx, gear)
  const bodyD = 'M14,-78C30,-66 38,-40 32,-18C28,-6 20,0 6,0L-22,0C-32,-6 -38,-26 -34,-50C-31,-70 -22,-90 -6,-96C6,-102 18,-98 21,-88C22,-82 18,-80 14,-78Z'
  const bellyD = 'M16,-76C32,-64 36,-40 29,-19C25,-7 18,-3 8,-3C-2,-3 -8,-20 -8,-40C-8,-58 4,-70 16,-76Z'
  let out = g.behind
  out += path('M-30,-8L-50,8L-24,2Z', c.coat[2])
  out += body(ctx, 'M-14,0C-14,-5 8,-5 10,0C12,5 -2,6 -14,4Z', BEAK, '')
  out += body(ctx, 'M10,0C10,-5 30,-5 32,0C34,5 22,6 10,4Z', BEAK, '')
  out += body(ctx, bodyD, c.coat)
  out += path(bellyD, lin(ctx, c.belly, 0.2, 0, 0.8, 1))
  out += path('M-8,-40C-8,-58 4,-70 16,-76C20,-64 4,-58 4,-38C4,-20 10,-8 18,-5C12,-3 -8,-6 -8,-40Z', darken(c.belly[2], 0.25), 'opacity=".35"')
  let eyeCol
  let eyeRing = false
  if (kind === 'emperor' || kind === 'king') {
    const gold = kind === 'king' ? '#ff9a3a' : '#ffd23a'
    out += ellipse(8, -86, 12, 9, lin(ctx, [`${gold}@1`, `${gold}@0.0`], 0.1, 0.3, 0.9, 1), 'opacity=".95"')
    out += path('M4,-80C14,-74 26,-68 29,-52C20,-60 10,-62 0,-64Z', gold, 'opacity=".6"')
    out += ellipse(8, -87, 6, 4.5, mix(gold, '#ffffff', 0.4), 'opacity=".75"')
  } else if (kind === 'chinstrap') {
    out += ellipse(10, -86, 12, 10, '#ffffff')
    out += strokePath('M-5,-94C2,-80 12,-76 18,-78', '#10141c', 2.4)
  } else if (kind === 'gentoo') {
    out += path('M-6,-98C-2,-108 12,-106 14,-99C8,-101 2,-100 -6,-98Z', '#ffffff')
  } else if (kind === 'rockhopper' || kind === 'macaroni') {
    const plume = lin(ctx, ['#fff3a0', '#ffd23a', '#c8861a'], 0, 0, 1, 0)
    if (kind === 'rockhopper') {
      out += path(smooth([[16, -96], [4, -104], [-14, -108], [-34, -96], [-24, -98], [-10, -96], [2, -92]], true), plume)
      out += path(smooth([[16, -92], [2, -98], [-12, -98], [-28, -86], [-18, -90], [-8, -90]], true), plume, 'opacity=".9"')
    } else {
      out += path(smooth([[8, -98], [10, -112], [-6, -118], [-30, -108], [-14, -106], [0, -100]], true), plume)
    }
    eyeCol = '#e0203c'
  } else {
    eyeRing = true
  }
  out += eye(ctx, 9.5, -90, 3.6, eyeCol)
  if (eyeRing) out += circle(9.5, -90, 5.4, 'none', 'stroke="#ffffff" stroke-width="1.5"')
  out += body(ctx, 'M17,-91C27,-91 36,-87 46,-81.5C36,-77.5 26,-76.5 17,-78Z', BEAK, '')
  out += path('M18,-84.4C28,-84.4 38,-83.4 46,-81.5C36,-77.5 26,-76.5 18,-78Z', '#8a3a10', 'opacity=".3"')
  out += body(ctx, 'M-8,-70C-26,-62 -46,-42 -43,-22C-36,-32 -22,-42 -6,-52Z', c.coat)
  out += g.front + g.hat
  const tall = kind === 'emperor' ? 1.1 : kind === 'rockhopper' || kind === 'macaroni' ? 0.92 : 1
  return { inner: out, scale: 1.3 * tall, half: 44, height: 100, head: [4, -98], mouth: [40, -82], shoulder: [-8, -62], wingsDrawn: false, biped: true }
}

/**
 * Near-pure function. Runs the drawer for a species.
 *
 * @param {string} species - key of SPECIES_WORDS or 'shaman'
 * @returns {object} creature spec
 * @example drawSpecies(ctx, 'seal', {}, new Set(), 'adelie') // creature spec
 */
function drawSpecies(ctx, species, gear, kws, kind) {
  switch (species) {
    case 'seal': return drawSeal(ctx, false)
    case 'walrus': return drawSeal(ctx, true)
    case 'fox': return drawCanine(ctx, false)
    case 'wolf': return drawCanine(ctx, true)
    case 'bear': return drawBear(ctx)
    case 'skua': return drawSkua(ctx)
    case 'crab': return drawCrab(ctx)
    case 'orca': return drawCetacean(ctx, false)
    case 'whale': return drawCetacean(ctx, true)
    case 'squid': return drawSquid(ctx)
    case 'krill': return drawKrill(ctx)
    case 'eel': return drawEel(ctx)
    case 'golem': return drawGolem(ctx)
    case 'spirit': return drawSpirit(ctx)
    case 'imp': return drawImp(ctx, gear)
    case 'shaman': return drawShaman(ctx)
    case 'wyrm': return drawWyrm(ctx, gear, kws)
    default: return drawPenguin(ctx, kind, gear)
  }
}

/**
 * Near-pure function. Wraps local-unit artwork: ground shadow, then the art scaled and mirrored by ctx.sf, floated up by `lift`.
 *
 * @param {number} halfWidth - half the artwork's width in local units; sizes the shadow
 * @example placeCreature(ctx, '<g/>', 198, 1.2, 44, 0) // svg string
 */
export function placeCreature(ctx, inner, groundY, scale, halfWidth, lift = 0, cx = 160) {
  const shadow = groundShadow(ctx, cx, groundY + 1, halfWidth * scale, 0.55 / (1 + lift / LIFT_SHADOW_FADE))
  return shadow + group(inner, xf(cx, groundY - lift, 0, ctx.sf * scale, scale))
}

/**
 * Near-pure function. Draws the creature for a card at the centre of the design box.
 *
 * @param {object} ctx - drawing context (needs ctx.code = faction letter)
 * @param {object} card
 * @param {object} scene - from buildScene (groundY)
 * @returns {string} svg markup
 * @example drawCreature(ctx, {id: 'c1', name: 'Scout', faction: 'F', type: 'creature', subtypes: ['Penguin'], kw: []}, {groundY: 198}) // svg string
 */
export function drawCreature(ctx, card, scene) {
  const sp = pickSpecies(card)
  const kws = kwSet(card.kw || [])
  const gear = gearFlags(sp.words, (card.kw || []).map((k) => String(k).toLowerCase()), ctx.rng)
  ctx.sf = ctx.rng.sign()
  const spec = drawSpecies(ctx, sp.species, gear, kws, sp.kind)
  let inner = behindFx(ctx, kws, spec) + spec.inner + frontFx(ctx, kws, spec)
  if (kws.has('veil') && !spec.aquatic) inner = group(inner, `opacity="${VEIL_OPACITY}"`)
  return placeCreature(ctx, inner, scene.groundY, spec.scale, spec.half, spec.lift || 0)
}

