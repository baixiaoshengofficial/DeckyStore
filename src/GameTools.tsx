import {ButtonItem,ConfirmModal,showModal} from "@decky/ui";
import {toaster} from "@decky/api";
import {useState} from "react";
import {type BackupRow, type InstalledGame,type TransferState,gameTools} from "./api";
import {pickFolder} from "./SettingsPage";

export async function requireStopped(game:InstalledGame){
  const apps=(window as any).SteamClient?.Apps;
  const get=apps?.GetRunningAppIDs??apps?.GetRunningAppIds;
  if(!get||!game.steam_appid)throw Error("无法确认游戏是否已退出");
  const running=await get.call(apps);
  if(!Array.isArray(running)||running.some(id=>(id>>>0)===(game.steam_appid>>>0)))
    throw Error("请先退出游戏再进行操作");
}

export function TransferPanel({state,title}:{state:TransferState;title:string}){
  const pct=state.total?Math.min(100,Math.floor(100*state.done/state.total)):0;
  const [error,setError]=useState("");
  return <section style={{padding:12,marginBottom:10,background:"#153145",borderLeft:"3px solid #6bddff"}}>
    <strong>迁移 · {title}</strong>
    <div role="status" style={{fontSize:14,margin:"6px 0",overflowWrap:"anywhere"}}>{state.phase}</div>
    {state.running&&state.total>0&&<>
      <progress style={{width:"100%",accentColor:"#6bddff"}} value={pct} max={100}/>
      <div style={{fontSize:13}}>{pct}% · 复制和校验总进度</div>
    </>}
    {state.cancellable&&<ButtonItem layout="below" onClick={async()=>{
      try{
        const r=await gameTools({game_id:state.game_id,action:"cancel"});
        if(r.status!=="success")throw Error(r.message||"无法取消");
      }catch(e:any){setError(e.message);}
    }}>取消迁移</ButtonItem>}
    {error&&<div>{error}</div>}
  </section>;
}

export function GameTools({game,refresh,started}:{game:InstalledGame;refresh:()=>Promise<void>;started:(t:TransferState)=>void}) {
  const [history,setHistory]=useState<BackupRow[]>();
  const [status,report]=useState("");
  const [busy,setBusy]=useState(false);
  const title=game.title;
  const game_id=game.game_id;
  async function run(action:string,folder?:string,snapshot?:string){
    if(busy)return;
    try{
      setBusy(true);report("正在处理，请勿启动游戏或卸载插件");
      if(action!=="history") await requireStopped(game);
      const r=await gameTools({game_id,action,folder,snapshot});
      if(r.status!=="success"||!r.data)throw Error(r.message||"无法执行操作");
      if(action==="move"&&r.data.transfer){
        started(r.data.transfer);report("");
      } else if(action==="history"){
        setHistory(r.data.history||[]);report("");
      } else {
        toaster.toast({title,body:r.data.message||"操作完成"});
        await refresh();
      }
    }catch(e:any){report(e.message||"操作失败");}
    finally{setBusy(false);}
  }
  async function confirm(action:string,label:string,hint:string,snapshot?:string){
    try{
      const select=action==="move"||action==="patch";
      const folder=select?await pickFolder("/home/deck"):"";
      if(select&&!folder)return;
      const modal=showModal(<ConfirmModal strTitle={label+" · "+title}
        strDescription={[hint,folder,"请先退出游戏并备份存档。"].filter(Boolean).join("\n")}
        strOKButtonText={label} strCancelButtonText="取消"
        onOK={()=>{modal.Close();void run(action,folder,snapshot);}} onCancel={()=>modal.Close()}/>);
    }catch(e:any){report(e.message);}
  }
  return <section style={{padding:"0 10px 12px",fontSize:13,lineHeight:1.55,overflowWrap:"anywhere"}}>
    <div>{game.moved_to||game.install_dir}</div>
    {game.managed&&!game.moved_to&&<>
      <ButtonItem disabled={busy} layout="below" onClick={()=>confirm("move","迁移到其他目录","复制并校验后保留原路径链接和旧副本。")}>迁移游戏</ButtonItem>
      {game.version&&<ButtonItem disabled={busy} layout="below" onClick={()=>confirm("patch","应用本地补丁","仅选择可信的补丁目录，须包含 deckystore-patch.json。将校验并替换清单列出的文件。")}>应用本地增量补丁</ButtonItem>}
    </>}
    {game.previous_dir&&<ButtonItem disabled={busy} layout="below" onClick={()=>confirm("undo","撤销迁移","恢复迁移前的原盘副本。目标盘的新文件会保留，但不会合并到原目录。")}>撤销迁移 · 恢复原盘</ButtonItem>}
    {!game.offline&&game.previous_dir&&<ButtonItem disabled={busy} layout="below" onClick={()=>confirm("clean","清理旧副本","仅删除与迁移目标内容完全一致的旧目录。")}>清理迁移副本</ButtonItem>}
    <ButtonItem disabled={busy} layout="below" onClick={()=>void run("history")}>存档恢复历史</ButtonItem>
    {history&&!history.length&&<div>尚无恢复云存档前保存的本地副本</div>}
    {history?.map(row=><ButtonItem key={row.id} disabled={busy} layout="below"
      onClick={()=>confirm("restore","恢复存档","覆盖该备份中的 "+row.count+" 个文件，并备份当前版本。",row.id)}>
      {new Date(row.created*1000).toLocaleString()} · {row.count} 项
    </ButtonItem>)}
    <div role="status">{status}</div>
  </section>;
}
