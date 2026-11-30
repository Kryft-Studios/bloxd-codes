
class UIUnited{
normaliseToCts(el){
return typeof el==="string"?[el]:el
}
joinEls(els,sep){
const cts=[],s=this.normaliseToCts(sep)
let first=true
for(const a of els){
if(!a)continue
if(!first)cts.push(...s)
cts.push(...this.normaliseToCts(a.info))
first=false
}
return cts
}
maintained=class{
constructor(parent,name,sep="\n"){
this.parent=parent
this.name=name
this.sep=sep
}
array={
_:{},
onPlayerLeave(myId){
delete this._[myId]
},
onPlayerJoin(myId){
this._[myId]={arr:[],map:{}}
},
setRaw(myId,ind,id,ctsOrStr){
const p=this._[myId]
if(!p)return
p.arr[ind]={id,info:ctsOrStr}
p.map[id]=ind
this.flush(myId)
},
set(myId,id,ctsOrStr){
const p=this._[myId]
const ind=p?.map[id]
if(ind===undefined)return console.log(`[UIUNITED] Attempted accessing unknown id "${id}"`)
p.arr[ind].info=ctsOrStr
this.flush(myId)
},
get(myId,id){
const p=this._[myId]
const ind=p?.map[id]
if(ind===undefined)return console.log(`[UIUNITED] Attempted accessing unknown id "${id}"`)
return p.arr[ind].info
},
has(myId,id){
return this._[myId]?.map[id]!==undefined
},
append(myId,id,ctsOrStr){
const p=this._[myId]
if(!p)return
if(p.map[id]!==undefined)return this.set(myId,id,ctsOrStr)
p.map[id]=p.arr.length
p.arr.push({id,info:ctsOrStr})
this.flush(myId)
},
unshift(myId,id,ctsOrStr){
const p=this._[myId]
if(!p)return
if(p.map[id]!==undefined)return this.set(myId,id,ctsOrStr)
p.arr.unshift({id,info:ctsOrStr})
for(let i=0;i<p.arr.length;i++)p.map[p.arr[i].id]=i
this.flush(myId)
},
remove(myId,id){
const p=this._[myId]
const ind=p?.map[id]
if(ind===undefined)return false
p.arr.splice(ind,1)
delete p.map[id]
for(let i=ind;i<p.arr.length;i++)p.map[p.arr[i].id]=i
this.flush(myId)
return true
},
flush:(myId)=>{
this.parent.z_set(myId,this.name,this.get(myId))
}
}
get(myId){
const p=this.array._[myId]
return p?this.parent.joinEls(p.arr,this.sep):[]
}
flush(myId){
this.parent.z_set(myId,this.name,this.get(myId))
}
}
constructor(){
for(const name of [
"middleTextLower",
"middleTextUpper",
"middleTextTop",
"RightInfoText"
]){
this[name]=new this.maintained(this,name)
}
this.customButtons=new this.CustomButtons(this)
this.interceptAPI()
}
unknownError(callName,actualName){
console.log(`[UNKNOWNSETTER] Unknown Interceptor at "${callName}", Please replace all calls of "${callName}" with UIUnited["${actualName}"](...)`)
}
validateUnknown(marker,callName){
if(!marker)this.unknownError(callName,callName)
return !!marker
}
z_set(myId,copt,val){
console.log(myId, copt, val)
this.oldapi.setClientOption(myId,copt,val)
}
interceptAPI(){
this.oldapi={...api}
const interceptedCOPTS=new Set([
"middleTextLower","middleTextUpper","middleTextTop",
"RightInfoText","customButtons"
])
const oldapi=this.oldapi
const self=this
api={
...oldapi,
setClientOption(myId,copt,val,secretMarker){
if(interceptedCOPTS.has(copt)){
if(self.validateUnknown(secretMarker,copt))
oldapi.setClientOption(myId,copt,val)
}else oldapi.setClientOption(myId,copt,val)
},
queueMiddleTextLower(){
self.unknownError("queueMiddleTextLower","middleTextLower")
return ""
},
queueMiddleTextUpper(){
self.unknownError("queueMiddleTextUpper","middleTextUpper")
return ""
}
}
}

CustomButtons=class{
constructor(parent){
this.parent=parent
this.players={}
}
onPlayerJoin(myId){
this.players[myId]={arr:[],map:{}}
}
onPlayerLeave(myId){
delete this.players[myId]
}
add(myId,id,info){
const p=this.players[myId]
if(!p)return
const button={...info,id}
const ind=p.map[id]
if(ind!==undefined){
p.arr[ind]=button
}else{
p.map[id]=p.arr.length
p.arr.push(button)
}
this.flush(myId)
}
remove(myId,id){
const p=this.players[myId]
const ind=p?.map[id]
if(ind===undefined)return false
p.arr.splice(ind,1)
delete p.map[id]
for(let i=ind;i<p.arr.length;i++){
p.map[p.arr[i].id]=i
}
this.flush(myId)
return true
}
get(myId,id){
const p=this.players[myId]
const ind=p?.map[id]
if(ind===undefined)return console.log(`[UIUNITED] Attempted accessing unknown button id "${id}"`)
return p.arr[ind]
}
flush(myId){
const p=this.players[myId]
if(!p)return
this.parent.z_set(myId,"customButtons",p.arr)
}
}
}
export const UI = new UIUnited()
globalThis.UI=UI
