import "./pagination.mjs";
import assert from "node:assert/strict";
import * as React from "react";
import * as jsx from "react/jsx-runtime";

const routes = new Map(), globals = new Map(), endpoints = new Set();
const routerHook = {
  addRoute(path, view) { assert(!routes.has(path)); routes.set(path, view); },
  removeRoute(path) { routes.delete(path); },
  addGlobalComponent(name, view) { globals.set(name, view); },
  removeGlobalComponent(name) { globals.delete(name); },
  addPatch() { return () => {}; }, removePatch() {}
};
const events = new Map(), confirmations=[];
const api = {
  addEventListener(name,fn){events.set(name,fn); return fn;}, removeEventListener(name){events.delete(name);},
  _version: 2, routerHook, toaster: { toast() {} },
  callable(name) {
    endpoints.add(name);
    if(name==="confirm_shortcut") return async result=>confirmations.push(result);
    return async () => ({status:"success", data:{ games:[], tasks:[], appids:[] }});
  }
};
Object.assign(globalThis, {
  window: globalThis, SP_REACT: React, SP_JSX: jsx,
  DFL: { staticClasses: {}, quickAccessControlsClasses:{}, GamepadButton:{}, Navigation:{} },
  document: {visibilityState:"hidden", querySelector:()=>null, addEventListener(){}, removeEventListener(){}},
  location: { pathname: "/", href: "http://localhost", hash:"", search:"" },
  addEventListener(){}, removeEventListener(){}, localStorage:{ getItem:()=>null,setItem(){} },
  __DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit:{
    connect(_,name) { assert.equal(name,"DeckyStore"); return api; }
  }
});
const {default:mount} = await import("../dist/index.js");
const plugin = mount();
try {
  assert.equal(plugin.name, "DeckyStore");
  assert(React.isValidElement(plugin.content));
  for (const path of ["library","cloud","community","login","settings","classic/pool","classic/settings","classic/library","emulators"]) {
    assert(routes.has("/deckystore/"+path), path);
  }
  assert(endpoints.has("classic_start_tianyi_install"));
  assert(endpoints.has("classic_list_tianyi_resource_pool_catalog"));
  assert(endpoints.has("download_start"));
  for(const name of ["scan_personal","install_personal","list_catalog"]) assert(endpoints.has(name));
  const shortcut=events.get("deckystore_shortcut");
  const spec={request:"live",title:"Demo",exe:"/tmp/game",start:"/tmp",options:"--demo"};
  await shortcut(spec);
  assert.equal(confirmations[0].appid,0);
  let adds=0;
  globalThis.SteamClient={Apps:{AddShortcut(){adds++;return -1234;}}};
  globalThis.dispatchEvent=()=>true;
  await shortcut(spec);
  assert.equal(confirmations[1].appid,(-1234)>>>0);
  await shortcut({...spec,existing:confirmations[1].appid});
  assert.equal(adds,1);
  console.log(routes.size, "routes,", endpoints.size, "endpoints");
} finally {
  plugin.onDismount();
}
assert.equal(routes.size + globals.size + events.size, 0);
