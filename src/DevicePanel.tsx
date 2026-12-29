import {ButtonItem,ConfirmModal,showModal} from "@decky/ui";
import {toaster} from "@decky/api";
import {useEffect,useState} from "react";
import {rollbackPlugin,cloudSaveResolveConflict,diagnostics,pendingSaves,type Diagnostics,type StorageInfo,type SaveConflict} from "./api";

export function SaveConflicts(){
  const [records,setRecords]=useState<Record<string,SaveConflict>>({});
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let live=true;
    const refresh=async()=>{
      try {
        const r=await pendingSaves();
        if(live && r.data?.pending) setRecords(r.data.pending);
      } catch { /* a reloading backend will be checked when the menu reopens */ }
    };
    void refresh();
    window.addEventListener("deckystore-saves",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{live=false;window.removeEventListener("deckystore-saves",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  const choose=(game_id:string,record:SaveConflict,choice:"keep_local"|"use_cloud")=>{
    const cloud=choice==="use_cloud";
    const apply=async()=>{
      setBusy(true);
      try {
        const apps=(window as any).SteamClient?.Apps;
        if(apps?.GetRunningAppIDs && (await apps.GetRunningAppIDs()).some((id:number)=>(id>>>0)===record.appid))
          throw Error("请先退出游戏再处理存档");
        const r=await cloudSaveResolveConflict({game_id,choice});
        if(r.status!=="success") throw Error(r.message||"处理失败");
        setRecords(old=>{const next={...old};delete next[game_id];return next;});
        toaster.toast({title:record.title,body:cloud?"已恢复云端存档":"已保留本地存档，等待下次上传"});
      }catch(e:any){toaster.toast({title:"存档未处理",body:e.message});}
      finally{setBusy(false);}
    };
    const modal=showModal(<ConfirmModal strTitle={record.title}
      strDescription={cloud?"请先退出游戏。下载并校验后将备份本地文件，再应用云端版本。":"保留本地版本，下次同步时将上传本地修改。"}
      strOKButtonText={cloud?"恢复云端":"保留本地"} strCancelButtonText="暂不处理"
      onOK={()=>{modal.Close();void apply();}} onCancel={()=>modal.Close()}/>);
  };
  return <>{Object.entries(records).map(([id,record])=>
    <section key={id} style={{padding:12,marginTop:10,background:"#372b1c",borderLeft:"3px solid #ffc967",lineHeight:1.55}}>
      <strong>同步暂停 · {record.title}</strong>
      <div style={{fontSize:13,marginBottom:8}}>云端有 {record.cloud_files?.length || 0} 项变化，请退出游戏后处理。</div>
      <ButtonItem layout="below" disabled={busy} onClick={()=>choose(id,record,"keep_local")}>保留本地</ButtonItem>
      <ButtonItem layout="below" disabled={busy} onClick={()=>choose(id,record,"use_cloud")}>恢复云端</ButtonItem>
    </section>)}</>;
}

function Volume({title, disk, shared=false}:{title:string; disk:StorageInfo; shared?:boolean}){
  const gb=(bytes:number)=>(bytes/1073741824).toFixed(1);
  const fraction=disk.free/Math.max(1,disk.total);
  return <section style={{padding:"8px 0",borderBottom:"1px solid #42535e"}}>
    <strong>{title}</strong>
    {disk.error ? <div style={{color:"#ffd08a",overflowWrap:"anywhere"}}>{disk.error}</div>
      : shared ? <div>与安装目录共用空间</div>
      : <>
        <div>剩余 {gb(disk.free)} / {gb(disk.total)} GiB</div>
        <div style={{background:"#384955",height:6,margin:"6px 0"}}>
          <div style={{height:6,background:fraction<0.1?"#ffd08a":"#79d6ff",width:(100*fraction)+"%"}}/>
        </div>
      </>}
    <div style={{fontSize:13,color:"#bfd5e6",overflowWrap:"anywhere"}}>{disk.root}</div>
  </section>;
}

export function DevicePanel(){
  const [data,set]=useState<Diagnostics>();
  const [message,report]=useState("");
  const [busy,setBusy]=useState(false);
  const refresh=async()=>{
    setBusy(true);
    report("正在检查…");
    try{
      const result=await diagnostics();
      if(!result.data || result.status!=="success") throw Error(result.message || "后端无响应");
      set(result.data);report("");
    }catch(e:any){set(undefined);report(e.message || "检查失败，请重试");}
    finally{setBusy(false);}
  };
  useEffect(()=>{void refresh();},[]);
  const apps=(window as any).SteamClient?.Apps;
  const shared=data?.install?.device!==undefined && data.install.device===data.download?.device;
  return <div style={{color:"#e3effa",lineHeight:1.6,padding:"6px 12px",fontSize:14}}>
    {data && <>
      <Volume title="安装目录" disk={data.install ?? data}/>
      {data.download && <Volume title="下载缓存" disk={data.download} shared={shared}/>}
      <p>目录 {data.catalog} 条 · 恢复任务 {data.recovered} 个</p>
      {Object.entries({"下载服务":data.engine,"解压引擎":data.rust,"本地服务":data.http,"任务记录":data.journal,
        "Steam 快捷方式":typeof apps?.AddShortcut==="function"}).map(([label,ready])=>
        <div key={label} style={{display:"flex",justifyContent:"space-between"}}>{label}<span style={{color:ready?"#95edd4":"#ffd08a"}}>{ready?"就绪":"未就绪"}</span></div>)}
    </>}
    <div role="status">{message}</div>
    <ButtonItem layout="below" disabled={busy} onClick={()=>void refresh()}>重新检查</ButtonItem>
    <ButtonItem layout="below" disabled={busy} onClick={()=>{
      const dialog=showModal(<ConfirmModal strTitle="回退插件" strDescription="仅支持通过插件内更新保留的副本。请先完成所有任务，再切换版本并重载 Decky。"
        strOKButtonText="回退" strCancelButtonText="取消" onCancel={()=>dialog.Close()}
        onOK={async()=>{dialog.Close();setBusy(true);
          try{const r=await rollbackPlugin();report(r.data?.message||r.message||"没有可用副本");}
          catch{report("回退失败，请检查插件目录");}finally{setBusy(false);}
        }}/>);
    }}>回退到上次在线更新前</ButtonItem>
  </div>;
}
