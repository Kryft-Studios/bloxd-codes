class BWF {
/**@type{InternalState[]}*/yieldFns=[]
registerWork(/**@type{Work}*/work){
const hook={wasSameTick: false}
this.yieldFns.push({gen: work(hook), hook})
}
tick(){
let sameTick=false
while(!api.isNearInterrupt()){for(let i=this.yieldFns.length-1;i>=0&&!api.isNearInterrupt();i--){
const yf=this.yieldFns[i]
yf.hook.wasSameTick=sameTick;
try{
if(yf.gen.next().done)this.yieldFns.splice(i,1)
}catch(e){console.log(`[FENCEDFAIL]: ${JSON.stringify(e)}`)}
};sameTick=true}
}
}
/**@typedef{fn(hooks: {wasSameTick: boolean}): Generator}Work
*@typedef{{gen: Generator, hook: {wasSameTick: boolean}}}InternalState*/
export const BudgetedWork = new BWF()
globalThis.BWF=BudgetedWork
