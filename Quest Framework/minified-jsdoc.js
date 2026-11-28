// write or paste code here
const s="questfmwk_end";export const Quest=new class{Waiter=class{killed=!1;questCompletable=!1}
/** @type {Record<string, Quest_Internal>} */;quest={}
/** @type {Record<string, { fn: Function, qs: Map<string, InstanceType<QUESTFMWK["Waiter"]>> }>} */;callbacks={};willCallbacks=["onPlayerChat"];
// Overridable hooks. loadWC() wires onQuestKilled.
onQuestUpdated(s,t){}onQuestKilled(s,t){}tick=()=>this.z_runGfns();z_runFenced(s,...t){if("function"==typeof s)try{return s(...t)}catch(s){console.log("[FENCED FAIL]: "+s)}}
/** Returns true when the generator is finished (or invalid/threw). */z_waitForGFunction(s){return!s||"function"!=typeof s.next||(this.z_runFenced(s.next.bind(s))?.done??!0)}z_runGfns(){for(const s of api.getPlayerIds()){const t=this.quest[s];t&&!t._bgfnkilled&&(this.z_waitForGFunction(t._bgfn)&&this.quest[s]===t&&(t._bgfnkilled=!0))}}
/** Idempotent, so calling it more than once is safe. */z_assignWCCbks(){for(const s of this.willCallbacks){if(this.callbacks[s])continue;const t=this.callbacks[s]={qs:new Map};t.fn=(...s)=>{for(const[e]of t.qs){const i=this.quest[e];if(!i)continue;const{heartbeat:u}=i.q,n=t.qs.get(e);n&&(this.z_runFenced(u.fn?.bind(u),e,n,...s),n.killed&&!u.noKillWhenDone&&this.quest[e]===i&&this.z_killCurrQ(e))}}}}onPlayerLeave(s){this.z_killCurrQ(s,!0)}
/** @param {boolean} silent skip onQuestKilled (use for replacements/removals you handle yourself) */z_killCurrQ(s,t=!1){const e=this.quest[s];e&&(delete this.quest[s],this.callbacks[e.q.heartbeat.callback]?.qs.delete(s),this.z_runFenced(()=>e.q.end?.(s)),t||this.z_runFenced(()=>this.onQuestKilled(s,e.q)))}
/** @param {Quest} willNew */z_newQuest(s,t){const e=this.callbacks[t.heartbeat.callback];if(!e)return console.log(`[QUESTASSIGNFAIL]: Callback '${t.heartbeat.callback}' not initialized`);const i=this.z_runFenced(()=>t.heartbeat.precheck?.(s));// replacing a quest is not "ending" it
if(this.z_killCurrQ(s,!0),i)return void this.z_runFenced(()=>this.onQuestKilled(s,t));const u=this.z_runFenced(()=>t.begin(s)),n=this.quest[s]={q:t,_bgfn:u,_bgfnkilled:!1};e.qs.set(s,new this.Waiter),this.z_waitForGFunction(u)&&this.quest[s]===n&&(n._bgfnkilled=!0),this.z_runFenced(()=>this.onQuestUpdated(s,t))}};export const QuestRegistry=new class{
/** @type {Record<string, Quest>} */quests={}
/** @type {QUESTFMWK} */;qfmwk=Quest;get(s){return"string"==typeof s&&Object.hasOwn(this.quests,s)?this.quests[s]:void 0}assignQuest(s,t){const e=this.get(t);if(!e)return console.log(`[QUESTASSIGNFAIL]: Cannot assign quest '${t}', is unknown`);this.qfmwk.z_newQuest(s,e)}};export const QuestBackpack=new class{
/** @type {Record<string, { qs: Set<string>, _lastUpdIdInfo: string[], currQuest?: string }>} */
assignedQuests={}
/** @type {QUESTREG} */;questReg;constructor(s){this.questReg=s}getQuest(s){return this.questReg.get(s)}isCompletable(s,t){return!0===this.questReg.qfmwk.callbacks[t.heartbeat.callback]?.qs.get(s)?.questCompletable}
// ---- lifecycle ----
onPlayerJoin(s){const t=this.loadDb(s),e=this.assignedQuests[s]={qs:new Set,_lastUpdIdInfo:[],currQuest:void 0};for(const s of t.qs)this.getQuest(s)?e.qs.add(s):console.log(`[QUESTLOADWARNING]: Unknown saved quest '${s}'`);t.currQuest&&e.qs.has(t.currQuest)?e.currQuest=t.currQuest:t.currQuest&&console.log(`[QUESTLOADWARNING]: Saved current quest '${t.currQuest}' is not unlocked`),this.focusQuest(s)}onPlayerLeave(s){this.saveDb(s),delete this.assignedQuests[s],this.questReg.qfmwk.onPlayerLeave(s)}
// ---- UI ----
setSidebar(s,t){api.setClientOption(s,"RightInfoText",t)}updateSidebar(s){const t=this.getQuest(this.assignedQuests[s]?.currQuest);if(!t)return this.setSidebar(s,["No Quests Assigned"]);this.setSidebar(s,[{str:"Quest: ",style:{color:"yellow"}},...void 0!==t.icon?[{icon:t.icon}]:[],t.name,"\n",t.description])}createShopItem(s,t,e,i){api.createShopItemForPlayer(s,"Quests",t,{buyButtonText:"Track",customTitle:e.name,description:e.description,image:e.icon??"questionmark",canBuy:i})}updateShopUi(s){const t=this.assignedQuests[s];if(t){for(const e of t._lastUpdIdInfo)api.resetShopItemForPlayer(s,"Quests",e);t._lastUpdIdInfo=[];for(const e of[...t.qs]){const i=this.getQuest(e);i?(t._lastUpdIdInfo.push(e),this.createShopItem(s,e,i,e!==t.currQuest)):(t.qs.delete(e),t.currQuest===e&&(t.currQuest=void 0))}api.createShopItemForPlayer(s,"Quests","nkillable|Remove Quest",{customTitle:"Remove Quest",imageColour:"red",buyButtonText:"Remove",image:"x",description:"Removes a quest.",userInput:{shouldResetSelectionOnOptionsChange:!0,type:"dropdown",dropdownOptions:t._lastUpdIdInfo}})}}
// ---- persistence ----
saveDb(s){const t=this.assignedQuests[s];t&&(t.currQuest?api.setPlayerDbValue(s,"crq",t.currQuest):api.deletePlayerDbValue(s,"crq"),api.setPlayerDbValue(s,"crqs",[...t.qs].join("|")))}loadDb(s){const t=api.getPlayerDbValue(s,"crqs")??"";return{currQuest:api.getPlayerDbValue(s,"crq"),qs:new Set(t?t.split("|"):[])}}
// ---- wiring ----
/** Call once at startup. Routes quest completions into the backpack. */
loadWC(){Quest.onQuestKilled=(s,t)=>this.killCurrQuest(s,t)}killCurrQuest(s,t){const e=this.assignedQuests[s];e?.currQuest&&this.getQuest(e.currQuest)===t&&this.rmQuest(s,e.currQuest)}
// ---- quest management ----
focusQuest(s){const t=this.assignedQuests[s];if(!t)return;t.currQuest&&!this.getQuest(t.currQuest)&&(t.currQuest=void 0),this.updateShopUi(s),this.updateSidebar(s);const e=this.getQuest(t.currQuest);
// Don't restart a quest that's already running (would reset its progress).
e&&this.questReg.qfmwk.quest[s]?.q!==e&&this.questReg.assignQuest(s,t.currQuest)}onPlayerBoughtShopItem(s,t,e,i,u){if("Quests"!==t)return;const n=this.assignedQuests[s];return n?"nkillable|Remove Quest"===e?n.qs.has(u)?void this.rmQuest(s,u):console.log(`[QUESTREMOVEFAIL]: '${u}' is not assigned to you`):n.qs.has(e)?void(n.currQuest!==e&&(n.currQuest=e,this.focusQuest(s))):console.log(`[QUESTSWITCHFAIL]: '${e}' is not unlocked`):void 0}addQuest(s,t){const e=this.assignedQuests[s];if(e)return this.getQuest(t)?void(e.qs.has(t)||(e.qs.add(t),e.currQuest=t,this.focusQuest(s))):console.log(`[WARNING]: Quest '${t}' doesn't exist!`)}rmQuest(s,t){const e=this.assignedQuests[s];if(!e?.qs.has(t))return console.log(`[QUESTREMOVEFAIL]: '${t}' is not assigned`);if(e.qs.delete(t),e.currQuest===t){const t=e.qs.values().next();return e.currQuest=t.done?void 0:t.value,this.questReg.qfmwk.z_killCurrQ(s,!0),void this.focusQuest(s)}this.updateShopUi(s),this.updateSidebar(s)}onPlayerPressedButton(t,e){if(e!==s)return;const i=this.assignedQuests[t],u=this.getQuest(i?.currQuest);u&&this.isCompletable(t,u)&&this.rmQuest(t,i.currQuest)}
// ---- per-tick ----
tick(){for(const t of api.getPlayerIds()){const e=this.assignedQuests[t];if(!e)continue;const i=this.getQuest(e.currQuest),u=api.getClientOption(t,"customButtons")??[],n=u.some(t=>t.id===s),o=!!i&&this.isCompletable(t,i);o&&!n?api.setClientOption(t,"customButtons",[...u,{id:s,description:"End Quest",icon:"pause",keycode:"KeyQ"}]):!o&&n&&api.setClientOption(t,"customButtons",u.filter(t=>t.id!==s))}}}(QuestRegistry);globalThis.QuestRegistry=QuestRegistry,globalThis.QuestBackpack=QuestBackpack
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
