const END_BUTTON_ID = "questfmwk_end"
const FALLBACK_ICON = "questionmark" // placeholder, swap for a real icon asset
const NO_QUEST_TEXT = () => ["No Quests Assigned"]

class QUESTFMWK {
Waiter = class {
killed = false
questCompletable = false
}

/** @type {Record<string, Quest_Internal>} */
quest = {}

/** @type {Record<string, { fn: Function, qs: Map<string, InstanceType<QUESTFMWK["Waiter"]>> }>} */
callbacks = {}

willCallbacks = ["onPlayerChat"]

// Overridable hooks. loadWC() wires onQuestKilled.
onQuestUpdated(myId, quest) {}
onQuestKilled(myId, quest) {}

tick = () => this.z_runGfns()

z_runFenced(fn, ...args) {
if (typeof fn !== "function") return
try {
return fn(...args)
} catch (e) {
console.log("[FENCED FAIL]: " + e)
}
}

/** Returns true when the generator is finished (or invalid/threw). */
z_waitForGFunction(gfn) {
if (!gfn || typeof gfn.next !== "function") return true
return this.z_runFenced(gfn.next.bind(gfn))?.done ?? true
}

z_runGfns() {
for (const myId of api.getPlayerIds()) {
const curr = this.quest[myId]
if (!curr || curr._bgfnkilled) continue
if (this.z_waitForGFunction(curr._bgfn) && this.quest[myId] === curr) {
curr._bgfnkilled = true
}
}
}

/** Idempotent, so calling it more than once is safe. */
z_assignWCCbks() {
for (const name of this.willCallbacks) {
if (this.callbacks[name]) continue
const entry = (this.callbacks[name] = { qs: new Map() })
entry.fn = (...args) => {
for (const [myId] of entry.qs) {
const curr = this.quest[myId]
if (!curr) continue
const { heartbeat } = curr.q
const waiter = entry.qs.get(myId)
if (!waiter) continue
this.z_runFenced(heartbeat.fn?.bind(heartbeat), myId, waiter, ...args)
if (waiter.killed && !heartbeat.noKillWhenDone && this.quest[myId] === curr) {
this.z_killCurrQ(myId)
}
}
}
}
}

onPlayerLeave(myId) {
this.z_killCurrQ(myId, true)
}

/** @param {boolean} silent skip onQuestKilled (use for replacements/removals you handle yourself) */
z_killCurrQ(myId, silent = false) {
const curr = this.quest[myId]
if (!curr) return

delete this.quest[myId]
this.callbacks[curr.q.heartbeat.callback]?.qs.delete(myId)
this.z_runFenced(() => curr.q.end?.(myId))
if (!silent) this.z_runFenced(() => this.onQuestKilled(myId, curr.q))
}

/** @param {Quest} willNew */
z_newQuest(myId, willNew) {
const callback = this.callbacks[willNew.heartbeat.callback]
if (!callback) {
return console.log(`[QUESTASSIGNFAIL]: Callback '${willNew.heartbeat.callback}' not initialized`)
}

const alreadyDone = this.z_runFenced(() => willNew.heartbeat.precheck?.(myId))
this.z_killCurrQ(myId, true) // replacing a quest is not "ending" it

if (alreadyDone) {
this.z_runFenced(() => this.onQuestKilled(myId, willNew))
return
}

const gfn = this.z_runFenced(() => willNew.begin(myId))
const curr = (this.quest[myId] = { q: willNew, _bgfn: gfn, _bgfnkilled: false })
callback.qs.set(myId, new this.Waiter())

if (this.z_waitForGFunction(gfn) && this.quest[myId] === curr) curr._bgfnkilled = true
this.z_runFenced(() => this.onQuestUpdated(myId, willNew))
}
}

export const Quest = new QUESTFMWK()

class QUESTREG {
/** @type {Record<string, Quest>} */ quests = {}
/** @type {QUESTFMWK} */ qfmwk = Quest

get(id) {
return typeof id === "string" && Object.hasOwn(this.quests, id) ? this.quests[id] : undefined
}

assignQuest(myId, id) {
const q = this.get(id)
if (!q) return console.log(`[QUESTASSIGNFAIL]: Cannot assign quest '${id}', is unknown`)
this.qfmwk.z_newQuest(myId, q)
}
}

export const QuestRegistry = new QUESTREG()

class QUESTBKPK {
/** @type {Record<string, { qs: Set<string>, _lastUpdIdInfo: string[], currQuest?: string }>} */
assignedQuests = {}

/** @type {QUESTREG} */ questReg

constructor(questReg) {
this.questReg = questReg
}

getQuest(id) {
return this.questReg.get(id)
}

isCompletable(myId, q) {
return this.questReg.qfmwk.callbacks[q.heartbeat.callback]?.qs.get(myId)?.questCompletable === true
}

// ---- lifecycle ----

onPlayerJoin(myId) {
const loaded = this.loadDb(myId)
const aq = (this.assignedQuests[myId] = { qs: new Set(), _lastUpdIdInfo: [], currQuest: undefined })

for (const id of loaded.qs) {
if (this.getQuest(id)) aq.qs.add(id)
else console.log(`[QUESTLOADWARNING]: Unknown saved quest '${id}'`)
}

if (loaded.currQuest && aq.qs.has(loaded.currQuest)) aq.currQuest = loaded.currQuest
else if (loaded.currQuest) console.log(`[QUESTLOADWARNING]: Saved current quest '${loaded.currQuest}' is not unlocked`)

this.focusQuest(myId)
}

onPlayerLeave(myId) {
this.saveDb(myId)
delete this.assignedQuests[myId]
this.questReg.qfmwk.onPlayerLeave(myId)
}

// ---- UI ----

setSidebar(myId, cts) {
api.setClientOption(myId, "RightInfoText", cts)
}

updateSidebar(myId) {
const q = this.getQuest(this.assignedQuests[myId]?.currQuest)
if (!q) return this.setSidebar(myId, NO_QUEST_TEXT())

this.setSidebar(myId, [
{ str: "Quest: ", style: { color: "yellow" } },
...(q.icon !== undefined ? [{ icon: q.icon }] : []),
q.name,
"\n",
q.description,
])
}

createShopItem(myId, id, q, canBuy) {
api.createShopItemForPlayer(myId, "Quests", id, {
buyButtonText: "Track",
customTitle: q.name,
description: q.description,
image: q.icon ?? FALLBACK_ICON,
canBuy,
})
}

updateShopUi(myId) {
const aq = this.assignedQuests[myId]
if (!aq) return

for (const id of aq._lastUpdIdInfo) api.resetShopItemForPlayer(myId, "Quests", id)
aq._lastUpdIdInfo = []

for (const id of [...aq.qs]) {
const q = this.getQuest(id)
if (!q) {
aq.qs.delete(id)
if (aq.currQuest === id) aq.currQuest = undefined
continue
}
aq._lastUpdIdInfo.push(id)
this.createShopItem(myId, id, q, id !== aq.currQuest)
}
api.createShopItemForPlayer(myId, "Quests", "nkillable|Remove Quest", {customTitle: "Remove Quest", imageColour: "red",buyButtonText: "Remove" ,image:"x", description: "Removes a quest.", "userInput": {shouldResetSelectionOnOptionsChange: true, "type": "dropdown", "dropdownOptions": aq._lastUpdIdInfo}})
}

// ---- persistence ----

saveDb(myId) {
const aq = this.assignedQuests[myId]
if (!aq) return
if (aq.currQuest) api.setPlayerDbValue(myId, "crq", aq.currQuest)
else api.deletePlayerDbValue(myId, "crq")
api.setPlayerDbValue(myId, "crqs", [...aq.qs].join("|"))
}

loadDb(myId) {
const saved = api.getPlayerDbValue(myId, "crqs") ?? ""
return {
currQuest: api.getPlayerDbValue(myId, "crq"),
qs: new Set(saved ? saved.split("|") : []),
}
}

// ---- wiring ----

/** Call once at startup. Routes quest completions into the backpack. */
loadWC() {
Quest.onQuestKilled = (myId, quest) => this.killCurrQuest(myId, quest)
}

killCurrQuest(myId, quest) {
const aq = this.assignedQuests[myId]
if (aq?.currQuest && this.getQuest(aq.currQuest) === quest) {
this.rmQuest(myId, aq.currQuest)
}
}

// ---- quest management ----

focusQuest(myId) {
const aq = this.assignedQuests[myId]
if (!aq) return

if (aq.currQuest && !this.getQuest(aq.currQuest)) aq.currQuest = undefined

this.updateShopUi(myId)
this.updateSidebar(myId)

const q = this.getQuest(aq.currQuest)
// Don't restart a quest that's already running (would reset its progress).
if (q && this.questReg.qfmwk.quest[myId]?.q !== q) {
this.questReg.assignQuest(myId, aq.currQuest)
}
}

onPlayerBoughtShopItem(myId, cat, key, item, userInput) {
if (cat !== "Quests") return
const aq = this.assignedQuests[myId]
if (!aq) return
if(key==="nkillable|Remove Quest"){
if(!aq.qs.has(userInput))return console.log(`[QUESTREMOVEFAIL]: '${userInput}' is not assigned to you`)
this.rmQuest(myId, userInput)
return
}

if (!aq.qs.has(key)) return console.log(`[QUESTSWITCHFAIL]: '${key}' is not unlocked`)
if (aq.currQuest === key) return

aq.currQuest = key
this.focusQuest(myId)
}

addQuest(myId, id) {
const aq = this.assignedQuests[myId]
if (!aq) return
if (!this.getQuest(id)) return console.log(`[WARNING]: Quest '${id}' doesn't exist!`)
if (aq.qs.has(id)) return

aq.qs.add(id)
aq.currQuest = id
this.focusQuest(myId)
}

rmQuest(myId, id) {
const aq = this.assignedQuests[myId]
if (!aq?.qs.has(id)) return console.log(`[QUESTREMOVEFAIL]: '${id}' is not assigned`)

aq.qs.delete(id)

if (aq.currQuest === id) {
const next = aq.qs.values().next()
aq.currQuest = next.done ? undefined : next.value
this.questReg.qfmwk.z_killCurrQ(myId, true)
this.focusQuest(myId)
return
}

this.updateShopUi(myId)
this.updateSidebar(myId)
}

onPlayerPressedButton(myId, button) {
if (button !== END_BUTTON_ID) return
const aq = this.assignedQuests[myId]
const q = this.getQuest(aq?.currQuest)
if (q && this.isCompletable(myId, q)) this.rmQuest(myId, aq.currQuest)
}

// ---- per-tick ----

tick() {
for (const myId of api.getPlayerIds()) {
const aq = this.assignedQuests[myId]
if (!aq) continue

const q = this.getQuest(aq.currQuest)
const prev = api.getClientOption(myId, "customButtons") ?? []
const hasEnd = prev.some(b => b.id === END_BUTTON_ID)
const completable = !!q && this.isCompletable(myId, q)

if (completable && !hasEnd) {
api.setClientOption(myId, "customButtons", [
...prev,
{ id: END_BUTTON_ID, description: "End Quest", icon: "pause", keycode: "KeyQ" },
])
} else if (!completable && hasEnd) {
api.setClientOption(myId, "customButtons", prev.filter(b => b.id !== END_BUTTON_ID))
}
}
}
}

export const QuestBackpack = new QUESTBKPK(QuestRegistry)
globalThis.QuestRegistry = QuestRegistry
globalThis.QuestBackpack = QuestBackpack

/**
@typedef{QUESTFMWK}QUEST
@typedef{{q:Quest,_bgfn:Generator,_bgfnkilled:boolean}}Quest_Internal
@typedef{{
name:string|import("@bloxd").CustomTextStyling,
description:string|import("@bloxd").CustomTextStyling,
icon?:string,
begin(myId:string):Generator,
heartbeat:{
callback:import("@bloxd").UserCallbacks,
precheck?:(myId:string)=>boolean,
noKillWhenDone?:boolean,
fn(myId:string,waiter:InstanceType<QUEST["Waiter"]>,...args:any[]):any
},
end?(myId:string):any
}}Quest
*/
