// Test the real request loop with deterministic hook and Decky RPC substitutes.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

const code = ts.transpileModule(readFileSync("src/library/usePages.ts", "utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
let current, dispose, scheduled, answer;
const requests=[];
const react={
  useState(initial) {
    current=initial;
    return [current,value=>{current=typeof value==="function"?value(current):value;}];
  },
  useRef:current=>({current}),
  useCallback:fn=>fn,
  useEffect:fn=>{dispose=fn();}
};
const api={listCatalog:async request=>{requests.push(request);return answer();}};
const hooks={};
new Function("exports","require","setTimeout","clearTimeout",code)(
  hooks,name=>name==="react"?react:api,fn=>{scheduled=fn;},()=>{});
const pages=hooks.usePages("demo","all","all","官方",true,0,1024);
const result=(page,item,snapshot)=>({status:"success",data:{page,items:[item],has_more:true,total:4,snapshot}});
answer=()=>result(1,"A","s1");
await scheduled();
assert.equal(requests[0].max_bytes,1024);
answer=()=>{throw Error("offline");};
await pages.load();
assert(current.failed);
assert.deepEqual(current.items,["A"]);
answer=()=>result(2,"B","s1");
await Promise.all([pages.load(),pages.load()]);
assert.deepEqual(requests.map(r=>r.page),[1,2,2]);
assert.equal(requests[2].snapshot,"s1");
assert.deepEqual(current.items,["A","B"]);
answer=()=>result(1,"C","s2");
await pages.load();
assert.deepEqual(current.items,["C"]);
answer=()=>result(2,"D","s2");
const pending=pages.load();
dispose();
await pending;
assert.equal(requests.at(-1).snapshot,"s2");
assert.deepEqual(current.items,["C"]);
console.log("Pagination retry, request deduplication, snapshot reset and unmount passed");
