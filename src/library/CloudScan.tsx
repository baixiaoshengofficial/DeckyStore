import {ButtonItem, DropdownItem, TextField} from "@decky/ui";
import {useEffect, useRef, useState} from "react";
import {scanPersonal, scanProgress, type ScanState} from "../api";

export function CloudScan({provider, select, changed}:{
  provider:string; select:(name:string)=>void; changed:()=>void;
}) {
  const [path,setPath]=useState(()=>localStorage.getItem("ds.path."+provider)||"/Games");
  const [state,setState]=useState<ScanState>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [revision,refresh]=useState(0);
  const completed=useRef("");
  const onChange=useRef(changed);
  onChange.current=changed;

  useEffect(()=>{
    if(busy) return;
    let live=true;
    let timer:ReturnType<typeof setTimeout>;
    async function check(){
      try {
        const response=await scanProgress({provider});
        if(!live) return;
        const data=response.data;
        if(!data || response.status!=="success") throw Error(response.message || "暂时无法读取进度");
        setError("");
        setState(data);
        if(data.running) {
          if(data.path) setPath(data.path);
          timer=setTimeout(check,1200);
        } else if(data.id && completed.current!==data.id) {
          completed.current=data.id;
          if(data.success && data.path) {
            setPath(data.path);
            localStorage.setItem("ds.path."+provider,data.path);
          }
          onChange.current();
        }
      } catch(e:any) {
        if(live) {
          setError(e.message || "暂时无法读取进度");
          timer=setTimeout(check,4000);
        }
      }
    }
    void check();
    return ()=>{live=false;clearTimeout(timer);};
  },[provider,busy,revision]);

  const [actionError,report]=useState("");
  const scan=async()=>{
    if(busy) return;
    setBusy(true);report("");
    try {
      const result=state?.running ? await scanProgress({provider,cancel:true})
        : await scanPersonal({provider,path,background:true});
      if(result.status!=="success") throw Error(result.message || "操作失败");
      if(result.data) setState(result.data);
    } catch(e:any){report(e.message || "网盘操作失败，请重试");}
    finally {setBusy(false);refresh(n=>n+1);}
  };
  return <>
    <div style={{display:"flex",gap:10,alignItems:"center"}}>
      <DropdownItem label="云盘" rgOptions={["天翼","百度"].map(data=>({data,label:data}))}
        selectedOption={provider} onChange={o=>select(String(o.data))}/>
      <TextField label="游戏目录" value={path} onChange={(e:any)=>{if(!busy&&!state?.running)setPath(e.target.value)}}/>
      <ButtonItem layout="below" disabled={!state||busy} onClick={scan}>
        {state?.running?"停止扫描":"扫描游戏"}
      </ButtonItem>
    </div>
    <div role="status" style={{fontSize:13,color:"#a6dbff"}}>
      {actionError || error || (state?.running ?
        `后台扫描中 · 已查 ${state.folders} 个目录 · 识别 ${state.count} 款 · 可以离开此页` :
        state?.message || "登录后扫描游戏目录，按 PC、PS2、Switch 等分文件夹可帮助识别平台。")}
    </div>
  </>;
}
