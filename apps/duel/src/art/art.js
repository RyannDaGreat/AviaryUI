/**
 * Procedural card art. `artSvg(card, {width, height})` returns a self-contained <svg> string, deterministic per card.id.
 * Pipeline: backdrop (scene.js) -> subject by card type (creatures / spells / relics / springs) -> foreground and weather -> rarity sparkle.
 */
import { DW, DH, n, group, path, rad, glow, rect, makeCtx, xf } from './kit.js'
import { hashString, makeRng } from './rng.js'
import { factionPalette } from './palette.js'
import { buildScene } from './scene.js'
import { drawCreature, pickSpecies } from './creatures.js'
import { drawSpell, drawEnchantment } from './spells.js'
import { drawRelic } from './relics.js'
import { drawSpring } from './springs.js'

const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, mythic: 3, legendary: 3 }
const SPARKLES_PER_RANK = 2
const ID_PREFIX_LENGTH = 5
const BASE36 = 36
const VIGNETTE_STRENGTH = 0.55

/**
 * Pure function. Rarity word to 0-3 (unknown words count as common).
 *
 * @example rarityRank('Rare') // 2
 * @example rarityRank(undefined) // 0
 */
export function rarityRank(rarity) {
  return RARITY_RANK[String(rarity || '').toLowerCase()] || 0
}

/**
 * Near-pure function. Four-point star glints and, for rare and above, a soft halo around the frame edge.
 *
 * @param {number} rank - 0 common .. 3 mythic
 * @example sparkles(ctx, 2) // svg string; '' for rank 0
 */
function sparkles(ctx, rank) {
  if (!rank) return ''
  const { rng, p } = ctx
  let out = ''
  for (let i = 0; i < rank * SPARKLES_PER_RANK; i++) {
    const x = rng.range(10, DW - 10)
    const y = rng.range(8, DH - 20)
    const r = rng.range(1.4, 2.4 + rank * 0.5)
    const col = i % 2 ? p.accent : '#ffffff'
    out += glow(ctx, x, y, r * 3, col, 0.5)
    out += path(`M${n(x)},${n(y - r * 2)}Q${n(x)},${n(y)} ${n(x + r * 2)},${n(y)}Q${n(x)},${n(y)} ${n(x)},${n(y + r * 2)}Q${n(x)},${n(y)} ${n(x - r * 2)},${n(y)}Q${n(x)},${n(y)} ${n(x)},${n(y - r * 2)}Z`, col, 'opacity=".95"')
  }
  if (rank >= 2) {
    const halo = rad(ctx, [`${p.light}@0`, [0.72, `${p.light}@0`], `${p.accent}@${rank === 3 ? 0.55 : 0.32}`], DW / 2, DH / 2, DW * 0.62)
    out += rect(-80, -80, DW + 160, DH + 160, halo)
  }
  return out
}

/**
 * Near-pure function. Darkening vignette so spell and relic subjects pop.
 *
 * @example vignette(ctx, 0.5) // svg string
 */
function vignette(ctx, strength) {
  const fill = rad(ctx, [`#000000@0`, [0.5, '#000000@0'], `#000000@${strength}`], DW / 2, DH / 2, DW * 0.7)
  return rect(-80, -80, DW + 160, DH + 160, fill)
}

/**
 * Pure function. Short id prefix unique to a card id, so many arts can share one document without gradient id clashes.
 *
 * @example idPrefix('c1') // 'a' + 5 base-36 chars, same for 'c1' every time
 */
export function idPrefix(id) {
  return 'a' + hashString(String(id)).toString(BASE36).padStart(ID_PREFIX_LENGTH, '0').slice(-ID_PREFIX_LENGTH)
}

/**
 * Near-pure function. Builds the art for a card as an <svg> string.
 *
 * @param {object} card - {id, name, faction, type, subtypes:[], kw:[], rarity}
 * @param {{width?:number, height?:number}} size - pixel size written on the <svg>; the viewBox is always 320x240 and crops (slice) for other shapes
 * @returns {string} svg markup
 *
 * @example artSvg({id: 'c1', name: 'Frost Scout', faction: 'F', type: 'creature', subtypes: ['Penguin'], kw: ['glide'], rarity: 'rare'}).startsWith('<svg') // true
 * @example artSvg(card) === artSvg(card) // true: deterministic
 */
export function artSvg(card, { width = DW, height = DH } = {}) {
  const code = card.faction in { F: 1, T: 1, A: 1, E: 1, K: 1 } ? card.faction : 'N'
  const rng = makeRng(hashString(String(card.id)))
  const ctx = makeCtx(factionPalette(code).colors, rng, idPrefix(card.id))
  ctx.code = code
  ctx.card = card
  const type = card.type || 'creature'
  const mirror = rng.chance(0.5)
  let scene
  let subject
  let dim = 0
  if (type === 'creature') {
    scene = buildScene(ctx, code, pickSpecies(card).aquatic)
    subject = drawCreature(ctx, card, scene)
  } else if (type === 'spring') {
    scene = buildScene(ctx, code, rng.chance(0.4))
    subject = drawSpring(ctx, card, scene)
  } else if (type === 'relic') {
    scene = buildScene(ctx, code, rng.chance(0.3))
    dim = VIGNETTE_STRENGTH
    subject = drawRelic(ctx, card, scene)
  } else if (type === 'enchantment') {
    scene = buildScene(ctx, code, rng.chance(0.4))
    dim = VIGNETTE_STRENGTH * 0.8
    subject = drawEnchantment(ctx, card, scene)
  } else {
    scene = buildScene(ctx, code, rng.chance(0.5))
    dim = VIGNETTE_STRENGTH
    subject = drawSpell(ctx, card, scene)
  }
  ctx.sf = 1
  const scenery = scene.back + (dim ? vignette(ctx, dim) : '') + subject + scene.front
  const stage = mirror ? group(scenery, xf(DW, 0, 0, -1, 1)) : scenery
  const glints = sparkles(ctx, rarityRank(card.rarity)) // built before <defs> is read: it registers gradients
  const defs = ctx.defs.length ? `<defs>${ctx.defs.join('')}</defs>` : ''
  const label = String(card.name || '').replace(/[<>&"]/g, '')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DW} ${DH}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}">${defs}${stage}${glints}</svg>`
}

