// =====================================================
// Retro Arcade Card Game UI (MakeCode Arcade compatible)
// FULL SCRIPT — Minimal changes applied (0102_11am_shadowfix)
// =====================================================

namespace SpriteKind {
    export const UI = SpriteKind.create()
    export const Unit = SpriteKind.create()
    export const Panel = SpriteKind.create()
    export const Hud = SpriteKind.create()
    export const Button = SpriteKind.create()
    export const FX = SpriteKind.create()
}

enum CardColor { RED, BLUE, YELLOW, GREEN, PURPLE, BLACK, BROWN }
enum CardType { UNIT, SKILL, STRUCT, EQUIP }
enum EquipSlot { WEAPON = 0, SHIELD = 1, ARMOR = 2, WEARABLE = 3 }

enum SkillId {
    FIREBALL = 1,
    RING_OF_FIRE = 2,
    ICE_BOLT = 3,
    ICE_BLOCK = 4,

    // Bookshelf struct skill (virtual skill card)
    BOOKSHELF_FIND = 101
}

enum Mode {
    MAIN,
    HAND_SELECT,
    P_UNIT_SELECT,
    E_UNIT_SELECT,
    PANEL_SELECT,
    END_TURN,
    POSITIONING,
    TARGET_SELECT,
    BROWSE_PILE
}

enum Region { DISCARD, HAND, DRAW }
enum PendingSkillSource { NONE, HAND, PANEL }

// ---------------- Screen ----------------
const SW = 160
const SH = 120

// ---------------- Sizes ----------------
const CARD_W = 22
const CARD_H = 30
const FRAME_W = 2

const HAND_MAX_SHOW = 5
const HAND_GAP = 3

const PILE_W = 12
const PILE_H = 30
const PILE_EDGE = 3
const PILE_MAX_LAYERS = 5
const DRAW_STACK_W = PILE_W + (PILE_MAX_LAYERS - 1) * PILE_EDGE

const DISCARD_W = PILE_W
const DISCARD_H = Math.idiv(CARD_H, 2)
const DISCARD_COL = 12

const UNIT_W = 23
const UNIT_H = 24
const MAX_FIELD_UNITS = 5

// Browser panel
const BROWSE_MAX_PER_ROW = 5
const BROWSE_MAX_SHOW = 10
const BROWSE_GAP_X = 3
const BROWSE_GAP_Y = 4

// ---------------- Layout ----------------
let LOCATION_MAX_MANA = 5
const REGION_GAP = 4
const HAND_SHIFT_X = -2

const DISCARD_X = 1
const DRAW_RIGHT_MARGIN = 1
const DRAW_X = SW - DRAW_RIGHT_MARGIN - DRAW_STACK_W

const HAND_LEFT = DISCARD_X + DISCARD_W + REGION_GAP + HAND_SHIFT_X
const HAND_RIGHT = DRAW_X - REGION_GAP + HAND_SHIFT_X
const HAND_W = HAND_RIGHT - HAND_LEFT

const ENEMY_SHIFT_UP = 13
const TOP_PILE_Y = 0 - ENEMY_SHIFT_UP
const TOP_ROW_Y = 0 - ENEMY_SHIFT_UP

const DRAW_PILE_Y_OFF = 3

const BOT_ROW_Y = SH - CARD_H - 2
const BOT_PILE_Y = SH - PILE_H - 2

// fields
const E_FIELD_Y = 38
const P_FIELD_Y = SH - CARD_H - 20

// ---------------- Turn ----------------
let roundFirstIsPlayer = true
let isPlayerTurn = true
let inSecondTurn = false
let currentTurnCap = 7
let firstSideSpent = 0
let secondSideSpent = 0

let endTurnTextVisible = true
const ENEMY_ACTION_DELAY = 800

// ---------------- Data ----------------
interface CardDef {
    id: number
    color: CardColor
    type: CardType
    cost: number
    artId: number
    requiresTarget?: boolean
    isSkill?: boolean
    artImg?: Image

    // equipment only
    equipSlot?: EquipSlot
    equipSkillCost?: number
    equipDesc?: string[]
}

interface UnitState {
    cardId: number
    hp: number
    def: number
    dmg: number
    defeated: boolean

    atkRdc: number
    atkRdcTurns: number

    skillIds: number[]
    manaSpentThisTurn: number
    manaCapThisTurn: number

    cd: { [key: number]: number }
    fieldSprite: Sprite

    // structs: permanently deactivate after first trigger
    structActive: boolean
}

// ---------------- State ----------------
let defs: CardDef[] = []

let mode = Mode.MAIN
let focusRowEnemy = true
let focusRegion: Region = Region.HAND

let pHandIndex = 0
let pUnitIndex = 0
let eUnitIndex = 0
let lastUnitX = Math.idiv(SW, 2)

// panel state
let panelOpen = false
let panelIsPlayer = true
let panelUnitIdx = 0
let panelSkillSel = 0
let panelScrollRow = 0
const SKILL_PANEL_COLS = 4
const SKILL_PANEL_ROWS_VISIBLE = 1

// piles/hands/fields
let pDraw: number[] = []
let pDiscard: number[] = []   // NEWEST at index 0
let pHand: number[] = []

let eDraw: number[] = []
let eDiscard: number[] = []   // NEWEST at index 0
let eHand: number[] = []

let pUnits: UnitState[] = []
let eUnits: UnitState[] = []

// enemy hero state (off-board) for spending mana on playing units, etc.
let eHero: UnitState = null

// equipment on hero (weapon, shield, armor, wearable)
let heroEquip: number[] = [0, 0, 0, 0]

// ---------------- UI Sprites ----------------
let pHandSprites: Sprite[] = []
let pDiscardSprite: Sprite
let pDrawSprite: Sprite
let eDiscardSprite: Sprite
let eDrawSprite: Sprite

let pUnitSprites: Sprite[] = []
let eUnitSprites: Sprite[] = []
let pUnitDots: Sprite[] = []
let eUnitDots: Sprite[] = []

// Mana counters
let enemyManaSprite: Sprite = null
let playerManaSprite: Sprite = null

let endTurnBtn: Sprite = null

let panelBg: Sprite = null
let panelShadow: Sprite = null
let panelCards: Sprite[] = []
let panelArrowUp: Sprite = null
let panelArrowDown: Sprite = null

// dashed glows (kept for now)
let selectGlow: Sprite = null
let targetGlow: Sprite = null
let selectPhase = 0
let targetPhase = 0
let selectVisible = false
let targetVisible = false

// positioning
let placingUnitIdx = -1

// targeting
let targetUnitIndices: number[] = []
let targetSel = 0

// pending skill
let pendingSkillSource: PendingSkillSource = PendingSkillSource.NONE
let pendingSkillId = 0
let pendingCasterIsPlayer = true
let pendingCasterIdx = 0
let pendingHandCardId = 0

// tooltip (player hover/hold + enemy narration)
let tipShadow: Sprite = null
let tipBg: Sprite = null
let enemyTipActive = false

// pile browsing
let browseList: number[] = []
let browseShowBacks = false
let browseIndex = 0
let browseOffset = 0
let browseFrom: Region = Region.DISCARD

// "hold A for tooltip"
const A_HOLD_MS = 364
let aHoldStart = 0
let aHoldActive = false
let aHoldDidTooltip = false

// dirty flags
let unitsDirty = true
let handsDirty = true
let pilesDirty = true
function markUnitsDirty() { unitsDirty = true }
function markHandsDirty() { handsDirty = true }
function markPilesDirty() { pilesDirty = true }

// ---------------- Your skill art assets ----------------
const FIREBALL_ICON = assets.image`fireball`
const ICEBOLT_ICON = assets.image`IceBolt`
const BOOKSHELF_ICON = assets.image`bookshelf`

// =====================================================
// 02: PALETTE + UI PRIMITIVES (card frames, art, tooltip)
// =====================================================

// ---------------- Colors (indices) ----------------
const COL_WHITE = 1
const COL_BLACK = 15

const COL_HP_GREEN = 4
const COL_HP_RED = 2
const COL_PANEL_BG = 12
const COL_PANEL_SHADOW = 11

// mana "gold"
const COL_MANA = 14

const COL_GAME_BG = 1
const COL_CARD_BG_DEFAULT = 10
const COL_CARD_BG_DISABLED = 11

const COL_HP_STRUCT = 12
const COL_EQUIP = 9

const COL_FRAME_HERO = 14
const COL_FRAME_UNIT = 15 // FIX: unit frame black

// ---------------- Card shadows (rectangular, 1px offset) ----------------
// User: dark gray is 11
const COL_CARD_SHADOW = 11
const SHADOW_DX = 1
const SHADOW_DY = 1

let shadowOwner: Sprite[] = []
let shadowSprite: Sprite[] = []

function shadowIndexOf(s: Sprite): number {
    for (let i = 0; i < shadowOwner.length; i++) if (shadowOwner[i] == s) return i
    return -1
}
function shadowGet(s: Sprite): Sprite {
    const idx = shadowIndexOf(s)
    return (idx >= 0) ? shadowSprite[idx] : null
}
function shadowSet(s: Sprite, sh: Sprite) {
    const idx = shadowIndexOf(s)
    if (idx >= 0) shadowSprite[idx] = sh
    else { shadowOwner.push(s); shadowSprite.push(sh) }
}
function shadowRemove(s: Sprite) {
    const idx = shadowIndexOf(s)
    if (idx < 0) return
    if (shadowSprite[idx]) shadowSprite[idx].destroy()
    shadowOwner.removeAt(idx)
    shadowSprite.removeAt(idx)
}

function makeRectShadowImage(w: number, h: number): Image {
    const img = image.create(w, h)
    img.fill(0)
    img.fillRect(0, 0, w, h, COL_CARD_SHADOW)
    return img
}

function ensureCardShadow(card: Sprite): Sprite {
    let sh = shadowGet(card)
    if (!sh) {
        sh = sprites.create(makeRectShadowImage(card.width, card.height), SpriteKind.UI)
        sh.setFlag(SpriteFlag.Ghost, true)
        shadowSet(card, sh)
    }
    return sh
}

function syncCardShadow(card: Sprite) {
    // avoid creating shadows for never-used hidden sprites
    const sh0 = shadowGet(card)
    const isInv = (card.flags & sprites.Flag.Invisible) ? true : false
    if (isInv && !sh0) return

    const sh = ensureCardShadow(card)

    if (sh.width != card.width || sh.height != card.height) {
        sh.setImage(makeRectShadowImage(card.width, card.height))
    }

    sh.left = card.left + SHADOW_DX
    sh.top = card.top + SHADOW_DY
    sh.z = card.z - 1
    sh.setFlag(SpriteFlag.Invisible, isInv)
}

function hideCardShadowIfExists(card: Sprite) {
    const sh = shadowGet(card)
    if (sh) sh.setFlag(SpriteFlag.Invisible, true)
}

// ---------------- Utils ----------------
function clamp(i: number, n: number) {
    if (n <= 0) return 0
    if (i < 0) return 0
    if (i > n - 1) return n - 1
    return i
}

function shuffle(arr: number[]) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.randomRange(0, i)
        const t = arr[i]
        arr[i] = arr[j]
        arr[j] = t
    }
}

function defById(id: number): CardDef {
    for (let i = 0; i < defs.length; i++) if (defs[i].id == id) return defs[i]
    return defs[0]
}

function computeHandGap(show: number): number {
    let gap = HAND_GAP
    if (show > 1) {
        const maxGap = Math.idiv(HAND_W - show * CARD_W, show - 1)
        gap = Math.min(HAND_GAP, Math.max(0, maxGap))
    }
    return gap
}

function rightAlignX(text: string, rightX: number): number {
    return rightX - text.length * 6
}

function removeFirstId(arr: number[], id: number): boolean {
    for (let i = 0; i < arr.length; i++) {
        if (arr[i] == id) { arr.removeAt(i); return true }
    }
    return false
}

// NEW: discard piles are "newest at index 0"
function discardAdd(isPlayer: boolean, id: number) {
    if (isPlayer) pDiscard.insertAt(0, id)
    else eDiscard.insertAt(0, id)
    markPilesDirty()
}

function backColor(c: CardColor): number {
    if (c == CardColor.RED) return 2
    if (c == CardColor.BLUE) return 3
    if (c == CardColor.YELLOW) return 4
    if (c == CardColor.GREEN) return 5
    if (c == CardColor.PURPLE) return 6
    if (c == CardColor.BLACK) return 15
    if (c == CardColor.BROWN) return COL_EQUIP
    return 0
}

function frameColor(def: CardDef): number {
    if (def.type == CardType.EQUIP) return COL_EQUIP
    if (def.type == CardType.UNIT) return (def.id == 11) ? COL_FRAME_HERO : COL_FRAME_UNIT
    if (def.type == CardType.STRUCT) return backColor(def.color)
    return backColor(def.color)
}

// ---------------- Names ----------------
function unitNameByCardId(cardId: number): string {
    if (cardId == 11) return "Hero"
    if (cardId == 12) return "Rat"
    if (cardId == 13) return "Cat"
    if (cardId == 14) return "Dog"
    return "Unit"
}
function equipNameByCardId(cardId: number): string {
    if (cardId == 31) return "Sword"
    if (cardId == 32) return "Shield"
    return "Equip"
}
function structNameByCardId(cardId: number): string {
    if (cardId == 21) return "Bookshelf"
    return "Struct"
}
function skillName(id: number): string {
    if (id == SkillId.FIREBALL) return "Fireball"
    if (id == SkillId.RING_OF_FIRE) return "Ring of Fire"
    if (id == SkillId.ICE_BOLT) return "Ice Bolt"
    if (id == SkillId.ICE_BLOCK) return "Ice Block"
    if (id == SkillId.BOOKSHELF_FIND) return "Find Skill"
    return "Skill"
}

// ---------------- STRUCT / helpers ----------------
function maxHpFor(def: CardDef): number {
    if (def.type == CardType.UNIT) return (def.id == 11) ? 9 : def.cost
    if (def.type == CardType.STRUCT) return def.artId // struct maxHP stored in artId
    return 0
}
function isStructCard(id: number): boolean { return defById(id).type == CardType.STRUCT }
function isUnitCard(id: number): boolean { return defById(id).type == CardType.UNIT }

// ---------------- Art (UNIVERSAL) ----------------
function drawArt(img: Image, w: number, h: number, def: CardDef, innerBg: number) {
    const artY = 9
    const artH = h - 11
    img.fillRect(FRAME_W, artY, w - 2 * FRAME_W, artH, innerBg)

    if (def.artImg) {
        img.drawImage(def.artImg, Math.idiv(w - 16, 2), artY + Math.idiv(artH - 16, 2))
        return
    }

    const cx = Math.idiv(w, 2)
    const cy = Math.idiv(h, 2) + 2
    const ink = COL_BLACK
    const accent = frameColor(def)

    if (def.color == CardColor.RED) {
        img.drawCircle(cx, cy, 7, accent)
        img.drawCircle(cx, cy, 6, accent)
    } else if (def.color == CardColor.BLUE) {
        img.fillRect(cx - 6, cy - 7, 12, 16, accent)
        img.drawRect(cx - 6, cy - 7, 12, 16, ink)
    } else if (def.color == CardColor.YELLOW) {
        img.fillCircle(cx, cy, 7, accent)
        img.drawCircle(cx, cy, 7, ink)
    } else if (def.color == CardColor.GREEN) {
        img.fillTriangle(cx, cy - 9, cx - 8, cy + 9, cx + 8, cy + 9, accent)
        img.drawLine(cx, cy - 9, cx, cy + 9, ink)
    } else if (def.color == CardColor.PURPLE) {
        img.drawCircle(cx, cy, 7, accent)
        img.drawLine(cx - 5, cy - 5, cx + 5, cy + 5, ink)
        img.drawLine(cx + 5, cy - 5, cx - 5, cy + 5, ink)
    } else {
        img.fillCircle(cx, cy, 6, COL_BLACK)
        img.drawCircle(cx, cy, 6, ink)
        img.fillCircle(cx - 2, cy, 1, COL_WHITE)
        img.fillCircle(cx + 2, cy, 1, COL_WHITE)
    }
}

// ---------------- Card Images ----------------
function drawCostBold(img: Image, cost: number) {
    img.print(cost + "", 2, 2, COL_BLACK)
    img.print(cost + "", 3, 2, COL_BLACK)
}

function drawHandHpBold(img: Image, hp: number) {
    const s = "" + hp
    const x = rightAlignX(s, CARD_W - 2)
    img.print(s, x, 2, COL_HP_GREEN)
    img.print(s, x + 1, 2, COL_HP_GREEN)
}

// cooldown mark on SKILL cards top-right
function drawSkillCooldownMark(img: Image, cd: number) {
    if (cd <= 0) return
    if (cd >= 2) {
        img.fillCircle(CARD_W - 4, 4, 3, 3)
    } else {
        img.fillCircle(CARD_W - 4, 4, 2, 3)
    }
}

function makeCardFront(def: CardDef, innerBg: number, skillCd?: number): Image {
    const img = image.create(CARD_W, CARD_H)
    img.fill(innerBg)

    const fr = frameColor(def)
    for (let k = 0; k < FRAME_W; k++) img.drawRect(k, k, CARD_W - 2 * k, CARD_H - 2 * k, fr)

    drawCostBold(img, def.cost)

    if (def.type == CardType.UNIT) {
        drawHandHpBold(img, maxHpFor(def))
    } else {
        if (skillCd) drawSkillCooldownMark(img, skillCd)
    }

    drawArt(img, CARD_W, CARD_H, def, innerBg)
    return img
}

function makeCardBack(def: CardDef, w: number, h: number): Image {
    const img = image.create(w, h)
    let back = backColor(def.color)
    if (def.type == CardType.UNIT) back = COL_BLACK
    if (def.type == CardType.EQUIP) back = COL_EQUIP
    img.fill(back)
    return img
}

function makePileImageFromOrder(ids: number[], playerDraw: boolean): Image {
    const layers = Math.min(ids.length, PILE_MAX_LAYERS)
    const w = PILE_W + (layers - 1) * PILE_EDGE
    const img = image.create(w, PILE_H)
    img.fill(0)

    for (let li = layers - 1; li >= 0; li--) {
        const id = ids[li]
        const def = defById(id)
        const back = makeCardBack(def, PILE_W, PILE_H)
        const offX = li * PILE_EDGE

        let offY = 0
        if (li == 1 || li == 2) offY = 1
        else if (li >= 3) offY = 2
        if (!playerDraw) offY = -offY

        img.drawImage(back, offX, offY)
    }
    return img
}

function makeDiscardTomb(): Image {
    const w = DISCARD_W
    const h = DISCARD_H
    const img = image.create(w, h)
    img.fill(0)

    const r = 3
    img.fillRect(0, r, w, h - r, DISCARD_COL)
    img.fillCircle(r, r, r, DISCARD_COL)
    img.fillCircle(w - 1 - r, r, r, DISCARD_COL)
    img.fillRect(r, 0, w - 2 * r, r + 1, DISCARD_COL)
    return img
}

// ---------------- Dashed Glow (kept) ----------------
function makeDashedGlow(w: number, h: number, phase: number, col: number): Image {
    const img = image.create(w, h)
    img.fill(0)

    const dash = 5
    const gap = 2
    const step = dash + gap
    const offset = phase % step

    for (let x = 0; x < w; x++) {
        const t = (x + offset) % step
        if (t < dash) img.setPixel(x, 0, col)
    }
    for (let x = 0; x < w; x++) {
        const t = (x + offset) % step
        if (t < dash) img.setPixel(x, h - 1, col)
    }
    for (let y = 0; y < h; y++) {
        const t = (y + offset) % step
        if (t < dash) img.setPixel(0, y, col)
    }
    for (let y = 0; y < h; y++) {
        const t = (y + offset) % step
        if (t < dash) img.setPixel(w - 1, y, col)
    }
    return img
}

function showSelectGlowRect(x: number, y: number, w: number, h: number) {
    if (w < 1) w = 1
    if (h < 1) h = 1
    selectGlow.setImage(makeDashedGlow(w, h, selectPhase, COL_MANA))
    selectGlow.left = x
    selectGlow.top = y
    selectVisible = true
    selectGlow.setFlag(SpriteFlag.Invisible, false)
}
function hideSelectGlow() {
    selectVisible = false
    selectGlow.setFlag(SpriteFlag.Invisible, true)
}

function showTargetGlowSprite(s: Sprite) {
    targetGlow.setImage(makeDashedGlow(s.width + 6, s.height + 6, targetPhase, COL_MANA))
    targetGlow.left = s.left - 3
    targetGlow.top = s.top - 3
    targetVisible = true
    targetGlow.setFlag(SpriteFlag.Invisible, false)
}
function hideTargetGlow() {
    targetVisible = false
    targetGlow.setFlag(SpriteFlag.Invisible, true)
}

// ---------------- Tooltip helpers ----------------
function longestLen(lines: string[]): number {
    let m = 0
    for (let i = 0; i < lines.length; i++) if (lines[i].length > m) m = lines[i].length
    return m
}

function printSegment(img: Image, s: string, x: number, y: number, col: number, bold: boolean): number {
    if (s.length <= 0) return x
    if (bold) {
        img.print(s, x, y, col)
        img.print(s, x + 1, y, col)
    } else {
        img.print(s, x, y, col)
    }
    return x + s.length * 6
}

function printNameAndRestBoldName(img: Image, full: string, x: number, y: number, nameCol: number, restCol: number) {
    let cut = full.length
    const br = full.indexOf("[")
    if (br >= 0) cut = Math.min(cut, br)

    const name = full.substr(0, cut)
    const rest = full.substr(cut)

    let xx = x
    xx = printSegment(img, name, xx, y, nameCol, true)
    printSegment(img, rest, xx, y, restCol, false)
}

function printLineWithBoldToken(img: Image, line: string, token: string, x: number, y: number, col: number) {
    const idx = line.indexOf(token)
    if (idx < 0) {
        img.print(line, x, y, col)
        return
    }
    const a = line.substr(0, idx)
    const b = token
    const c = line.substr(idx + token.length)

    let xx = x
    xx = printSegment(img, a, xx, y, col, false)
    xx = printSegment(img, b, xx, y, col, true)
    printSegment(img, c, xx, y, col, false)
}

function showTooltipLines(title: string, titleCol: number, lines: string[], forceWhenEnemyTurn?: boolean, boldNameInTitle?: boolean, boldTokenInLines?: string[]) {
    if (!isPlayerTurn && !forceWhenEnemyTurn) return

    const padX = 3
    const padY = 2
    const lineH = 9

    const all: string[] = []
    if (title && title.length > 0) all.push(title)
    for (let i = 0; i < lines.length; i++) all.push(lines[i])

    const maxChars = (all.length > 0) ? longestLen(all) : 1
    const w = Math.min(SW - 6, padX * 2 + maxChars * 6 + 2)
    const h = padY * 2 + all.length * lineH

    const bgImg = image.create(w, h)
    bgImg.fill(COL_CARD_BG_DEFAULT)
    bgImg.drawRect(0, 0, w, h, COL_BLACK)

    const shImg = image.create(w, h)
    shImg.fill(COL_BLACK)

    let row = 0
    if (title && title.length > 0) {
        if (boldNameInTitle) {
            printNameAndRestBoldName(bgImg, title, padX, padY, titleCol, titleCol)
        } else {
            bgImg.print(title, padX, padY, titleCol)
        }
        row = 1
    }

    for (let i = 0; i < lines.length; i++) {
        const yy = padY + (row + i) * lineH
        const token = (boldTokenInLines && i < boldTokenInLines.length) ? boldTokenInLines[i] : ""
        if (token && token.length > 0) {
            printLineWithBoldToken(bgImg, lines[i], token, padX, yy, COL_BLACK)
        } else {
            bgImg.print(lines[i], padX, yy, COL_BLACK)
        }
    }

    tipShadow.setImage(shImg)
    tipBg.setImage(bgImg)

    tipShadow.left = 4 + 1
    tipShadow.top = 0 + 1
    tipBg.left = 4
    tipBg.top = 0

    tipShadow.setFlag(SpriteFlag.Invisible, false)
    tipBg.setFlag(SpriteFlag.Invisible, false)
}

function hideTooltip() {
    enemyTipActive = false
    tipShadow.setFlag(SpriteFlag.Invisible, true)
    tipBg.setFlag(SpriteFlag.Invisible, true)
}

// Enemy battle: NO "Enemy" title row, only message line.
function enemySayBattle(msg: string, boldToken: string = "") {
    enemyTipActive = true
    showTooltipLines("", COL_BLACK, [msg], true, false, [boldToken])
}
function enemySayExploring(msg: string, boldToken: string = "") {
    enemyTipActive = true
    showTooltipLines("Exploring", COL_BLACK, [msg], true, false, [boldToken])
}

// =====================================================
// 03: DATABASE - card defs, deck building, unit factory
// =====================================================

function pushDef(id: number, color: CardColor, type: CardType, cost: number, artId: number, requiresTarget?: boolean, artImg?: Image) {
    defs.push({
        id: id, color: color, type: type, cost: cost, artId: artId,
        requiresTarget: requiresTarget,
        isSkill: type == CardType.SKILL,
        artImg: artImg
    })
}

function buildDefs() {
    defs = []

    // skills
    pushDef(1, CardColor.RED, CardType.SKILL, 2, 1, true, FIREBALL_ICON)
    pushDef(2, CardColor.RED, CardType.SKILL, 4, 2, false, undefined)
    pushDef(3, CardColor.BLUE, CardType.SKILL, 2, 3, true, ICEBOLT_ICON)
    pushDef(4, CardColor.BLUE, CardType.SKILL, 3, 4, false, undefined)

    // extra skills
    pushDef(5, CardColor.YELLOW, CardType.SKILL, 3, 5, false)
    pushDef(6, CardColor.YELLOW, CardType.SKILL, 1, 6, false)
    pushDef(7, CardColor.GREEN, CardType.SKILL, 2, 7, false)
    pushDef(8, CardColor.GREEN, CardType.SKILL, 1, 8, false)
    pushDef(9, CardColor.PURPLE, CardType.SKILL, 2, 9, false)
    pushDef(10, CardColor.PURPLE, CardType.SKILL, 4, 10, false)

    // units
    pushDef(11, CardColor.BLACK, CardType.UNIT, 4, 11, false) // hero
    pushDef(12, CardColor.BLACK, CardType.UNIT, 1, 12, false) // rat
    pushDef(13, CardColor.BLACK, CardType.UNIT, 2, 13, false) // cat
    pushDef(14, CardColor.BLACK, CardType.UNIT, 3, 14, false) // dog

    // STRUCT: Bookshelf (cost 3, HP 4) stored in artId
    pushDef(21, CardColor.YELLOW, CardType.STRUCT, 3, 4, false, BOOKSHELF_ICON)

    // Bookshelf "Find Skill" virtual skill card
    pushDef(SkillId.BOOKSHELF_FIND, CardColor.YELLOW, CardType.SKILL, 2, 101, false, BOOKSHELF_ICON)

    // EQUIPMENT
    pushDef(31, CardColor.BROWN, CardType.EQUIP, 3, 31, true) // Sword USE requires target
    defs[defs.length - 1].equipSlot = EquipSlot.WEAPON
    defs[defs.length - 1].equipSkillCost = 2
    defs[defs.length - 1].equipDesc = ["[2] deal 2 ATK"]

    pushDef(32, CardColor.BROWN, CardType.EQUIP, 2, 32, false)
    defs[defs.length - 1].equipSlot = EquipSlot.SHIELD
    defs[defs.length - 1].equipSkillCost = 1
    defs[defs.length - 1].equipDesc = ["[1] gain 2 DEF"]
}

// Skill lists: rule "units cannot have skills costing over their own cost"
function randomSkillListForUnit(maxCost: number): number[] {
    const pool: number[] = []
    for (let i = 0; i < defs.length; i++) {
        const d = defs[i]
        if (d.type == CardType.SKILL && d.id != SkillId.BOOKSHELF_FIND && d.cost <= maxCost) pool.push(d.id)
    }
    shuffle(pool)
    const n = Math.randomRange(2, 6)
    const skills: number[] = []
    for (let i = 0; i < n && i < pool.length; i++) skills.push(pool[i])
    return skills
}

function makeUnitFromCardId(cardId: number): UnitState {
    const def = defById(cardId)
    const isHero = (cardId == 11)

    let skills: number[] = []
    if (def.type == CardType.STRUCT) {
        skills = [SkillId.BOOKSHELF_FIND]
    } else if (def.type == CardType.UNIT) {
        skills = randomSkillListForUnit(def.cost)
    }

    return {
        cardId: cardId,
        hp: (def.type == CardType.STRUCT) ? maxHpFor(def) : (isHero ? 9 : def.cost),
        def: 0, dmg: 0, defeated: false,

        atkRdc: 0, atkRdcTurns: 0,

        skillIds: skills,

        manaSpentThisTurn: 0,
        manaCapThisTurn: LOCATION_MAX_MANA,

        cd: {},
        fieldSprite: null,

        structActive: true
    }
}

function makeHeroUnit(): UnitState { return makeUnitFromCardId(11) }
function makeAnimalUnit(cost: number): UnitState {
    if (cost == 1) return makeUnitFromCardId(12)
    if (cost == 2) return makeUnitFromCardId(13)
    return makeUnitFromCardId(14)
}

function drawOne(isPlayer: boolean) {
    const draw = isPlayer ? pDraw : eDraw
    const hand = isPlayer ? pHand : eHand

    if (draw.length <= 0) return
    const id = draw.shift()

    if (hand.length >= 9) {
        discardAdd(isPlayer, id)
    } else {
        hand.push(id)
        markHandsDirty()
        markPilesDirty()
    }
}

function enemyHasUnitsAnywhere(): boolean {
    for (let i = 0; i < eUnits.length; i++) {
        const d = defById(eUnits[i].cardId)
        if (d.type == CardType.UNIT) return true
    }
    for (let i = 0; i < eHand.length; i++) if (isUnitCard(eHand[i])) return true
    return false
}

function isExploreMode(): boolean {
    return !enemyHasUnitsAnywhere()
}

// =====================================================
// 04: CORE - combat, mana, skills, explore rules, resolve
// =====================================================

function effectiveLife(u: UnitState): number { return u.hp + u.def - u.dmg }

function updateDefeatFlags() {
    for (let i = 0; i < pUnits.length; i++) {
        const d = defById(pUnits[i].cardId)
        const life = effectiveLife(pUnits[i])
        pUnits[i].defeated = (d.type == CardType.STRUCT) ? (life < 0) : (life <= 0)
    }
    for (let i = 0; i < eUnits.length; i++) {
        const d = defById(eUnits[i].cardId)
        const life = effectiveLife(eUnits[i])
        eUnits[i].defeated = (d.type == CardType.STRUCT) ? (life < 0) : (life <= 0)
    }
}

function dealATK(caster: UnitState, target: UnitState, baseAtk: number) {
    const dmg = Math.max(0, baseAtk - Math.max(0, caster.atkRdc))
    target.dmg += dmg
    updateDefeatFlags()
}
function dealSPL(target: UnitState, spl: number) {
    target.dmg += Math.max(0, spl)
    updateDefeatFlags()
}

// Round projectile
function makeRoundProjectile(col: number): Image {
    const img = image.create(6, 6)
    img.fill(0)
    img.fillCircle(3, 3, 2, col)
    return img
}
function spawnProjectileRound(col: number, from: Sprite, to: Sprite) {
    const p = sprites.create(makeRoundProjectile(col), SpriteKind.FX)
    p.z = 95
    p.setPosition(from.x, from.y)
    p.lifespan = 280
    p.vx = Math.idiv((to.x - from.x) * 1000, 280)
    p.vy = Math.idiv((to.y - from.y) * 1000, 280)
}

// Random skill of any color (exclude BOOKSHELF_FIND itself)
function randomAnySkillId(): number {
    const pool: number[] = []
    for (let i = 0; i < defs.length; i++) {
        const d = defs[i]
        if (d.type == CardType.SKILL && d.id != SkillId.BOOKSHELF_FIND) pool.push(d.id)
    }
    if (pool.length <= 0) return SkillId.FIREBALL
    return pool[Math.randomRange(0, pool.length - 1)]
}

function applySkillEffect(skillId: number, casterIsPlayer: boolean, casterIdx: number, targetIdx: number) {
    const casterList = casterIsPlayer ? pUnits : eUnits
    const enemies = casterIsPlayer ? eUnits : pUnits

    if (casterIdx < 0 || casterIdx >= casterList.length) return
    const caster = casterList[casterIdx]

    const casterSpr = casterIsPlayer ? pUnitSprites[casterIdx] : eUnitSprites[casterIdx]

    // Bookshelf: [2] add a random skill card to owner's hand (then deactivate struct)
    if (skillId == SkillId.BOOKSHELF_FIND) {
        const sid = randomAnySkillId()
        const ownerHand = casterIsPlayer ? pHand : eHand
        if (ownerHand.length >= 9) {
            discardAdd(casterIsPlayer, sid)
        } else {
            ownerHand.push(sid)
            markHandsDirty()
            markPilesDirty()
        }
        return
    }

    // Sword equip use (id 31): deal 2 ATK to target
    if (skillId == 31) {
        if (targetIdx < 0 || targetIdx >= enemies.length) return
        const tgtSpr = casterIsPlayer ? eUnitSprites[targetIdx] : pUnitSprites[targetIdx]
        if (casterSpr && tgtSpr) spawnProjectileRound(15, casterSpr, tgtSpr)
        dealATK(caster, enemies[targetIdx], 2)
        return
    }

    if (skillId == SkillId.FIREBALL) {
        if (targetIdx < 0 || targetIdx >= enemies.length) return
        const tgtSpr = casterIsPlayer ? eUnitSprites[targetIdx] : pUnitSprites[targetIdx]
        if (casterSpr && tgtSpr) spawnProjectileRound(2, casterSpr, tgtSpr)

        dealATK(caster, enemies[targetIdx], 3)
        const left = targetIdx - 1
        const right = targetIdx + 1
        if (left >= 0 && left < enemies.length) dealSPL(enemies[left], 1)
        if (right >= 0 && right < enemies.length) dealSPL(enemies[right], 1)
        return
    }

    if (skillId == SkillId.RING_OF_FIRE) {
        for (let i = 0; i < enemies.length; i++) dealSPL(enemies[i], 3)
        return
    }

    if (skillId == SkillId.ICE_BOLT) {
        if (targetIdx < 0 || targetIdx >= enemies.length) return
        const tgtSpr2 = casterIsPlayer ? eUnitSprites[targetIdx] : pUnitSprites[targetIdx]
        if (casterSpr && tgtSpr2) spawnProjectileRound(3, casterSpr, tgtSpr2)

        dealATK(caster, enemies[targetIdx], 2)
        enemies[targetIdx].atkRdc = Math.max(enemies[targetIdx].atkRdc, 2)
        enemies[targetIdx].atkRdcTurns = Math.max(enemies[targetIdx].atkRdcTurns, 2)
        return
    }

    if (skillId == SkillId.ICE_BLOCK) {
        caster.def += 5
        updateDefeatFlags()
        return
    }
}

// ---------------- Resolve Phase ----------------
function resolveOneUnit(u: UnitState) {
    const def = defById(u.cardId)
    if (def.type == CardType.STRUCT) {
        if (effectiveLife(u) < 0) {
            u.defeated = true
            return
        }
        u.hp = maxHpFor(def)
        u.def = 0
        u.dmg = 0
        return
    }

    if (u.dmg > u.def) u.hp = u.hp + u.def - u.dmg
    if (u.hp > 9) u.hp = 9
    if (u.hp < 0) u.hp = 0
    u.def = 0
    u.dmg = 0
}

function resolvePhase() {
    updateDefeatFlags()

    for (let i = pUnits.length - 1; i >= 0; i--) {
        if (pUnits[i].defeated) {
            discardAdd(true, pUnits[i].cardId)
            pUnits.removeAt(i)
        }
    }
    for (let i = eUnits.length - 1; i >= 0; i--) {
        if (eUnits[i].defeated) {
            discardAdd(false, eUnits[i].cardId)
            eUnits.removeAt(i)
        }
    }

    for (let i = 0; i < pUnits.length; i++) resolveOneUnit(pUnits[i])
    for (let i = 0; i < eUnits.length; i++) resolveOneUnit(eUnits[i])

    updateDefeatFlags()

    for (let i = 0; i < pUnits.length; i++) pUnits[i].manaSpentThisTurn = 0
    for (let i = 0; i < eUnits.length; i++) eUnits[i].manaSpentThisTurn = 0
    if (eHero) eHero.manaSpentThisTurn = 0

    markUnitsDirty()
    markPilesDirty()
    renderAll()
}

// ---------------- Mana / Turn ----------------
function maxSpent(list: UnitState[]): number {
    let m = 0
    for (let i = 0; i < list.length; i++) if (list[i].manaSpentThisTurn > m) m = list[i].manaSpentThisTurn
    return m
}

function makeManaCounterSingle(value: number, bg: number): Image {
    const w = 10
    const h = 10
    const img = image.create(w, h)
    img.fill(bg)

    let v = value
    if (v < 0) v = 0
    if (v > 9) v = 9

    const s = "" + v
    const x = rightAlignX(s, w - 1)
    img.print(s, x, 2, COL_MANA)
    img.print(s, x + 1, 2, COL_MANA)
    return img
}

function makeManaBlocksSpent(spent: number): Image {
    const imgH = 10
    const img = image.create(UNIT_W, imgH)
    img.fill(0)

    let s = spent
    if (s < 0) s = 0
    if (s > 9) s = 9

    const blockW = 2
    const gap = 1

    function drawRow(count: number, y: number) {
        if (count <= 0) return
        const totalW = count * blockW + Math.max(0, count - 1) * gap
        const startX = Math.idiv(UNIT_W - totalW, 2)
        for (let i = 0; i < count; i++) {
            const x = startX + i * (blockW + gap)
            img.fillRect(x, y, 2, 2, COL_MANA)
        }
    }

    if (s <= 5) drawRow(s, 4)
    else if (s <= 8) { drawRow(4, 2); drawRow(s - 4, 6) }
    else { drawRow(5, 2); drawRow(4, 6) }

    return img
}

function updateManaCounters() {
    const pSpent = (pUnits.length > 0) ? pUnits[0].manaSpentThisTurn : 0
    const eSpent = (eHero) ? eHero.manaSpentThisTurn : maxSpent(eUnits)

    const P_ACCENT = roundFirstIsPlayer ? 2 : 3
    const E_ACCENT = roundFirstIsPlayer ? 3 : 2

    const pBg = isPlayerTurn ? P_ACCENT : 11
    const eBg = isPlayerTurn ? 11 : E_ACCENT

    playerManaSprite.setImage(makeManaCounterSingle(pSpent, pBg))
    enemyManaSprite.setImage(makeManaCounterSingle(eSpent, eBg))

    const midY = Math.idiv(E_FIELD_Y + P_FIELD_Y, 2)
    const totalH = enemyManaSprite.height + 1 + playerManaSprite.height
    const topY = midY - Math.idiv(totalH, 2)

    const x = SW - enemyManaSprite.width
    enemyManaSprite.left = x
    enemyManaSprite.top = topY

    playerManaSprite.left = x
    playerManaSprite.top = topY + enemyManaSprite.height + 1
}

function updateUnitDots() {
    for (let i = 0; i < pUnits.length; i++) {
        const d = pUnitDots[i]
        if (!d || !pUnitSprites[i]) continue
        d.setImage(makeManaBlocksSpent(pUnits[i].manaSpentThisTurn))
        d.left = pUnitSprites[i].left + 1
        d.top = pUnitSprites[i].bottom - 2
    }
    for (let i = 0; i < eUnits.length; i++) {
        const d = eUnitDots[i]
        if (!d || !eUnitSprites[i]) continue
        d.setImage(makeManaBlocksSpent(eUnits[i].manaSpentThisTurn))
        d.left = eUnitSprites[i].left + 1
        d.top = eUnitSprites[i].bottom - 2
    }
}

function spendManaOnUnit(isPlayer: boolean, unitIdx: number, cost: number): boolean {
    if (isPlayer != isPlayerTurn) return false
    const list = isPlayer ? pUnits : eUnits
    if (unitIdx < 0 || unitIdx >= list.length) return false
    const u = list[unitIdx]
    if (u.manaSpentThisTurn + cost > u.manaCapThisTurn) return false
    u.manaSpentThisTurn += cost
    updateManaCounters()
    updateUnitDots()
    return true
}
function canPayManaOnUnit(isPlayer: boolean, unitIdx: number, cost: number): boolean {
    const list = isPlayer ? pUnits : eUnits
    if (unitIdx < 0 || unitIdx >= list.length) return false
    const u = list[unitIdx]
    return (u.manaSpentThisTurn + cost) <= u.manaCapThisTurn
}

function canPayHero(isPlayer: boolean, cost: number): boolean {
    if (isPlayer) {
        if (pUnits.length <= 0) return false
        return (pUnits[0].manaSpentThisTurn + cost) <= pUnits[0].manaCapThisTurn
    } else {
        if (!eHero) return false
        return (eHero.manaSpentThisTurn + cost) <= eHero.manaCapThisTurn
    }
}
function spendHero(isPlayer: boolean, cost: number): boolean {
    if (isPlayer != isPlayerTurn) return false
    if (!canPayHero(isPlayer, cost)) return false
    if (isPlayer) pUnits[0].manaSpentThisTurn += cost
    else eHero.manaSpentThisTurn += cost
    updateManaCounters()
    updateUnitDots()
    return true
}

function tickStatuses(list: UnitState[]) {
    for (let i = 0; i < list.length; i++) {
        const u = list[i]
        for (let j = 0; j < u.skillIds.length; j++) {
            const sid = u.skillIds[j]
            if (u.cd[sid]) {
                u.cd[sid] = u.cd[sid] - 1
                if (u.cd[sid] <= 0) delete u.cd[sid]
            }
        }
        if (u.atkRdcTurns > 0) {
            u.atkRdcTurns--
            if (u.atkRdcTurns <= 0) u.atkRdc = 0
        }
    }
}

function beginSideTurn(isPlayer: boolean, cap: number, isFirst: boolean) {
    isPlayerTurn = isPlayer
    currentTurnCap = cap
    inSecondTurn = !isFirst

    tickStatuses(isPlayer ? pUnits : eUnits)

    const list = isPlayer ? pUnits : eUnits
    for (let i = 0; i < list.length; i++) {
        list[i].manaSpentThisTurn = 0
        list[i].manaCapThisTurn = cap
    }

    if (eHero) {
        eHero.manaSpentThisTurn = 0
        eHero.manaCapThisTurn = cap
    }

    endTurnTextVisible = isPlayer

    hideSelectGlow()
    hideTargetGlow()
    closePanel()
    hideTooltip()

    pendingSkillSource = PendingSkillSource.NONE
    pendingSkillId = 0
    pendingHandCardId = 0

    updateManaCounters()
    updateUnitDots()

    if (isPlayer) {
        focusRowEnemy = false
        focusRegion = Region.HAND
        mode = Mode.HAND_SELECT
        enterHandFromNeighbor(Region.DISCARD)
        renderAll()
    } else {
        focusRowEnemy = true
        focusRegion = Region.HAND
        mode = Mode.MAIN
        renderAll()
        runEnemyTurn()
    }
}

// ---------------- Explore reveal (ONLY when pressing story pile) ----------------
function exploreRevealFromStory() {
    for (let i = 0; i < eUnits.length; i++) discardAdd(false, eUnits[i].cardId)
    eUnits = []
    markUnitsDirty()
    markPilesDirty()
    renderAll()

    let sum = 0
    while (eDraw.length > 0 && eUnits.length < MAX_FIELD_UNITS) {
        const id = eDraw.shift()
        const def = defById(id)

        if (def.type != CardType.UNIT && def.type != CardType.STRUCT) {
            discardAdd(false, id)
            continue
        }

        eUnits.push(makeUnitFromCardId(id))
        sum += def.cost

        const nm = (def.type == CardType.STRUCT) ? structNameByCardId(def.id) : unitNameByCardId(def.id)
        enemySayExploring("Revealed " + nm + " [" + def.cost + "].", nm)

        markUnitsDirty()
        markPilesDirty()
        renderAll()
        pause(ENEMY_ACTION_DELAY)

        if (sum >= LOCATION_MAX_MANA) break
    }

    enemyTipActive = false
    hideTooltip()

    roundFirstIsPlayer = true
    inSecondTurn = false
    firstSideSpent = 0
    secondSideSpent = 0
    beginSideTurn(true, LOCATION_MAX_MANA, true)
}

// ---------------- End Turn ----------------
function endTurn() {
    hideSelectGlow()
    hideTargetGlow()
    closePanel()
    hideTooltip()
    mode = Mode.MAIN

    const spent = isPlayerTurn
        ? ((pUnits.length > 0) ? pUnits[0].manaSpentThisTurn : 0)
        : ((eHero) ? eHero.manaSpentThisTurn : maxSpent(eUnits))

    if (!inSecondTurn && !isPlayerTurn && spent == 0) {
        enemySayBattle("Enemy passes turn.", "")
        drawOne(false)
        roundFirstIsPlayer = true
        inSecondTurn = false
        firstSideSpent = 0
        secondSideSpent = 0
        beginSideTurn(true, LOCATION_MAX_MANA, true)
        return
    }

    if (!inSecondTurn) {
        firstSideSpent = spent
        beginSideTurn(!isPlayerTurn, spent, false)
    } else {
        secondSideSpent = spent
        resolvePhase()

        if (roundFirstIsPlayer) {
            if (secondSideSpent < firstSideSpent) roundFirstIsPlayer = false
        } else {
            if (secondSideSpent < firstSideSpent) roundFirstIsPlayer = true
        }

        firstSideSpent = 0
        secondSideSpent = 0
        inSecondTurn = false

        beginSideTurn(roundFirstIsPlayer, LOCATION_MAX_MANA, true)
    }
}

// =====================================================
// 05: UI - init, rendering, panels, targeting lists, tooltips
// =====================================================

// ---------------- Field unit image ----------------
function makeUnitFieldImage(u: UnitState): Image {
    const def = defById(u.cardId)
    const img = image.create(UNIT_W, UNIT_H)
    img.fill(COL_CARD_BG_DEFAULT)

    img.drawRect(0, 0, UNIT_W, UNIT_H, frameColor(def))
    drawArt(img, UNIT_W, UNIT_H, def, COL_CARD_BG_DEFAULT)

    const life = effectiveLife(u)
    const s = "" + life
    const x = rightAlignX(s, UNIT_W - 1)

    let col = (def.type == CardType.STRUCT) ? COL_HP_STRUCT : COL_HP_GREEN
    if (u.dmg > u.def) col = COL_HP_RED
    else if (life != u.hp) col = 11

    img.print(s, x, 1, col)
    return img
}

// ---------------- Selection Glow Rules ----------------
function updateSelectionGlow() {
    if (!isPlayerTurn) { hideSelectGlow(); return }
    if (mode == Mode.TARGET_SELECT) { hideSelectGlow(); return }

    if (mode == Mode.POSITIONING) {
        if (placingUnitIdx >= 0 && placingUnitIdx < pUnitSprites.length) {
            const s = pUnitSprites[placingUnitIdx]
            showSelectGlowRect(s.left - 3, s.top - 3, s.width + 6, s.height + 6 + 2)
            return
        }
        hideSelectGlow()
        return
    }

    if (mode == Mode.MAIN) {
        const isTop = focusRowEnemy

        if (focusRegion == Region.DISCARD) {
            const s = isTop ? eDiscardSprite : pDiscardSprite
            showSelectGlowRect(s.left - 2, s.top - 2, s.width + 4, s.height + 4)
            return
        }
        if (focusRegion == Region.DRAW) {
            const s = isTop ? eDrawSprite : pDrawSprite
            showSelectGlowRect(s.left - 2, s.top - 2, s.width + 4, s.height + 4)
            return
        }

        const show = Math.min((isTop ? eHand.length : pHand.length), HAND_MAX_SHOW)
        const gap = computeHandGap(show)
        const handW = (show <= 0) ? CARD_W : (show * CARD_W + (show - 1) * gap)
        const x = HAND_LEFT
        const y = isTop ? TOP_ROW_Y : BOT_ROW_Y
        showSelectGlowRect(x - 2, y - 2, handW + 4, CARD_H + 4)
        return
    }

    if (mode == Mode.HAND_SELECT) {
        const show = Math.min(pHand.length, HAND_MAX_SHOW)
        const gap = computeHandGap(show)
        const handW = (show <= 0) ? CARD_W : (show * CARD_W + (show - 1) * gap)
        showSelectGlowRect(HAND_LEFT - 2, BOT_ROW_Y - 2, handW + 4, CARD_H + 4)
        return
    }

    if (mode == Mode.P_UNIT_SELECT) {
        if (pUnitSprites.length <= 0) { hideSelectGlow(); return }
        pUnitIndex = clamp(pUnitIndex, pUnitSprites.length)
        const s = pUnitSprites[pUnitIndex]
        showSelectGlowRect(s.left - 3, s.top - 3, s.width + 6, s.height + 6 + 2)
        return
    }

    if (mode == Mode.E_UNIT_SELECT) {
        if (eUnitSprites.length <= 0) { hideSelectGlow(); return }
        eUnitIndex = clamp(eUnitIndex, eUnitSprites.length)
        const s = eUnitSprites[eUnitIndex]
        showSelectGlowRect(s.left - 3, s.top - 3, s.width + 6, s.height + 6 + 2)
        return
    }

    if (mode == Mode.END_TURN) {
        showSelectGlowRect(endTurnBtn.left - 2, endTurnBtn.top - 2, endTurnBtn.width + 4, endTurnBtn.height + 4)
        return
    }

    hideSelectGlow()
}

function updateTargetGlow() {
    if (!isPlayerTurn) { hideTargetGlow(); return }
    if (mode != Mode.TARGET_SELECT) { hideTargetGlow(); return }
    if (targetUnitIndices.length <= 0) { hideTargetGlow(); return }
    const idx = targetUnitIndices[targetSel]
    if (idx >= 0 && idx < eUnitSprites.length) showTargetGlowSprite(eUnitSprites[idx])
}

game.onUpdateInterval(180, function () {
    for (let i = 0; i < pUnits.length; i++) if (pUnits[i].fieldSprite) pUnits[i].fieldSprite.setImage(makeUnitFieldImage(pUnits[i]))
    for (let i = 0; i < eUnits.length; i++) if (eUnits[i].fieldSprite) eUnits[i].fieldSprite.setImage(makeUnitFieldImage(eUnits[i]))

    if (selectVisible) { selectPhase++; updateSelectionGlow() }
    if (targetVisible) { targetPhase++; updateTargetGlow() }

    // keep card shadows synced even when popped/animated
    for (let i = 0; i < pHandSprites.length; i++) syncCardShadow(pHandSprites[i])
    for (let i = 0; i < pUnitSprites.length; i++) syncCardShadow(pUnitSprites[i])
    for (let i = 0; i < eUnitSprites.length; i++) syncCardShadow(eUnitSprites[i])
    if (panelOpen) for (let i = 0; i < panelCards.length; i++) syncCardShadow(panelCards[i])
})

// ---------------- UI Init ----------------
function initUI() {
    const bg = image.create(SW, SH)
    bg.fill(COL_GAME_BG)
    scene.setBackgroundImage(bg)

    pDiscardSprite = sprites.create(image.create(DISCARD_W, DISCARD_H), SpriteKind.UI)
    pDrawSprite = sprites.create(image.create(DRAW_STACK_W, PILE_H), SpriteKind.UI)
    eDiscardSprite = sprites.create(image.create(DISCARD_W, DISCARD_H), SpriteKind.UI)
    eDrawSprite = sprites.create(image.create(DRAW_STACK_W, PILE_H), SpriteKind.UI)
    pDiscardSprite.z = 20
    pDrawSprite.z = 20
    eDiscardSprite.z = 20
    eDrawSprite.z = 20

    pHandSprites = []
    for (let i = 0; i < HAND_MAX_SHOW; i++) {
        const s = sprites.create(image.create(CARD_W, CARD_H), SpriteKind.UI)
        s.z = 30
        s.setFlag(SpriteFlag.Invisible, true)
        pHandSprites.push(s)
    }

    enemyManaSprite = sprites.create(makeManaCounterSingle(0, 11), SpriteKind.Hud)
    playerManaSprite = sprites.create(makeManaCounterSingle(0, 11), SpriteKind.Hud)
    enemyManaSprite.z = 60
    playerManaSprite.z = 60

    endTurnBtn = sprites.create(image.create(1, 1), SpriteKind.Button)
    endTurnBtn.z = 61

    tipShadow = sprites.create(image.create(1, 1), SpriteKind.Hud)
    tipBg = sprites.create(image.create(1, 1), SpriteKind.Hud)
    tipShadow.z = 70
    tipBg.z = 71
    tipShadow.setFlag(SpriteFlag.Invisible, true)
    tipBg.setFlag(SpriteFlag.Invisible, true)

    panelShadow = sprites.create(image.create(1, 1), SpriteKind.Panel)
    panelBg = sprites.create(image.create(1, 1), SpriteKind.Panel)
    panelShadow.z = 80
    panelBg.z = 81
    panelShadow.setFlag(SpriteFlag.Invisible, true)
    panelBg.setFlag(SpriteFlag.Invisible, true)

    panelCards = []
    for (let i = 0; i < BROWSE_MAX_SHOW; i++) {
        const s = sprites.create(image.create(CARD_W, CARD_H), SpriteKind.Panel)
        s.z = 82
        s.setFlag(SpriteFlag.Invisible, true)
        panelCards.push(s)
    }

    panelArrowUp = sprites.create(image.create(6, 6), SpriteKind.Panel)
    panelArrowDown = sprites.create(image.create(6, 6), SpriteKind.Panel)
    panelArrowUp.z = 83
    panelArrowDown.z = 83
    panelArrowUp.setFlag(SpriteFlag.Invisible, true)
    panelArrowDown.setFlag(SpriteFlag.Invisible, true)

    panelArrowUp.image.fill(0)
    panelArrowUp.image.drawLine(3, 0, 0, 3, COL_BLACK)
    panelArrowUp.image.drawLine(3, 0, 5, 3, COL_BLACK)

    panelArrowDown.image.fill(0)
    panelArrowDown.image.drawLine(0, 2, 3, 5, COL_BLACK)
    panelArrowDown.image.drawLine(5, 2, 3, 5, COL_BLACK)

    selectGlow = sprites.create(image.create(1, 1), SpriteKind.FX)
    targetGlow = sprites.create(image.create(1, 1), SpriteKind.FX)

    selectGlow.z = 29
    targetGlow.z = 91

    selectGlow.setFlag(SpriteFlag.Invisible, true)
    targetGlow.setFlag(SpriteFlag.Invisible, true)

    updateManaCounters()
    pilesDirty = true
    handsDirty = true
    unitsDirty = true
}

// ---------------- End Turn Button ----------------
function endTurnLabel(): string {
    if (!isPlayerTurn) return ""
    const spent = (pUnits.length > 0) ? pUnits[0].manaSpentThisTurn : 0
    const isFirst = !inSecondTurn
    if (isFirst) {
        if (spent == 0) return "P/D"
        return "E"
    } else {
        if (spent < currentTurnCap) return "E/D"
        return "E"
    }
}

function makeEndTurnBtn(focused: boolean): Image {
    const label = endTurnLabel()
    const w = Math.max(16, label.length * 6 + 6)
    const h = 11
    const img = image.create(w, h)
    img.fill(COL_PANEL_BG)
    img.drawRect(0, 0, w, h, COL_BLACK)

    if (focused && isPlayerTurn) {
        const outline = isExploreMode() ? COL_BLACK : 2
        img.drawRect(1, 1, w - 2, h - 2, outline)
    }

    if (endTurnTextVisible && label.length > 0) img.print(label, 2, 2, COL_BLACK)
    return img
}

// ---------------- Piles / Hands Rendering ----------------
function renderRowBands() {
    scene.backgroundImage().fill(COL_GAME_BG)
}

function drawEnemyHand() {
    const bg = scene.backgroundImage()
    const yTop = TOP_ROW_Y
    const show = Math.min(eHand.length, HAND_MAX_SHOW)
    const gap = computeHandGap(show)

    for (let i = 0; i < show; i++) {
        const def = defById(eHand[i])
        const back = makeCardBack(def, CARD_W, CARD_H)
        const x = HAND_LEFT + i * (CARD_W + gap)
        bg.drawImage(back, x, yTop)
    }
}

function renderPlayerHand() {
    const show = Math.min(pHand.length, HAND_MAX_SHOW)
    pHandIndex = clamp(pHandIndex, show)
    const gap = computeHandGap(show)

    for (let i = 0; i < HAND_MAX_SHOW; i++) {
        const s = pHandSprites[i]
        if (i < show) {
            const def = defById(pHand[i])

            let innerBg = COL_CARD_BG_DEFAULT
            if (def.type == CardType.SKILL || def.type == CardType.EQUIP) {
                const canPay = canPayHero(true, def.cost)
                if (!canPay) innerBg = COL_CARD_BG_DISABLED
            }

            s.setImage(makeCardFront(def, innerBg))
            s.left = HAND_LEFT + i * (CARD_W + gap)
            s.top = BOT_ROW_Y
            s.setFlag(SpriteFlag.Invisible, false)

            if (mode == Mode.HAND_SELECT && i == pHandIndex) s.top = BOT_ROW_Y - 8

            // shadow for hand cards
            syncCardShadow(s)
        } else {
            s.setFlag(SpriteFlag.Invisible, true)
            hideCardShadowIfExists(s)
        }
    }
}

function renderPiles() {
    eDiscardSprite.left = DISCARD_X
    eDiscardSprite.top = TOP_PILE_Y + (PILE_H - DISCARD_H)
    eDrawSprite.left = DRAW_X
    eDrawSprite.top = TOP_PILE_Y + DRAW_PILE_Y_OFF - 4

    pDiscardSprite.left = DISCARD_X
    pDiscardSprite.top = BOT_PILE_Y + (PILE_H - DISCARD_H)
    pDrawSprite.left = DRAW_X
    pDrawSprite.top = BOT_PILE_Y + DRAW_PILE_Y_OFF + 5

    eDiscardSprite.setImage(makeDiscardTomb())
    pDiscardSprite.setImage(makeDiscardTomb())

    if (eDraw.length > 0) {
        const view: number[] = []
        for (let i = 0; i < eDraw.length && view.length < PILE_MAX_LAYERS; i++) view.push(eDraw[i])
        eDrawSprite.setImage(makePileImageFromOrder(view, false))
    } else eDrawSprite.setImage(image.create(DRAW_STACK_W, PILE_H))

    if (pDraw.length > 0) {
        const view2: number[] = []
        for (let i = 0; i < pDraw.length && view2.length < PILE_MAX_LAYERS; i++) view2.push(pDraw[i])
        pDrawSprite.setImage(makePileImageFromOrder(view2, true))
    } else pDrawSprite.setImage(image.create(DRAW_STACK_W, PILE_H))

    endTurnBtn.setImage(makeEndTurnBtn(mode == Mode.END_TURN))
    endTurnBtn.left = DRAW_X + (DRAW_STACK_W - endTurnBtn.width)
    endTurnBtn.top = Math.idiv(SH, 2) - Math.idiv(endTurnBtn.height, 2) + 20
}

// ---------------- Unit Sprites ----------------
function layoutUnitRow(list: UnitState[], y: number, isPlayer: boolean) {
    const n = list.length
    if (n <= 0) return

    const gap = 5
    const total = n * UNIT_W + (n - 1) * gap
    let start = Math.idiv(SW - total, 2)
    start -= 10
    if (start < 0) start = 0

    for (let i = 0; i < n; i++) {
        const u = list[i]
        const s = sprites.create(makeUnitFieldImage(u), SpriteKind.Unit)
        s.z = 25
        s.left = start + i * (UNIT_W + gap)

        let top = y - Math.idiv(UNIT_H, 2)
        if (isPlayer && mode == Mode.POSITIONING && i == placingUnitIdx) top -= 8
        s.top = top
        u.fieldSprite = s

        // shadow for field "cards"
        syncCardShadow(s)

        const dots = sprites.create(makeManaBlocksSpent(u.manaSpentThisTurn), SpriteKind.Hud)
        dots.z = 26
        dots.left = s.left + 1
        dots.top = s.bottom - 2

        if (isPlayer) { pUnitSprites.push(s); pUnitDots.push(dots) }
        else { eUnitSprites.push(s); eUnitDots.push(dots) }
    }
}

function rebuildUnitSprites() {
    for (let i = 0; i < pUnitSprites.length; i++) { shadowRemove(pUnitSprites[i]); pUnitSprites[i].destroy() }
    for (let i = 0; i < eUnitSprites.length; i++) { shadowRemove(eUnitSprites[i]); eUnitSprites[i].destroy() }
    for (let i = 0; i < pUnitDots.length; i++) pUnitDots[i].destroy()
    for (let i = 0; i < eUnitDots.length; i++) eUnitDots[i].destroy()

    pUnitSprites = []
    eUnitSprites = []
    pUnitDots = []
    eUnitDots = []

    layoutUnitRow(eUnits, E_FIELD_Y, false)
    layoutUnitRow(pUnits, P_FIELD_Y, true)

    updateManaCounters()
    updateUnitDots()
    updateSelectionGlow()
    updateTargetGlow()
}

// ---------------- Panel ----------------
function closePanel() {
    panelOpen = false
    panelShadow.setFlag(SpriteFlag.Invisible, true)
    panelBg.setFlag(SpriteFlag.Invisible, true)
    for (let i = 0; i < panelCards.length; i++) {
        panelCards[i].setFlag(SpriteFlag.Invisible, true)
        hideCardShadowIfExists(panelCards[i])
    }
    panelArrowUp.setFlag(SpriteFlag.Invisible, true)
    panelArrowDown.setFlag(SpriteFlag.Invisible, true)
}

function getUnitSkills(isPlayer: boolean, unitIdx: number): number[] {
    const u = isPlayer ? pUnits[unitIdx] : eUnits[unitIdx]
    const casterDef = defById(u.cardId)

    if (casterDef.type == CardType.STRUCT && !u.structActive) return []

    if (isPlayer && unitIdx == 0) {
        const out: number[] = []
        for (let s = 0; s < 4; s++) if (heroEquip[s] && heroEquip[s] > 0) out.push(heroEquip[s])
        for (let i = 0; i < u.skillIds.length; i++) out.push(u.skillIds[i])
        return out
    }

    return u.skillIds
}

function panelTotalSkills(): number {
    const skills = getUnitSkills(panelIsPlayer, panelUnitIdx)
    return skills ? skills.length : 0
}

function panelEnsureSelVisible() {
    const total = panelTotalSkills()
    if (total <= 0) { panelSkillSel = 0; panelScrollRow = 0; return }

    panelSkillSel = clamp(panelSkillSel, total)

    const cols = SKILL_PANEL_COLS
    const rowsVis = SKILL_PANEL_ROWS_VISIBLE
    const selRow = Math.idiv(panelSkillSel, cols)

    if (selRow < panelScrollRow) panelScrollRow = selRow
    if (selRow >= panelScrollRow + rowsVis) panelScrollRow = selRow - rowsVis + 1

    const rowsTotal = Math.max(1, Math.idiv(total + cols - 1, cols))
    const maxScroll = Math.max(0, rowsTotal - rowsVis)
    panelScrollRow = clamp(panelScrollRow, maxScroll + 1)
}

function panelMoveSel(delta: number) {
    if (mode != Mode.PANEL_SELECT || !panelOpen) return
    const total = panelTotalSkills()
    if (total <= 0) return
    panelSkillSel = clamp(panelSkillSel + delta, total)
    panelEnsureSelVisible()
    renderAll()
}

function panelScroll(deltaRows: number) {
    if (mode != Mode.PANEL_SELECT || !panelOpen) return
    const total = panelTotalSkills()
    const cols = SKILL_PANEL_COLS
    const rowsVis = SKILL_PANEL_ROWS_VISIBLE
    const rowsTotal = Math.max(1, Math.idiv(total + cols - 1, cols))
    const maxScroll = Math.max(0, rowsTotal - rowsVis)
    panelScrollRow = clamp(panelScrollRow + deltaRows, maxScroll + 1)
    panelEnsureSelVisible()
    renderAll()
}

function hasValidTargetsForSkill(def: CardDef): boolean {
    if (!def.requiresTarget) return true
    return eUnits.length > 0
}

function skillCooldownRemaining(isPlayer: boolean, unitIdx: number, skillId: number): number {
    const u = isPlayer ? pUnits[unitIdx] : eUnits[unitIdx]
    const v = u.cd[skillId]
    return v ? v : 0
}

function openSkillPanel(isPlayer: boolean, unitIdx: number) {
    panelOpen = true
    panelIsPlayer = isPlayer
    panelUnitIdx = unitIdx
    panelSkillSel = 0
    panelScrollRow = 0
    mode = Mode.PANEL_SELECT
    renderPanelSkills()
}

function makePanelCardFront(def: CardDef, innerBg: number, panelCostOverride: number, cdMark?: number): Image {
    const saved = def.cost
    def.cost = panelCostOverride
    const img = makeCardFront(def, innerBg, cdMark)
    def.cost = saved
    return img
}

function renderPanelSkills() {
    if (!panelOpen) return

    const skills = getUnitSkills(panelIsPlayer, panelUnitIdx)
    const total = skills.length
    const cols = SKILL_PANEL_COLS
    const rowsTotal = Math.max(1, Math.idiv(total + cols - 1, cols))
    const rowsVis = SKILL_PANEL_ROWS_VISIBLE

    const contentW = cols * CARD_W + (cols - 1) * 2
    const contentH = rowsVis * CARD_H + (rowsVis - 1) * 2

    const pad = 3
    const arrowColW = 6
    const panelW = pad * 2 + contentW + arrowColW
    const panelH = pad * 2 + contentH + 10

    const bgImg = image.create(panelW, panelH)
    bgImg.fill(COL_PANEL_BG)
    bgImg.drawRect(0, 0, panelW, panelH, COL_BLACK)

    const shadowImg = image.create(panelW, panelH)
    shadowImg.fill(COL_PANEL_SHADOW)

    panelBg.setImage(bgImg)
    panelShadow.setImage(shadowImg)

    const unitSprite = panelIsPlayer ? pUnitSprites[panelUnitIdx] : eUnitSprites[panelUnitIdx]
    let px = unitSprite.right + 2
    let py = unitSprite.top
    if (px + panelW > SW - 2) px = SW - panelW - 2
    if (px < 2) px = 2
    if (py < 2) py = 2
    if (py + panelH > SH - 2) py = SH - panelH - 2

    panelShadow.left = px + 2
    panelShadow.top = py + 2
    panelBg.left = px
    panelBg.top = py

    panelShadow.setFlag(SpriteFlag.Invisible, false)
    panelBg.setFlag(SpriteFlag.Invisible, false)

    panelEnsureSelVisible()

    const canScrollUp = panelScrollRow > 0
    const canScrollDown = (panelScrollRow + rowsVis) < rowsTotal
    panelArrowUp.setFlag(SpriteFlag.Invisible, !canScrollUp)
    panelArrowDown.setFlag(SpriteFlag.Invisible, !canScrollDown)

    panelArrowUp.left = panelBg.left + panelW - 6
    panelArrowUp.top = panelBg.top + 3
    panelArrowDown.left = panelBg.left + panelW - 6
    panelArrowDown.top = panelBg.top + panelH - 9

    for (let i = 0; i < panelCards.length; i++) {
        const s = panelCards[i]
        if (i >= SKILL_PANEL_COLS * SKILL_PANEL_ROWS_VISIBLE) {
            s.setFlag(SpriteFlag.Invisible, true)
            hideCardShadowIfExists(s)
            continue
        }

        const row = Math.idiv(i, cols)
        const col = i % cols
        const idx = (panelScrollRow + row) * cols + col
        if (idx >= total) { s.setFlag(SpriteFlag.Invisible, true); hideCardShadowIfExists(s); continue }

        const def = defById(skills[idx])

        let useCost = def.cost
        if (def.type == CardType.EQUIP && def.equipSkillCost) useCost = def.equipSkillCost

        const cd = skillCooldownRemaining(panelIsPlayer, panelUnitIdx, def.id)
        const notEnoughMana = !canPayHero(panelIsPlayer, useCost) && (defById((panelIsPlayer ? pUnits : eUnits)[panelUnitIdx].cardId).type == CardType.STRUCT || def.type == CardType.EQUIP)
        const notEnoughMana2 = (defById((panelIsPlayer ? pUnits : eUnits)[panelUnitIdx].cardId).type != CardType.STRUCT && def.type != CardType.EQUIP)
            ? !canPayManaOnUnit(panelIsPlayer, panelUnitIdx, useCost)
            : false

        const noTargets = (def.requiresTarget) ? !hasValidTargetsForSkill(def) : false

        let innerBg = COL_CARD_BG_DEFAULT
        if (cd > 0 || notEnoughMana || notEnoughMana2 || noTargets) innerBg = COL_CARD_BG_DISABLED

        let cdMark = 0
        if (def.type == CardType.SKILL || def.type == CardType.EQUIP) cdMark = cd

        const img = makePanelCardFront(def, innerBg, useCost, cdMark)

        s.setImage(img)
        s.left = panelBg.left + 3 + col * (CARD_W + 2)
        let baseTop = panelBg.top + 10 + row * (CARD_H + 2)
        if (idx == panelSkillSel) baseTop -= 8
        s.top = baseTop
        s.setFlag(SpriteFlag.Invisible, false)

        // shadow for panel cards
        syncCardShadow(s)
    }
}

// ---------------- Pile browsing panel ----------------
function openBrowsePile(list: number[], showBacks: boolean, from: Region) {
    browseList = list
    browseShowBacks = showBacks
    browseIndex = 0
    browseOffset = 0
    browseFrom = from
    mode = Mode.BROWSE_PILE
    panelOpen = true
    renderBrowsePanel()
}

function renderBrowsePanel() {
    if (!panelOpen) return

    const cols = BROWSE_MAX_PER_ROW
    const count = Math.min(BROWSE_MAX_SHOW, browseList.length - browseOffset)
    const rows = (count <= 5) ? 1 : 2

    const contentW = cols * CARD_W + (cols - 1) * BROWSE_GAP_X
    const contentH = rows * CARD_H + (rows - 1) * BROWSE_GAP_Y

    const pad = 4
    const panelW = pad * 2 + contentW
    const panelH = pad * 2 + contentH + 10

    const bgImg = image.create(panelW, panelH)
    bgImg.fill(COL_PANEL_BG)
    bgImg.drawRect(0, 0, panelW, panelH, COL_BLACK)

    const shadowImg = image.create(panelW, panelH)
    shadowImg.fill(COL_PANEL_SHADOW)

    panelBg.setImage(bgImg)
    panelShadow.setImage(shadowImg)

    panelBg.left = Math.idiv(SW - panelW, 2)
    panelBg.top = Math.idiv(SH - panelH, 2)
    panelShadow.left = panelBg.left + 2
    panelShadow.top = panelBg.top + 2

    panelShadow.setFlag(SpriteFlag.Invisible, false)
    panelBg.setFlag(SpriteFlag.Invisible, false)

    const hasPrev = browseOffset > 0
    const hasNext = (browseOffset + BROWSE_MAX_SHOW) < browseList.length
    panelArrowUp.setFlag(SpriteFlag.Invisible, !hasPrev)
    panelArrowDown.setFlag(SpriteFlag.Invisible, !hasNext)
    panelArrowUp.left = panelBg.left + panelW - 8
    panelArrowUp.top = panelBg.top + 4
    panelArrowDown.left = panelBg.left + panelW - 8
    panelArrowDown.top = panelBg.top + panelH - 10

    for (let i = 0; i < panelCards.length; i++) {
        const s = panelCards[i]
        if (i >= BROWSE_MAX_SHOW) { s.setFlag(SpriteFlag.Invisible, true); hideCardShadowIfExists(s); continue }

        const globalIdx = browseOffset + i
        if (globalIdx >= browseList.length) { s.setFlag(SpriteFlag.Invisible, true); hideCardShadowIfExists(s); continue }

        const row = (i < 5) ? 0 : 1
        const col = i % 5

        const id = browseList[globalIdx]
        const def = defById(id)

        let img: Image
        if (browseShowBacks) img = makeCardBack(def, CARD_W, CARD_H)
        else img = makeCardFront(def, COL_CARD_BG_DEFAULT)

        s.setImage(img)
        s.left = panelBg.left + 4 + col * (CARD_W + BROWSE_GAP_X)
        let top = panelBg.top + 10 + row * (CARD_H + BROWSE_GAP_Y)
        if (i == browseIndex) top -= 8
        s.top = top
        s.setFlag(SpriteFlag.Invisible, false)

        // shadow for browse panel cards
        syncCardShadow(s)
    }
}

// ---------------- Hand entry ----------------
function enterHandFromNeighbor(fromRegion: Region) {
    const show = Math.min(pHand.length, HAND_MAX_SHOW)
    if (show <= 0) { pHandIndex = 0; return }
    if (fromRegion == Region.DRAW) pHandIndex = show - 1
    else pHandIndex = 0
}
function enterHandFromField() {
    const show = Math.min(pHand.length, HAND_MAX_SHOW)
    if (show <= 0) { pHandIndex = 0; return }
    const gap = computeHandGap(show)
    let best = 0
    let bestD = 9999
    for (let i = 0; i < show; i++) {
        const cx = HAND_LEFT + i * (CARD_W + gap) + Math.idiv(CARD_W, 2)
        const d = Math.abs(cx - lastUnitX)
        if (d < bestD) { bestD = d; best = i }
    }
    pHandIndex = best
}

// ---------------- Targeting ----------------
function beginTargetingForSkill(source: PendingSkillSource, skillId: number, casterIdx: number, handCardId: number) {
    targetUnitIndices = []
    for (let i = 0; i < eUnits.length; i++) targetUnitIndices.push(i)
    if (targetUnitIndices.length <= 0) return

    pendingSkillSource = source
    pendingSkillId = skillId
    pendingCasterIsPlayer = true
    pendingCasterIdx = casterIdx
    pendingHandCardId = handCardId

    targetSel = 0
    mode = Mode.TARGET_SELECT

    updateTargetGlow()
    renderAll()
}
function cycleTarget(delta: number) {
    if (targetUnitIndices.length <= 0) return
    targetSel = clamp(targetSel + delta, targetUnitIndices.length)
    updateTargetGlow()
}

// ---------------- Tooltip usage (player hold) ----------------
function showSkillTooltip(skillId: number) {
    const def = defById(skillId)
    const nm = skillName(skillId)

    let nameCol = COL_BLACK
    if (skillId == SkillId.FIREBALL || skillId == SkillId.RING_OF_FIRE) nameCol = 2
    if (skillId == SkillId.ICE_BOLT || skillId == SkillId.ICE_BLOCK) nameCol = 3

    const title = nm + " [" + def.cost + "]"

    if (skillId == SkillId.FIREBALL) {
        showTooltipLines(title, nameCol, ["Deal 3 ATK.", "Deal 1 SPL to adjacent."], false, true)
        return
    }
    if (skillId == SkillId.RING_OF_FIRE) {
        showTooltipLines(title, nameCol, ["Deal 3 SPL to ALL."], false, true)
        return
    }
    if (skillId == SkillId.ICE_BOLT) {
        showTooltipLines(title, nameCol, ["Deal 2 ATK.", "Target -2 ATK."], false, true)
        return
    }
    if (skillId == SkillId.ICE_BLOCK) {
        showTooltipLines(title, nameCol, ["Gain 5 DEF."], false, true)
        return
    }
    if (skillId == SkillId.BOOKSHELF_FIND) {
        showTooltipLines(title, nameCol, ["Add a random skill to hand."], false, true)
        return
    }
    showTooltipLines(title, nameCol, ["No description."], false, true)
}

function showEquipTooltip(def: CardDef, inPanel: boolean) {
    const nm = equipNameByCardId(def.id)
    const playCost = def.cost
    const skillCost = (def.equipSkillCost ? def.equipSkillCost : def.cost)

    if (inPanel) {
        const title = nm + " [" + skillCost + "]"
        const desc = (def.equipDesc && def.equipDesc.length > 0) ? def.equipDesc[0] : ("[" + skillCost + "] ...")
        showTooltipLines(title, COL_BLACK, [desc], false, true)
    } else {
        const title2 = nm + " [" + playCost + "]"
        const desc2 = (def.equipDesc && def.equipDesc.length > 0) ? def.equipDesc[0] : ("[" + skillCost + "] ...")
        showTooltipLines(title2, COL_BLACK, [desc2], false, true)
    }
}

function showUnitCardTooltip(def: CardDef) {
    const nm = unitNameByCardId(def.id)
    const maxHp = maxHpFor(def)
    const title = nm + " [" + def.cost + "]"
    showTooltipLines(title, COL_BLACK, ["HP " + maxHp + "/" + maxHp], false, true)
}

function showUnitTooltip(isPlayer: boolean, unitIdx: number) {
    if (!isPlayerTurn) return

    const list = isPlayer ? pUnits : eUnits
    if (unitIdx < 0 || unitIdx >= list.length) { hideTooltip(); return }

    const u = list[unitIdx]
    const def = defById(u.cardId)
    const maxHp = maxHpFor(def)

    let nm = unitNameByCardId(def.id)
    if (def.type == CardType.STRUCT) nm = structNameByCardId(def.id)

    const title = nm + " [" + def.cost + "]"
    showTooltipLines(title, COL_BLACK, ["HP " + u.hp + "/" + maxHp], false, true)
}

function showPileTopTooltip(isEnemy: boolean, region: Region) {
    const pile = (region == Region.DISCARD)
        ? (isEnemy ? eDiscard : pDiscard)
        : (isEnemy ? eDraw : pDraw)

    if (pile.length <= 0) {
        showTooltipLines(region == Region.DISCARD ? "Discard" : "Draw", COL_BLACK, ["(empty)"])
        return
    }

    const id = pile[0]
    const def = defById(id)

    if (def.type == CardType.UNIT || def.type == CardType.STRUCT) showUnitCardTooltip(def)
    else if (def.type == CardType.EQUIP) showEquipTooltip(def, false)
    else showSkillTooltip(def.id)
}

function showTooltipForCurrentSelection() {
    if (enemyTipActive) return
    if (!isPlayerTurn) { hideTooltip(); return }

    if (mode == Mode.BROWSE_PILE && panelOpen) {
        const globalIdx = browseOffset + browseIndex
        if (globalIdx < 0 || globalIdx >= browseList.length) { hideTooltip(); return }
        const id = browseList[globalIdx]
        const def = defById(id)
        if (def.type == CardType.UNIT || def.type == CardType.STRUCT) showUnitCardTooltip(def)
        else if (def.type == CardType.EQUIP) showEquipTooltip(def, false)
        else showSkillTooltip(def.id)
        return
    }

    if (mode == Mode.MAIN) {
        if (focusRegion == Region.DISCARD || focusRegion == Region.DRAW) {
            showPileTopTooltip(focusRowEnemy, focusRegion)
            return
        }
        hideTooltip()
        return
    }

    if (mode == Mode.HAND_SELECT) {
        const show = Math.min(pHand.length, HAND_MAX_SHOW)
        if (show <= 0) { hideTooltip(); return }
        const id = pHand[pHandIndex]
        const def = defById(id)
        if (def.type == CardType.EQUIP) showEquipTooltip(def, false)
        else if (def.isSkill) showSkillTooltip(def.id)
        else showUnitCardTooltip(def)
        return
    }

    if (mode == Mode.PANEL_SELECT && panelOpen) {
        const skills = getUnitSkills(panelIsPlayer, panelUnitIdx)
        if (!skills || skills.length <= 0) { hideTooltip(); return }
        const sid = skills[panelSkillSel]
        const d = defById(sid)
        if (d.type == CardType.EQUIP) showEquipTooltip(d, true)
        else showSkillTooltip(sid)
        return
    }

    if (mode == Mode.P_UNIT_SELECT) { if (pUnits.length > 0) showUnitTooltip(true, pUnitIndex); return }
    if (mode == Mode.E_UNIT_SELECT) { if (eUnits.length > 0) showUnitTooltip(false, eUnitIndex); return }

    hideTooltip()
}

// ---------------- Render All ----------------
function renderAll() {
    renderRowBands()

    if (pilesDirty) {
        renderPiles()
        pilesDirty = false
    } else {
        endTurnBtn.setImage(makeEndTurnBtn(mode == Mode.END_TURN))
        endTurnBtn.left = DRAW_X + (DRAW_STACK_W - endTurnBtn.width)
        endTurnBtn.top = Math.idiv(SH, 2) - Math.idiv(endTurnBtn.height, 2) + 20
    }

    if (handsDirty) {
        drawEnemyHand()
        renderPlayerHand()
        handsDirty = false
    } else {
        renderPlayerHand()
        drawEnemyHand()
    }

    if (unitsDirty) {
        rebuildUnitSprites()
        unitsDirty = false
    } else {
        updateManaCounters()
        updateUnitDots()
        updateSelectionGlow()
        updateTargetGlow()
    }

    if (panelOpen) {
        if (mode == Mode.PANEL_SELECT) renderPanelSkills()
        else if (mode == Mode.BROWSE_PILE) renderBrowsePanel()
    }

    updateSelectionGlow()
    updateTargetGlow()
}

// =====================================================
// 06: INPUT + AI + BOOT
// =====================================================

// ---------------- Positioning ----------------
function swapPlayerUnits(i: number, j: number) {
    if (i < 0 || j < 0 || i >= pUnits.length || j >= pUnits.length) return
    const t = pUnits[i]
    pUnits[i] = pUnits[j]
    pUnits[j] = t
}
function beginPositioning(newIdx: number, wasEmptyBefore: boolean) {
    placingUnitIdx = newIdx
    if (wasEmptyBefore || pUnits.length <= 1) {
        placingUnitIdx = -1
        mode = Mode.HAND_SELECT
        renderAll()
        return
    }
    mode = Mode.POSITIONING
    hideTooltip()
    markUnitsDirty()
    renderAll()
}
function confirmPositioning() {
    placingUnitIdx = -1
    mode = Mode.HAND_SELECT
    markUnitsDirty()
    renderAll()
}

// ---------------- End Turn behavior helpers ----------------
function playerPassDrawFlipRound() {
    drawOne(true)
    roundFirstIsPlayer = false
    beginSideTurn(false, LOCATION_MAX_MANA, true)
}
function playerEndDrawIfSecond() { drawOne(true); endTurn() }
function gotoEndTurn() {
    mode = Mode.END_TURN
    hideTargetGlow()
    closePanel()
    hideTooltip()
    renderAll()
}

// ---------------- Hand play ----------------
function tryPlaySelectedHandCard() {
    const show = Math.min(pHand.length, HAND_MAX_SHOW)
    if (show <= 0) return

    pHandIndex = clamp(pHandIndex, show)
    const id = pHand[pHandIndex]
    const def = defById(id)

    // UNIT/STRUCT
    if (def.type == CardType.UNIT || def.type == CardType.STRUCT) {
        if (pUnits.length >= MAX_FIELD_UNITS) return
        if (!spendHero(true, def.cost)) return

        pHand.removeAt(pHandIndex)
        pHandIndex = clamp(pHandIndex, Math.min(pHand.length, HAND_MAX_SHOW))
        markHandsDirty()

        const wasEmpty = (pUnits.length == 0)
        pUnits.push(makeUnitFromCardId(def.id))
        markUnitsDirty()

        renderAll()
        beginPositioning(pUnits.length - 1, wasEmpty)
        return
    }

    // EQUIP
    if (def.type == CardType.EQUIP) {
        if (!spendHero(true, def.cost)) return

        const slot = (def.equipSlot != null) ? def.equipSlot : EquipSlot.WEAPON
        const prev = heroEquip[slot]
        if (prev && prev > 0) discardAdd(true, prev)

        heroEquip[slot] = def.id

        pHand.removeAt(pHandIndex)
        pHandIndex = clamp(pHandIndex, Math.min(pHand.length, HAND_MAX_SHOW))
        markHandsDirty()
        markPilesDirty()
        markUnitsDirty()
        renderAll()
        return
    }

    // SKILL from hand
    if (!canPayHero(true, def.cost)) return

    if (def.requiresTarget) {
        beginTargetingForSkill(PendingSkillSource.HAND, def.id, 0, def.id)
        return
    }

    if (!spendHero(true, def.cost)) return

    pHand.removeAt(pHandIndex)
    pHandIndex = clamp(pHandIndex, Math.min(pHand.length, HAND_MAX_SHOW))
    discardAdd(true, def.id)
    markHandsDirty()

    applySkillEffect(def.id, true, 0, 0)
    markUnitsDirty()
    renderAll()
}

// ---------------- Enemy AI ----------------
function enemyTryPlayUnitFromHand(): boolean {
    if (eUnits.length >= MAX_FIELD_UNITS) return false
    for (let i = 0; i < eHand.length; i++) {
        const def = defById(eHand[i])
        if (def.type == CardType.UNIT && def.id != 11) {
            if (!spendHero(false, def.cost)) return false

            eHand.removeAt(i)
            markHandsDirty()

            const u = makeUnitFromCardId(def.id)
            eUnits.push(u)
            markUnitsDirty()

            const nm = unitNameByCardId(def.id)
            enemySayBattle("Enemy played " + nm + " [" + def.cost + "].", nm)
            renderAll()
            return true
        }
    }
    return false
}

function runEnemyTurn() {
    control.runInParallel(function () {
        enemySayBattle("Enemy starts turn.", "")
        renderAll()
        pause(ENEMY_ACTION_DELAY)

        endTurnTextVisible = false
        renderAll()
        pause(ENEMY_ACTION_DELAY)

        if (enemyTryPlayUnitFromHand()) pause(ENEMY_ACTION_DELAY)

        for (let uIdx = 0; uIdx < eUnits.length; uIdx++) {
            const casterDef = defById(eUnits[uIdx].cardId)
            if (casterDef.type == CardType.STRUCT) continue

            const skills = eUnits[uIdx].skillIds
            let tries = 0

            while (tries < 2) {
                tries++
                pause(ENEMY_ACTION_DELAY)

                if (skills.length <= 0) break
                const sid = skills[Math.randomRange(0, skills.length - 1)]
                const def = defById(sid)

                const cd = skillCooldownRemaining(false, uIdx, sid)
                const canPay = canPayManaOnUnit(false, uIdx, def.cost)
                const targetsOk = hasValidTargetsForSkill(def)

                if (cd > 0 || !canPay || !targetsOk) continue

                let tgt = 0
                if (def.requiresTarget) {
                    if (pUnits.length <= 0) continue
                    tgt = Math.randomRange(0, pUnits.length - 1)
                }

                if (!spendManaOnUnit(false, uIdx, def.cost)) continue

                const casterName = unitNameByCardId(eUnits[uIdx].cardId)
                const targetName = (pUnits.length > 0) ? unitNameByCardId(pUnits[tgt].cardId) : "Hero"
                const sk = skillName(sid)
                if (def.requiresTarget) enemySayBattle(casterName + " cast " + sk + " on " + targetName + ".", sk)
                else enemySayBattle(casterName + " cast " + sk + ".", sk)

                applySkillEffect(sid, false, uIdx, tgt)

                eUnits[uIdx].cd[sid] = 2

                markUnitsDirty()
                renderAll()
            }
        }

        pause(ENEMY_ACTION_DELAY)
        enemySayBattle("Enemy ends turn.", "")
        pause(ENEMY_ACTION_DELAY)

        endTurnTextVisible = true
        enemyTipActive = false
        hideTooltip()
        endTurn()
    })
}

// ---------------- Long-press A handling ----------------
function handleAShortPressAction() {
    if (!isPlayerTurn) return

    if (mode == Mode.END_TURN) {
        const label = endTurnLabel()
        if (label == "P/D") { playerPassDrawFlipRound(); return }
        if (label == "E/D") { playerEndDrawIfSecond(); return }
        endTurn()
        return
    }

    if (mode == Mode.POSITIONING) { confirmPositioning(); return }
    if (mode == Mode.BROWSE_PILE) return

    if (mode == Mode.MAIN) {
        if (focusRowEnemy && focusRegion == Region.DRAW) {
            exploreRevealFromStory()
            return
        }
        if (focusRowEnemy && focusRegion == Region.DISCARD) { openBrowsePile(eDiscard, false, Region.DISCARD); return }
        if (!focusRowEnemy && focusRegion == Region.DRAW) { openBrowsePile(pDraw, true, Region.DRAW); return }
        if (!focusRowEnemy && focusRegion == Region.DISCARD) { openBrowsePile(pDiscard, false, Region.DISCARD); return }
        if (!focusRowEnemy && focusRegion == Region.HAND) {
            mode = Mode.HAND_SELECT
            enterHandFromNeighbor(Region.DISCARD)
            renderAll()
            return
        }
        renderAll()
        return
    }

    if (mode == Mode.HAND_SELECT) { tryPlaySelectedHandCard(); return }

    if (mode == Mode.P_UNIT_SELECT) { if (pUnits.length > 0) openSkillPanel(true, pUnitIndex); renderAll(); return }
    if (mode == Mode.E_UNIT_SELECT) { if (eUnits.length > 0) openSkillPanel(false, eUnitIndex); renderAll(); return }

    if (mode == Mode.PANEL_SELECT) {
        if (!panelIsPlayer) return

        const skills = getUnitSkills(panelIsPlayer, panelUnitIdx)
        if (skills.length <= 0) return

        panelSkillSel = clamp(panelSkillSel, skills.length)
        const skillId = skills[panelSkillSel]
        const d = defById(skillId)

        let useCost = d.cost
        if (d.type == CardType.EQUIP && d.equipSkillCost) useCost = d.equipSkillCost

        const cd = skillCooldownRemaining(true, panelUnitIdx, d.id)
        const casterDef = defById(pUnits[panelUnitIdx].cardId)
        const usesHero = (casterDef.type == CardType.STRUCT) || (d.type == CardType.EQUIP)

        if (cd > 0) return
        if (d.requiresTarget && !hasValidTargetsForSkill(d)) return
        if (usesHero) { if (!canPayHero(true, useCost)) return }
        else { if (!canPayManaOnUnit(true, panelUnitIdx, useCost)) return }

        if (d.requiresTarget) {
            beginTargetingForSkill(PendingSkillSource.PANEL, skillId, panelUnitIdx, 0)
            return
        }

        if (usesHero) { if (!spendHero(true, useCost)) return }
        else { if (!spendManaOnUnit(true, panelUnitIdx, useCost)) return }

        applySkillEffect(skillId, true, panelUnitIdx, 0)

        pUnits[panelUnitIdx].cd[skillId] = 2

        if (casterDef.type == CardType.STRUCT) {
            pUnits[panelUnitIdx].structActive = false
        }

        closePanel()
        mode = Mode.P_UNIT_SELECT
        markUnitsDirty()
        renderAll()
        return
    }

    if (mode == Mode.TARGET_SELECT) {
        const idx = targetUnitIndices[targetSel]
        const d = defById(pendingSkillId)

        let useCost2 = d.cost
        if (d.type == CardType.EQUIP && d.equipSkillCost) useCost2 = d.equipSkillCost

        const casterDef2 = defById(pUnits[pendingCasterIdx].cardId)
        const usesHero2 = (casterDef2.type == CardType.STRUCT) || (d.type == CardType.EQUIP)

        if (usesHero2) { if (!spendHero(true, useCost2)) return }
        else { if (!spendManaOnUnit(true, pendingCasterIdx, useCost2)) return }

        applySkillEffect(pendingSkillId, true, pendingCasterIdx, idx)

        if (pendingSkillSource == PendingSkillSource.PANEL) {
            pUnits[pendingCasterIdx].cd[pendingSkillId] = 2
        }

        if (casterDef2.type == CardType.STRUCT) {
            pUnits[pendingCasterIdx].structActive = false
        }

        if (pendingSkillSource == PendingSkillSource.HAND) {
            removeFirstId(pHand, pendingHandCardId)
            discardAdd(true, pendingHandCardId)
            markHandsDirty()
        }

        pendingSkillSource = PendingSkillSource.NONE
        pendingSkillId = 0
        pendingHandCardId = 0

        hideTargetGlow()
        closePanel()
        hideTooltip()
        mode = Mode.P_UNIT_SELECT

        markUnitsDirty()
        renderAll()
        return
    }
}

// Poll A hold/short
game.onUpdate(function () {
    if (controller.A.isPressed()) {
        if (!aHoldActive) {
            aHoldActive = true
            aHoldStart = game.runtime()
            aHoldDidTooltip = false
        } else {
            if (!aHoldDidTooltip && (game.runtime() - aHoldStart) >= A_HOLD_MS) {
                aHoldDidTooltip = true
                if (mode == Mode.MAIN && focusRowEnemy && focusRegion == Region.DRAW) {
                    openBrowsePile(eDraw, true, Region.DRAW)
                } else {
                    showTooltipForCurrentSelection()
                }
            } else if (aHoldDidTooltip) {
                showTooltipForCurrentSelection()
            }
        }
    } else {
        if (aHoldActive) {
            const elapsed = game.runtime() - aHoldStart
            const didLong = aHoldDidTooltip || (elapsed >= A_HOLD_MS)

            aHoldActive = false
            aHoldDidTooltip = false

            if (didLong) {
                hideTooltip()
            } else {
                hideTooltip()
                handleAShortPressAction()
            }
        }
    }
})

// ---------------- Movement Inputs (mostly unchanged) ----------------
controller.left.onEvent(ControllerButtonEvent.Pressed, function () {
    if (!isPlayerTurn) return
    if (mode == Mode.TARGET_SELECT) { cycleTarget(-1); renderAll(); return }

    if (mode == Mode.POSITIONING) {
        if (placingUnitIdx <= 0) return
        swapPlayerUnits(placingUnitIdx, placingUnitIdx - 1)
        placingUnitIdx--
        markUnitsDirty()
        renderAll()
        return
    }

    if (mode == Mode.BROWSE_PILE) {
        if (browseIndex == 0) return
        browseIndex--
        renderBrowsePanel()
        return
    }

    if (mode == Mode.PANEL_SELECT) { panelMoveSel(-1); return }

    if (mode == Mode.HAND_SELECT) {
        const show = Math.min(pHand.length, HAND_MAX_SHOW)
        if (show <= 0) {
            mode = Mode.MAIN
            focusRowEnemy = false
            focusRegion = Region.DISCARD
            hideTooltip()
            renderAll()
            return
        }
        if (pHandIndex == 0) { mode = Mode.MAIN; focusRowEnemy = false; focusRegion = Region.DISCARD }
        else pHandIndex = clamp(pHandIndex - 1, show)
        hideTooltip()
        renderAll()
        return
    }

    if (mode == Mode.P_UNIT_SELECT) {
        pUnitIndex = clamp(pUnitIndex - 1, pUnits.length)
        if (pUnitSprites.length) lastUnitX = pUnitSprites[pUnitIndex].x
        renderAll()
        return
    }

    if (mode == Mode.E_UNIT_SELECT) {
        eUnitIndex = clamp(eUnitIndex - 1, eUnits.length)
        renderAll()
        return
    }

    if (mode == Mode.END_TURN) {
        if (pUnits.length > 0) {
            mode = Mode.P_UNIT_SELECT
            pUnitIndex = pUnits.length - 1
            if (pUnitSprites.length) lastUnitX = pUnitSprites[pUnitIndex].x
            renderAll()
        }
        return
    }

    if (mode == Mode.MAIN) {
        focusRegion = clamp((focusRegion as number) - 1, 3) as Region
        if (!focusRowEnemy && focusRegion == Region.HAND) { mode = Mode.HAND_SELECT; enterHandFromNeighbor(Region.DISCARD) }
        renderAll()
    }
})

controller.right.onEvent(ControllerButtonEvent.Pressed, function () {
    if (!isPlayerTurn) return
    if (mode == Mode.TARGET_SELECT) { cycleTarget(1); renderAll(); return }

    if (mode == Mode.POSITIONING) {
        if (placingUnitIdx < 0) return
        if (placingUnitIdx >= pUnits.length - 1) return
        swapPlayerUnits(placingUnitIdx, placingUnitIdx + 1)
        placingUnitIdx++
        markUnitsDirty()
        renderAll()
        return
    }

    if (mode == Mode.BROWSE_PILE) {
        const maxHere = Math.min(BROWSE_MAX_SHOW, browseList.length - browseOffset)
        if (browseIndex >= maxHere - 1) return
        browseIndex++
        renderBrowsePanel()
        return
    }

    if (mode == Mode.PANEL_SELECT) { panelMoveSel(1); return }

    if (mode == Mode.HAND_SELECT) {
        const show = Math.min(pHand.length, HAND_MAX_SHOW)
        if (show <= 0) {
            mode = Mode.MAIN
            focusRowEnemy = false
            focusRegion = Region.DRAW
            hideTooltip()
            renderAll()
            return
        }
        if (show > 0 && pHandIndex == show - 1) { mode = Mode.MAIN; focusRowEnemy = false; focusRegion = Region.DRAW }
        else pHandIndex = clamp(pHandIndex + 1, show)
        hideTooltip()
        renderAll()
        return
    }

    if (mode == Mode.P_UNIT_SELECT) {
        const n = pUnits.length
        if (n > 0 && pUnitIndex == n - 1) { gotoEndTurn(); return }
        pUnitIndex = clamp(pUnitIndex + 1, n)
        if (pUnitSprites.length) lastUnitX = pUnitSprites[pUnitIndex].x
        renderAll()
        return
    }

    if (mode == Mode.E_UNIT_SELECT) {
        eUnitIndex = clamp(eUnitIndex + 1, eUnits.length)
        renderAll()
        return
    }

    if (mode == Mode.END_TURN) {
        mode = Mode.MAIN
        focusRowEnemy = true
        focusRegion = Region.DRAW
        hideTooltip()
        renderAll()
        return
    }

    if (mode == Mode.MAIN) {
        focusRegion = clamp((focusRegion as number) + 1, 3) as Region
        if (!focusRowEnemy && focusRegion == Region.HAND) { mode = Mode.HAND_SELECT; enterHandFromNeighbor(Region.DRAW) }
        renderAll()
    }
})

controller.up.onEvent(ControllerButtonEvent.Pressed, function () {
    if (!isPlayerTurn) return
    if (mode == Mode.TARGET_SELECT) { cycleTarget(-1); renderAll(); return }

    if (mode == Mode.BROWSE_PILE) {
        if (browseOffset <= 0) return
        browseOffset = Math.max(0, browseOffset - BROWSE_MAX_SHOW)
        browseIndex = 0
        renderBrowsePanel()
        return
    }

    if (mode == Mode.PANEL_SELECT) { panelScroll(-1); return }

    if (mode == Mode.END_TURN) {
        mode = Mode.MAIN
        focusRowEnemy = true
        focusRegion = Region.DRAW
        hideTooltip()
        renderAll()
        return
    }

    if (mode == Mode.MAIN && !focusRowEnemy && focusRegion == Region.DISCARD) {
        focusRowEnemy = true
        renderAll()
        return
    }

    if (mode == Mode.MAIN) {
        if (!focusRowEnemy && focusRegion == Region.DRAW) { gotoEndTurn(); return }
        focusRowEnemy = true
        renderAll()
        return
    }

    if (mode == Mode.HAND_SELECT) {
        if (pUnits.length > 0) mode = Mode.P_UNIT_SELECT
        else { mode = Mode.MAIN; focusRowEnemy = true; focusRegion = Region.HAND }
        hideTooltip()
        renderAll()
        return
    }

    if (mode == Mode.P_UNIT_SELECT) {
        if (eUnits.length > 0) {
            mode = Mode.E_UNIT_SELECT
            eUnitIndex = clamp(eUnitIndex, eUnits.length)
            renderAll()
            return
        }
        mode = Mode.MAIN
        focusRowEnemy = true
        focusRegion = Region.HAND
        renderAll()
        return
    }

    if (mode == Mode.E_UNIT_SELECT) {
        mode = Mode.MAIN
        focusRowEnemy = true
        focusRegion = Region.HAND
        renderAll()
        return
    }
})

controller.down.onEvent(ControllerButtonEvent.Pressed, function () {
    if (!isPlayerTurn) return
    if (mode == Mode.TARGET_SELECT) { cycleTarget(1); renderAll(); return }

    if (mode == Mode.BROWSE_PILE) {
        if ((browseOffset + BROWSE_MAX_SHOW) >= browseList.length) return
        browseOffset = browseOffset + BROWSE_MAX_SHOW
        browseIndex = 0
        renderBrowsePanel()
        return
    }

    if (mode == Mode.PANEL_SELECT) { panelScroll(1); return }

    if (mode == Mode.END_TURN) {
        mode = Mode.MAIN
        focusRowEnemy = false
        focusRegion = Region.DRAW
        hideTooltip()
        renderAll()
        return
    }

    if (mode == Mode.MAIN && focusRowEnemy && focusRegion == Region.DISCARD) {
        focusRowEnemy = false
        renderAll()
        return
    }

    if (mode == Mode.MAIN && focusRowEnemy && focusRegion == Region.HAND) {
        if (eUnits.length > 0) {
            mode = Mode.E_UNIT_SELECT
            eUnitIndex = clamp(eUnitIndex, eUnits.length)
            renderAll()
            return
        }
        focusRowEnemy = false
        focusRegion = Region.HAND
        mode = Mode.HAND_SELECT
        enterHandFromNeighbor(Region.DISCARD)
        renderAll()
        return
    }

    if (mode == Mode.E_UNIT_SELECT) {
        if (pUnits.length > 0) {
            mode = Mode.P_UNIT_SELECT
            pUnitIndex = clamp(pUnitIndex, pUnits.length)
        } else {
            mode = Mode.HAND_SELECT
        }
        renderAll()
        return
    }

    if (mode == Mode.P_UNIT_SELECT) {
        mode = Mode.HAND_SELECT
        enterHandFromField()
        renderAll()
        return
    }

    if (mode == Mode.MAIN) {
        focusRowEnemy = false
        focusRegion = Region.HAND
        mode = Mode.HAND_SELECT
        enterHandFromNeighbor(Region.DISCARD)
        renderAll()
        return
    }
})

controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
    if (!isPlayerTurn) return

    if (mode == Mode.MAIN) { gotoEndTurn(); return }

    if (mode == Mode.BROWSE_PILE) {
        closePanel()
        hideTooltip()
        mode = Mode.MAIN
        focusRowEnemy = false
        focusRegion = browseFrom
        renderAll()
        return
    }

    if (mode == Mode.TARGET_SELECT) {
        hideTargetGlow()
        hideTooltip()

        if (pendingSkillSource == PendingSkillSource.HAND) mode = Mode.HAND_SELECT
        else mode = Mode.PANEL_SELECT

        pendingSkillSource = PendingSkillSource.NONE
        pendingSkillId = 0
        pendingHandCardId = 0

        renderAll()
        return
    }

    if (mode == Mode.POSITIONING) { confirmPositioning(); return }

    if (mode == Mode.PANEL_SELECT) {
        closePanel()
        hideTooltip()
        mode = panelIsPlayer ? Mode.P_UNIT_SELECT : Mode.E_UNIT_SELECT
        renderAll()
        return
    }

    if (mode == Mode.HAND_SELECT || mode == Mode.P_UNIT_SELECT || mode == Mode.E_UNIT_SELECT || mode == Mode.END_TURN) {
        mode = Mode.MAIN
        hideTooltip()
        renderAll()
        return
    }
})

// ---------------- Boot ----------------
LOCATION_MAX_MANA = Math.randomRange(5, 9)
currentTurnCap = LOCATION_MAX_MANA

initUI()
buildDefs()

// Player starts with HERO only on board
pUnits = [makeHeroUnit()]

// Enemy: 2 shelves + 2 units, no hero on board
eUnits = [makeUnitFromCardId(21), makeUnitFromCardId(21), makeAnimalUnit(1), makeAnimalUnit(2)]

// Enemy hero exists off-board for mana spending
eHero = makeHeroUnit()

pHand = []
eHand = []
pDraw = []
eDraw = []
pDiscard = []
eDiscard = []

for (let i = 0; i < defs.length; i++) {
    const d = defs[i]
    pDraw.push(d.id)

    if (d.id != 11 && (d.type == CardType.UNIT || d.type == CardType.STRUCT)) eDraw.push(d.id)
}

// add 5 more cards
for (let k = 0; k < 5; k++) {
    pDraw.push(defs[Math.randomRange(0, defs.length - 1)].id)
    const edDef = defs[Math.randomRange(0, defs.length - 1)]
    if (edDef.id != 11 && (edDef.type == CardType.UNIT || edDef.type == CardType.STRUCT)) eDraw.push(edDef.id)
}

shuffle(pDraw)
shuffle(eDraw)

// Player starts with 4 cards in hand
for (let i = 0; i < 4; i++) drawOne(true)

updateDefeatFlags()
updateManaCounters()

roundFirstIsPlayer = true
beginSideTurn(true, LOCATION_MAX_MANA, true)
