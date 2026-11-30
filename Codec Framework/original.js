
class BitWriter{
curr=0;
used=0;
out="";

write(value,width){
if(!Number.isSafeInteger(width)||width<0||width>32)throw new Error("Invalid bit width");
if(!Number.isSafeInteger(value)||value<0||value>=2**width)throw new Error("Value does not fit bit width");

while(width>0){
const take=Math.min(16-this.used,width);
const base=2**take;
const part=value%base;

this.curr+=part*2**this.used;
value=Math.floor(value/base);
width-=take;
this.used+=take;

if(this.used===16){
this.out+=String.fromCharCode(this.curr);
this.curr=0;
this.used=0;
}
}
}

writeString(str){
for(let i=0;i<str.length;i++)this.write(str.charCodeAt(i),16);
}

finish(){
if(this.used)this.out+=String.fromCharCode(this.curr);
return this.out;
}
}

class BitReader{
pos=0;
constructor(str){
if(typeof str!=="string")throw new TypeError("Expected encoded string");
this.str=str;
}

get remainingBits(){
return this.str.length*16-this.pos;
}

read(width){
if(!Number.isSafeInteger(width)||width<0||width>32)throw new Error("Invalid bit width");
if(width>this.remainingBits)throw new Error("Unexpected end of encoded data");

let result=0,shift=0;

while(width>0){
const index=Math.floor(this.pos/16);
const offset=this.pos%16;
const take=Math.min(16-offset,width);
const base=2**take;
const unit=this.str.charCodeAt(index);
const part=Math.floor(unit/2**offset)%base;

result+=part*2**shift;
this.pos+=take;
shift+=take;
width-=take;
}

return result;
}

readString(length){
if(!Number.isSafeInteger(length)||length<0)throw new Error("Invalid string length");
if(length>Math.floor(this.remainingBits/16))throw new Error("Unexpected end of encoded string");

let out="";
for(let i=0;i<length;i++)out+=String.fromCharCode(this.read(16));
return out;
}

assertPadding(){
const remaining=this.remainingBits;
if(remaining>15)throw new Error("Unexpected trailing encoded data");
if(remaining&&this.read(remaining)!==0)throw new Error("Corrupted padding bits");
}
}

class CodecFramework{
LENGTH_ENUM={DYNAMIC:0,FIXED:1,RANGED:2};

getMinBitsSupportingUint(n){
if(!Number.isSafeInteger(n)||n<0)throw new Error("Expected unsigned integer");
let b=0;
while(n>=2**b)b++;
return b;
}

getMinBitsSupportingInt(n){
if(!Number.isSafeInteger(n))throw new Error("Expected integer");
let b=1;
while(n<-(2**(b-1))||n>=2**(b-1))b++;
return b;
}

/** @param {LengthConfig} length */
interpretLengthCfg(length){
length??={type:this.LENGTH_ENUM.DYNAMIC};

if(length.type===this.LENGTH_ENUM.DYNAMIC){
return {type:0};
}

if(length.type===this.LENGTH_ENUM.FIXED){
if(!Number.isSafeInteger(length.length)||length.length<0)throw new Error("Invalid fixed length");
return {
type:1,
length:length.length,
lengthBits:length.length
};
}

if(length.type===this.LENGTH_ENUM.RANGED){
const range=length.range;
if(!Array.isArray(range)||range.length!==2||!range.every(Number.isSafeInteger)||range[1]<range[0]){
throw new Error("Invalid ranged length configuration");
}
return {
type:2,
range,
rangeBits:this.getMinBitsSupportingUint(range[1]-range[0])
};
}

throw new Error("Invalid length configuration");
}

writeLength(writer,value,cfg){
if(!Number.isSafeInteger(value)||value<0)throw new Error("Invalid length value");

const c=this.interpretLengthCfg(cfg);

if(c.type===0){
writer.write(value,32);
}else if(c.type===1){
if(value!==c.length)throw new Error("Fixed length mismatch: expected "+c.length+", got "+value);
}else{
if(c.range[0]<0)throw new Error("Length ranges cannot be negative");
if(value<c.range[0]||value>c.range[1])throw new Error("Length outside configured range");
writer.write(value-c.range[0],c.rangeBits);
}
}

readLength(reader,cfg){
const c=this.interpretLengthCfg(cfg);

if(c.type===0)return reader.read(32);
if(c.type===1)return c.length;

if(c.range[0]<0)throw new Error("Length ranges cannot be negative");
return reader.read(c.rangeBits)+c.range[0];
}

getNumberWidth(c){
const width=c.type===0?32:c.type===1?c.lengthBits:c.rangeBits;
if(width>32||c.type!==2&&width<1)throw new Error("Invalid integer bit width");
return width;
}

writeNumber(writer,value,cfg){
if(!Number.isSafeInteger(value))throw new Error("Expected safe integer");

const c=this.interpretLengthCfg(cfg.length);
const width=this.getNumberWidth(c);
let v=value;

if(c.type===2){
if(value<c.range[0]||value>c.range[1])throw new Error("Number outside configured range");
v=value-c.range[0];
}else if(cfg.signed){
const min=-(2**(width-1));
const max=2**(width-1)-1;
if(value<min||value>max)throw new Error("Signed integer overflow");
if(value<0)v+=2**width;
}else{
if(value<0||value>=2**width)throw new Error("Unsigned integer overflow");
}

writer.write(v,width);
}

readNumber(reader,cfg){
const c=this.interpretLengthCfg(cfg.length);
const width=this.getNumberWidth(c);
let v=reader.read(width);

if(c.type===2)return v+c.range[0];

if(cfg.signed&&v>=2**(width-1))v-=2**width;
return v;
}

getCharsetInfo(charset){
if(!(charset instanceof Map))throw new Error("Charset must be a Map");

const reverse=new Map();
for(const [char,index] of charset){
if(typeof char!=="string"||char.length!==1)throw new Error("Charset keys must be single UTF-16 code units");
if(!Number.isSafeInteger(index)||index<0||index>=charset.size)throw new Error("Invalid charset index");
if(reverse.has(index))throw new Error("Duplicate charset index");
reverse.set(index,char);
}

return {
reverse,
width:this.getMinBitsSupportingUint(charset.size-1)
};
}

encodeValue(writer,value,cfg){
if(!cfg||typeof cfg!=="object")throw new Error("Invalid encoding configuration");

switch(cfg.type){

case "number":
this.writeNumber(writer,value,cfg);
break;

case "string":{
if(typeof value!=="string")throw new Error("Expected string");

const length=value.length;
this.writeLength(writer,length,cfg.length);

if(cfg.charset){
const {width}=this.getCharsetInfo(cfg.charset);

for(let i=0;i<length;i++){
const index=cfg.charset.get(value[i]);
if(index===undefined)throw new Error("Character not in charset");
writer.write(index,width);
}
}else{
writer.writeString(value);
}
break;
}

case "array":{
if(!Array.isArray(value))throw new Error("Expected array");

this.writeLength(writer,value.length,cfg.length);
for(let i=0;i<value.length;i++){
this.encodeValue(writer,value[i],cfg.element);
}
break;
}

case "tuple":{
if(!Array.isArray(value)||value.length!==cfg.tuple.length)throw new Error("Tuple length mismatch");

for(let i=0;i<cfg.tuple.length;i++){
this.encodeValue(writer,value[i],cfg.tuple[i]);
}
break;
}

case "object":{
if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Expected object");

for(const key of Object.keys(cfg.properties)){
if(!Object.prototype.hasOwnProperty.call(value,key))throw new Error("Missing property: "+key);
this.encodeValue(writer,value[key],cfg.properties[key]);
}
break;
}

default:
throw new Error("Unknown encoding type: "+cfg.type);
}
}

decodeValue(reader,cfg){
if(!cfg||typeof cfg!=="object")throw new Error("Invalid encoding configuration");

switch(cfg.type){

case "number":
return this.readNumber(reader,cfg);

case "string":{
const length=this.readLength(reader,cfg.length);

if(!cfg.charset)return reader.readString(length);

const {reverse,width}=this.getCharsetInfo(cfg.charset);
let out="";

for(let i=0;i<length;i++){
const char=reverse.get(reader.read(width));
if(char===undefined)throw new Error("Invalid charset index");
out+=char;
}
return out;
}

case "array":{
const length=this.readLength(reader,cfg.length);
const out=new Array(length);

for(let i=0;i<length;i++){
out[i]=this.decodeValue(reader,cfg.element);
}
return out;
}

case "tuple":{
const out=[];

for(const element of cfg.tuple){
out.push(this.decodeValue(reader,element));
}
return out;
}

case "object":{
const out={};

for(const key of Object.keys(cfg.properties)){
Object.defineProperty(out,key,{
value:this.decodeValue(reader,cfg.properties[key]),
writable:true,
enumerable:true,
configurable:true
});
}
return out;
}

default:
throw new Error("Unknown encoding type: "+cfg.type);
}
}

encode(value,cfg){
const writer=new BitWriter();
this.encodeValue(writer,value,cfg);
return writer.finish();
}

decode(str,cfg){
const reader=new BitReader(str);
const result=this.decodeValue(reader,cfg);
reader.assertPadding();
return result;
}
}

export const Codec=new CodecFramework();
globalThis.Codec = Codec
/**
@typedef{{isStr: false, length: number, bits: number}|{isStr: true, str: string}}InternalBits
@typedef{InternalBits[]}InternalBitsArray
@typedef{CodecFramework["LENGTH_ENUM"]}len
  @typedef {
   {type: len["DYNAMIC"]} |
   {type: len["FIXED"], length: number} |
   {type: len["RANGED"], range: [number,number]}
 } LengthConfig
 @typedef {{type: len["DYNAMIC"]}|{type: len["FIXED"], lengthBits: number}|{type:len["FIXED"],range: [number,number],rangeBits:number}}InterpretLengthConfig
 * @typedef {{
 *   type: "number",
 *   length?: LengthConfig,
 * }}NumberEncoding
 * @typedef {{
 *   type: "string",
 *   length: LengthConfig,
 *   charset?: Map<string, number>
 * }} StringEncoding
 *
 * @typedef {{
 *   type: "array",
 *   length: LengthConfig,
 *   element: EncodingConfig
 * }} ArrayEncoding
 * @typedef {{
 type: "tuple",
 tuple: EncodingConfig[]
 }}
 * @typedef {{
 *   type: "object",
 *   properties: Record<string, EncodingConfig>
 * }} ObjectEncoding
 *
 * @typedef {IntEncoding | FloatConfig | StringEncoding | ArrayEncoding | ObjectEncoding} EncodingConfig
 */
