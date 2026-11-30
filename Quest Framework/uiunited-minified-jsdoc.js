const s="questfmwk_end";export const Quest=new class{Waiter=class{killed=!1;questCompletable=!1}
/** @type {Record<string, Quest_Internal>} */;quest={}
/** @type {Record<string, { fn: Function, qs: Map<string, InstanceType<QUESTFMWK["Waiter"]>> }>} */;callbacks={};willCallbacks=["onPlayerChat"];
// Overridable hooks. loadWC() wires onQuestKilled.
onQuestUpdated(s,e){}onQuestKilled(s,e){}tick=()=>this.z_runGfns();z_runFenced(s,...e){if("function"==typeof s)try{return s(...e)}catch(s){console.log("[FENCED FAIL]: "+s)}}
/** Returns true when the generator is finished (or invalid/threw). */z_waitForGFunction(s){return!s||"function"!=typeof s.next||(this.z_runFenced(s.next.bind(s))?.done??!0)}z_runGfns(){for(const s of api.getPlayerIds()){const e=this.quest[s];e&&!e._bgfnkilled&&(this.z_waitForGFunction(e._bgfn)&&this.quest[s]===e&&(e._bgfnkilled=!0))}}
/** Idempotent, so calling it more than once is safe. */z_assignWCCbks(){for(const s of this.willCallbacks){if(this.callbacks[s])continue;const e=this.callbacks[s]={qs:new Map};e.fn=(...s)=>{for(const[t]of e.qs){const u=this.quest[t];if(!u)continue;const{heartbeat:i}=u.q,n=e.qs.get(t);n&&(this.z_runFenced(i.fn?.bind(i),t,n,...s),n.killed&&!i.noKillWhenDone&&this.quest[t]===u&&this.z_killCurrQ(t))}}}}onPlayerLeave(s){this.z_killCurrQ(s,!0)}
/** @param {boolean} silent skip onQuestKilled (use for replacements/removals you handle yourself) */z_killCurrQ(s,e=!1){const t=this.quest[s];t&&(delete this.quest[s],this.callbacks[t.q.heartbeat.callback]?.qs.delete(s),this.z_runFenced(()=>t.q.end?.(s)),e||this.z_runFenced(()=>this.onQuestKilled(s,t.q)))}
/** @param {Quest} willNew */z_newQuest(s,e){const t=this.callbacks[e.heartbeat.callback];if(!t)return console.log(`[QUESTASSIGNFAIL]: Callback '${e.heartbeat.callback}' not initialized`);const u=this.z_runFenced(()=>e.heartbeat.precheck?.(s));// replacing a quest is not "ending" it
if(this.z_killCurrQ(s,!0),u)return void this.z_runFenced(()=>this.onQuestKilled(s,e));const i=this.z_runFenced(()=>e.begin(s)),n=this.quest[s]={q:e,_bgfn:i,_bgfnkilled:!1};t.qs.set(s,new this.Waiter),this.z_waitForGFunction(i)&&this.quest[s]===n&&(n._bgfnkilled=!0),this.z_runFenced(()=>this.onQuestUpdated(s,e))}};export const QuestRegistry=new class{
/** @type {Record<string, Quest>} */quests={}
/** @type {QUESTFMWK} */;qfmwk=Quest;get(s){return"string"==typeof s&&Object.hasOwn(this.quests,s)?this.quests[s]:void 0}assignQuest(s,e){const t=this.get(e);if(!t)return console.log(`[QUESTASSIGNFAIL]: Cannot assign quest '${e}', is unknown`);this.qfmwk.z_newQuest(s,t)}};export const QuestBackpack=new class{
/** @type {Record<string, { qs: Set<string>, _lastUpdIdInfo: string[], currQuest?: string }>} */
assignedQuests={}
/** @type {QUESTREG} */;questReg;constructor(s){this.questReg=s}getQuest(s){return this.questReg.get(s)}isCompletable(s,e){return!0===this.questReg.qfmwk.callbacks[e.heartbeat.callback]?.qs.get(s)?.questCompletable}
// ---- lifecycle ----
onPlayerJoin(s){const e=this.loadDb(s),t=this.assignedQuests[s]={qs:new Set,_lastUpdIdInfo:[],currQuest:void 0};for(const s of e.qs)this.getQuest(s)?t.qs.add(s):console.log(`[QUESTLOADWARNING]: Unknown saved quest '${s}'`);e.currQuest&&t.qs.has(e.currQuest)?t.currQuest=e.currQuest:e.currQuest&&console.log(`[QUESTLOADWARNING]: Saved current quest '${e.currQuest}' is not unlocked`),this.focusQuest(s),UI.RightInfoText.array.append(s,"qfmwkri",[])}onPlayerLeave(s){this.saveDb(s),delete this.assignedQuests[s],this.questReg.qfmwk.onPlayerLeave(s)}
// ---- UI ----
setSidebar(s,e){UI.RightInfoText.array.set(s,"qfmwkri",e)}updateSidebar(s){const e=this.getQuest(this.assignedQuests[s]?.currQuest);if(!e)return this.setSidebar(s,["No Quests Assigned"]);this.setSidebar(s,[{str:"Quest: ",style:{color:"yellow"}},...void 0!==e.icon?[{icon:e.icon}]:[],e.name,"\n",e.description])}createShopItem(s,e,t,u){api.createShopItemForPlayer(s,"Quests",e,{buyButtonText:"Track",customTitle:t.name,description:t.description,image:t.icon??"questionmark",canBuy:u})}updateShopUi(s){const e=this.assignedQuests[s];if(e){for(const t of e._lastUpdIdInfo)api.resetShopItemForPlayer(s,"Quests",t);e._lastUpdIdInfo=[];for(const t of[...e.qs]){const u=this.getQuest(t);u?(e._lastUpdIdInfo.push(t),this.createShopItem(s,t,u,t!==e.currQuest)):(e.qs.delete(t),e.currQuest===t&&(e.currQuest=void 0))}api.createShopItemForPlayer(s,"Quests","nkillable|Remove Quest",{customTitle:"Remove Quest",imageColour:"red",buyButtonText:"Remove",image:"x",description:"Removes a quest.",userInput:{shouldResetSelectionOnOptionsChange:!0,type:"dropdown",dropdownOptions:e._lastUpdIdInfo}})}}
// ---- persistence ----
saveDb(s){const e=this.assignedQuests[s];e&&(e.currQuest?api.setPlayerDbValue(s,"crq",e.currQuest):api.deletePlayerDbValue(s,"crq"),api.setPlayerDbValue(s,"crqs",[...e.qs].join("|")))}loadDb(s){const e=api.getPlayerDbValue(s,"crqs")??"";return{currQuest:api.getPlayerDbValue(s,"crq"),qs:new Set(e?e.split("|"):[])}}
// ---- wiring ----
/** Call once at startup. Routes quest completions into the backpack. */
loadWC(){Quest.onQuestKilled=(s,e)=>this.killCurrQuest(s,e)}killCurrQuest(s,e){const t=this.assignedQuests[s];t?.currQuest&&this.getQuest(t.currQuest)===e&&this.rmQuest(s,t.currQuest)}
// ---- quest management ----
focusQuest(s){const e=this.assignedQuests[s];if(!e)return;e.currQuest&&!this.getQuest(e.currQuest)&&(e.currQuest=void 0),this.updateShopUi(s),this.updateSidebar(s);const t=this.getQuest(e.currQuest);
// Don't restart a quest that's already running (would reset its progress).
t&&this.questReg.qfmwk.quest[s]?.q!==t&&this.questReg.assignQuest(s,e.currQuest)}onPlayerBoughtShopItem(s,e,t,u,i){if("Quests"!==e)return;const n=this.assignedQuests[s];return n?"nkillable|Remove Quest"===t?n.qs.has(i)?void this.rmQuest(s,i):console.log(`[QUESTREMOVEFAIL]: '${i}' is not assigned to you`):n.qs.has(t)?void(n.currQuest!==t&&(n.currQuest=t,this.focusQuest(s))):console.log(`[QUESTSWITCHFAIL]: '${t}' is not unlocked`):void 0}addQuest(s,e){const t=this.assignedQuests[s];if(t)return this.getQuest(e)?void(t.qs.has(e)||(t.qs.add(e),t.currQuest=e,this.focusQuest(s))):console.log(`[WARNING]: Quest '${e}' doesn't exist!`)}rmQuest(s,e){const t=this.assignedQuests[s];if(!t?.qs.has(e))return console.log(`[QUESTREMOVEFAIL]: '${e}' is not assigned`);if(t.qs.delete(e),t.currQuest===e){const e=t.qs.values().next();return t.currQuest=e.done?void 0:e.value,this.questReg.qfmwk.z_killCurrQ(s,!0),void this.focusQuest(s)}this.updateShopUi(s),this.updateSidebar(s)}onPlayerPressedButton(e,t){if(t!==s)return;const u=this.assignedQuests[e],i=this.getQuest(u?.currQuest);i&&this.isCompletable(e,i)&&this.rmQuest(e,u.currQuest)}
// ---- per-tick ----
tick(){for(const e of api.getPlayerIds()){const t=this.assignedQuests[e];if(!t)continue;const u=this.getQuest(t.currQuest),i=!!u&&this.isCompletable(e,u),n=void 0!==UI.customButtons.players[e]?.map[s];i&&!n?UI.customButtons.add(e,s,{description:"End Quest",icon:"pause",keycode:"KeyQ"}):!i&&n&&UI.customButtons.remove(e,s)}}}(QuestRegistry);globalThis.QuestRegistry=QuestRegistry,globalThis.QuestBackpack=QuestBackpack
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
*/;
