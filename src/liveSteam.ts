import {addEventListener, removeEventListener} from "@decky/api";
import {confirmShortcut} from "./api";

type Spec = {title:string; exe:string; start:string; options:string; existing?:number; tool?:string};

export async function registerShortcut({title,exe,start,options,existing,tool}:Spec) {
  const apps = (window as any).SteamClient?.Apps;
  if (!apps) throw Error("Steam 客户端接口尚未就绪");
  const id = existing || Number(await apps.AddShortcut(title,exe,start,options)) >>> 0;
  if (id < 0x80000000 || id === 0xffffffff) throw Error("Steam 未返回有效的快捷方式 ID");
  const store = (window as any).appStore;
  if (store?.GetAppOverviewByAppID) {
    for (let i=0; i<50 && !store.GetAppOverviewByAppID(id); i++)
      await new Promise(resolve=>setTimeout(resolve,100));
    if (!store.GetAppOverviewByAppID(id)) throw Error("Steam 尚未显示快捷方式，请在库中核对");
  }
  if (existing && apps.SetShortcutExe) await apps.SetShortcutExe(id,exe);
  if (existing && apps.SetShortcutStartDir) await apps.SetShortcutStartDir(id,start);
  if (apps.SetShortcutName) await apps.SetShortcutName(id,title);
  if (apps.SetShortcutLaunchOptions) await apps.SetShortcutLaunchOptions(id,options);
  else if (options && apps.SetAppLaunchOptions) await apps.SetAppLaunchOptions(id,options);
  if (tool && apps.SpecifyCompatTool) await apps.SpecifyCompatTool(id,tool);
  return id;
}

export function listenForImports() {
  const listener = addEventListener("deckystore_shortcut",async (spec:Spec & {request:string})=>{
    let appid=0,error="";
    try { appid=await registerShortcut(spec); }
    catch (e:any) { error=e.message || "Steam 导入失败"; }
    await confirmShortcut({request:spec.request,appid,error});
    if (appid) window.dispatchEvent(new CustomEvent("newfreedeck-installed-changed"));
  });
  return {unregister:()=>removeEventListener("deckystore_shortcut",listener)};
}
