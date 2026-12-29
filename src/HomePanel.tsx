import {GameTools,TransferPanel,requireStopped} from "./GameTools";
import {DevicePanel,SaveConflicts} from "./DevicePanel";
import { toaster } from "@decky/api";
/* ═══════════════════════════════════════════
   NewFreedeck — 主面板（快捷操作 / 游戏预览 / 关于）
   ═══════════════════════════════════════════ */

import {
  ButtonItem, TextField,
  PanelSection,
  PanelSectionRow,
  Navigation,
  Router,
  Tabs,
  Focusable,
  showModal,
  ConfirmModal,
} from "@decky/ui";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { HOME_PANEL_CSS, FOCUS_TRIGGER_CSS } from "./styles";
import { CLOUD_ROUTE, COMMUNITY_ROUTE, LOGIN_ROUTE, LIBRARY_ROUTE, SETTINGS_ROUTE } from "./routes";
import { DownloadStack } from "./library/DownloadStack";
import { onDownloadChange, getDownloadQueue } from "./downloadStore";
import type { DownloadTask, InstalledGame } from "./api";
import { useLoginState } from "./loginState";
import { getDownloadPoller } from "./downloadPoller";
import { gameTools,type TransferState,listInstalledGames, uninstallGame } from "./api";
import { getLibraryFocusClassName } from "./library/GameCard";

import { ClassicPanel, CLASSIC_SETTINGS } from "./classic";
import { FaLayerGroup, FaCloud, FaCog, FaSignInAlt } from "react-icons/fa";

const TAB_ORDER = ["actions", "preview", "classic", "about"];

function ActionsTab({ login, loading, onLogin, dlQueue }: {
  login: any; loading: boolean; onLogin: () => void;
  dlQueue: DownloadTask[];
}) {
  const loggedIn = login?.logged_in ?? false;
  const accountName = login?.account_name || "";
  const loginText = loading
    ? "正在同步登录状态..."
    : (loggedIn ? `已登录：${accountName}` : "未登录");

  const open = (path: string) => {
    Router.CloseSideMenus?.();
    Navigation.Navigate(path);
  };
  return (
    <div className="freedeck-home-tab-pane ds-actions">
      <style>{`
        .ds-actions { box-sizing:border-box; padding: 8px 14px; overflow-y: auto; color: #edf5fc; }
        .ds-actions button { min-height: 44px; margin-bottom: 6px; }
        .ds-actions button:focus-visible { outline: 3px solid #6bddff; outline-offset: 2px; }
        .ds-actions svg { vertical-align: middle; margin-right: 10px; }
        .ds-account { padding: 12px; background: #193449; border-left: 3px solid #64defa; border-radius: 4px; }
        .ds-account small { display:block; font-size: 13px; color: #c3d9eb; margin-top: 5px; overflow-wrap: anywhere; }
        .ds-actions h3 { font-size: 14px; margin: 14px 0 6px; color: #b6d8ed; }
      `}</style>
      <div className="ds-account" role="status">
        <strong>天翼云盘</strong><small>{loginText}</small>
      </div>
      <SaveConflicts/>
      {dlQueue.length>0&&<DownloadStack tasks={dlQueue}/>}
      <h3>浏览与安装</h3>
      <ButtonItem layout="below" onClick={() => open(LIBRARY_ROUTE)}><FaLayerGroup />游戏库</ButtonItem>
      <ButtonItem layout="below" onClick={() => open(CLOUD_ROUTE)}><FaCloud />云盘、本地与 NAS</ButtonItem>
      {!loading && !loggedIn && <ButtonItem layout="below" onClick={onLogin}><FaSignInAlt />登录天翼云盘</ButtonItem>}
      <ButtonItem layout="below" onClick={() => open(SETTINGS_ROUTE)}><FaCog />下载与模拟器设置</ButtonItem>
      <h3>社区与多网盘</h3>
      <ButtonItem layout="below" onClick={() => open(COMMUNITY_ROUTE)}><FaCloud />社区分享与投稿</ButtonItem>
      <ButtonItem layout="below" onClick={() => open(CLASSIC_SETTINGS)}><FaCog />网盘授权与云存档</ButtonItem>
      <p style={{fontSize:13, lineHeight:1.5, color:"#bfd2e3"}}>多网盘任务与登录独立管理。打开「多网盘」查看下载、安装和历史记录。</p>

    </div>
  );
}

/* ── 游戏预览 ───────────────────────────── */

function formatGameSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "未知";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0, v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}

function PreviewTab() {
  const [games, setGames] = useState<InstalledGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [tools,showTools]=useState("");
  const [transfer,setTransfer]=useState<TransferState>();
  const [query,search]=useState("");
  const [error,setError]=useState("");
  const [revision,check]=useState(0);
  const [transferError,showError]=useState("");
  const filtered=useMemo(()=>{
    const keyword=query.trim().toLowerCase();
    return games.filter(g=>!keyword||String(g.title||g.game_id).toLowerCase().includes(keyword));
  },[games,query]);

  const loadGames = useCallback(async () => {
    setLoading(true);
    try {
      const r = await listInstalledGames();
      if(r.status!=="success"||!r.data)throw Error(r.message||"游戏列表加载失败");
      setGames(r.data.games);setError("");
    } catch(e:any) {setError(e.message||"游戏列表加载失败");} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadGames(); }, [loadGames]);
  useEffect(()=>{
    let live=true;
    let timer:ReturnType<typeof setTimeout>;
    let running=revision>0;
    async function poll(){
      try{
        const r=await gameTools({game_id:"",action:"status"});
        if(!live)return;
        if(r.status!=="success"||!r.data)throw Error("状态不可用");
        const next=r.data.transfer;
        showError(r.data.message||"");
        setTransfer(next);
        if(next?.running){
          running=true; timer=setTimeout(poll,750);
        }else if(running&&next){
          toaster.toast({title:"游戏迁移",body:next.phase});
          await loadGames();
        }
      }catch{
        if(live){
          showError("暂时无法读取迁移状态，正在重试");
          timer=setTimeout(poll,2500);
        }
      }
    }
    void poll();
    return ()=>{live=false;clearTimeout(timer);};
  },[revision,loadGames]);

  const handleLaunch = (steam_appid: number) => {
    // steam_appid=0 表示没有关联的 Steam 快捷方式，无法启动
    if (!steam_appid) {
      console.error("[NewFreedeck] handleLaunch: steam_appid is 0, cannot launch");
      return;
    }
    // 负数 → signed int32 归一化为 unsigned runtime appid（非 Steam 快捷方式）
    // 正数 → 已经是有效 runtime appid，直接使用
    let appid: number;
    if (steam_appid < 0) {
      appid = ((steam_appid >>> 0) | 0x80000000) >>> 0;
      console.log("[NewFreedeck] handleLaunch: normalized appid", steam_appid, "→", appid);
    } else {
      appid = steam_appid;
    }
    const SC = (window as any).SteamClient;
    try {
      if (SC?.Apps?.RunGame) {
        SC.Apps.RunGame(appid, "");
        console.log("[NewFreedeck] launched appid=", appid);
      } else if (SC?.Apps?.RunApp) {
        SC.Apps.RunApp(appid, "", "");
      } else {
        console.error("[NewFreedeck] SteamClient.Apps.RunGame not available");
      }
    } catch (e: any) {
      console.error("[NewFreedeck] launch failed:", e?.message);
    }
  };

  const handleUninstall = async (target: InstalledGame) => {
    try {
      await requireStopped(target);
      const result = await uninstallGame({game_id:target.game_id});
      if (result.status !== "success") throw new Error(result.message || "卸载失败");
      if (target.steam_appid) {
        await (window as any).SteamClient?.Apps?.RemoveShortcut?.(target.steam_appid >>> 0);
      }
      window.dispatchEvent(new CustomEvent("newfreedeck-installed-changed"));
    } catch (e: any) {
      toaster.toast({title:"DeckyStore", body:e.message});
    } finally { await loadGames(); }
  };

  const openUninstallConfirm = (target: InstalledGame) => {
    if(target.previous_dir){
      toaster.toast({title:"尚有迁移副本",body:"请在管理中先撤销迁移或清理旧副本"});return;
    }
    const close = showModal(
      <ConfirmModal
        strTitle="确认卸载"
        strDescription={`确定要卸载 ${target.title} 吗？这将删除快捷方式和所有游戏文件。`}
        strOKButtonText="确定卸载"
        strCancelButtonText="取消"
        onOK={() => { close.Close(); handleUninstall(target); }}
        onCancel={() => close.Close()}
      />,
    );
  };

  if (loading) {
    return (
      <div className="freedeck-home-tab-pane">
        <div style={{ padding: "40px 16px", color: "#8b929a", fontSize: 13, textAlign: "center" }}>
          加载中...
        </div>
      </div>
    );
  }

  if (!games.length && !error && !transferError && !transfer) {
    return (
      <div className="freedeck-home-tab-pane">
        <div style={{ padding: "40px 16px", color: "#8b929a", fontSize: 13, textAlign: "center" }}>
          暂无可用游戏，请检查存储设备
          <ButtonItem layout="below" onClick={()=>void loadGames()}>重新扫描安装记录</ButtonItem>
        </div>
      </div>
    );
  }

  return (
    <div className="freedeck-home-tab-pane">
      <style>{`
        .nf-installed-card{position:relative;background:transparent}
        .nf-installed-card:focus-visible{outline:3px solid #6bddff}
      `}</style>
      <div style={{ padding: "0 16px 16px", overflow: "visible" }}>
        {transfer&&<TransferPanel title={games.find(g=>g.game_id===transfer.game_id)?.title||"游戏"} state={transfer}/>}
        {transfer&&!transfer.running&&<ButtonItem layout="below" onClick={async()=>{
          try{
            const r=await gameTools({game_id:transfer.game_id,action:"dismiss"});
            if(r.status==="success")setTransfer(r.data?.transfer);
          }catch{showError("无法清除迁移提示，请稍后重试");}
        }}>关闭迁移提示</ButtonItem>}
        {(transferError||error)&&<div role="alert">{transferError||error}</div>}
        {games.length>0&&<TextField label={"搜索已安装 · "+games.length+" 款"} value={query} bShowClearAction onChange={(e:any)=>search(e.target.value)}/>}
        <ButtonItem layout="below" onClick={()=>void loadGames()}>刷新安装记录</ButtonItem>
        {query.trim()&&!filtered.length&&<div role="status">未找到匹配的已安装游戏</div>}
        {filtered.map((game) => (
          <div key={game.game_id}>
          <Focusable
            className="nf-installed-card"
            focusClassName={getLibraryFocusClassName() || undefined}
            onOKButton={()=>{
              if(game.offline||transfer?.running&&transfer.game_id===game.game_id){
                toaster.toast({title:game.title,body:game.offline?"请连接迁移目标盘或撤销迁移":"迁移期间暂停启动"});return;
              }
              handleLaunch(game.steam_appid);
            }}
            onOKActionDescription={game.offline?"检查存储设备":"启动游戏"}
            onSecondaryButton={transfer?.running||game.offline?undefined:()=>openUninstallConfirm(game)}
            onSecondaryActionDescription="卸载游戏"
            style={{
              display: "flex", alignItems: "flex-start",
              padding: 12,
              marginBottom: 8,
              width: "100%", boxSizing: "border-box",
            } as any}
          >
            <div style={{
              flexShrink: 0,
              width: 60, height: 90,
              borderRadius: 0,
              overflow: "hidden",
              background: "rgba(255,255,255,0.04)",
            }}>
              {game.cover_url ? (
                <img src={game.cover_url} style={{ width: "100%", height: "100%", objectFit: "cover" }} alt="" />
              ) : (
                <div style={{
                  width: "100%", height: "100%", display: "flex",
                  alignItems: "center", justifyContent: "center",
                  fontSize: 20, color: "rgba(255,255,255,0.12)",
                }}>{game.title.charAt(0) || "?"}</div>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0, paddingLeft: 12, paddingTop: 8 }}>
              <div style={{
                fontSize: 14, fontWeight: 600, color: "#f4f8fc",
                whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}>{game.title}</div>
              <div style={{ fontSize: 12, color: "#8b929a", marginTop: 4 }}>
                {game.classic && "多网盘 · "}下载量 {formatGameSize(game.size_bytes)} {game.version&&" · "+game.version}
                {game.offline&&<div style={{color:"#ffcf82"}}>目标盘离线 · 可撤销迁移</div>}
                {game.available_version&&<div style={{color:"#86eac8"}}>目录新版 {game.available_version}</div>}
              </div>
            </div>
          </Focusable>
          {!game.classic&&<ButtonItem layout="below" onClick={()=>showTools(tools===game.game_id?"":game.game_id)}>
            {tools===game.game_id?"收起管理":"管理游戏与存档"}
          </ButtonItem>}
          {tools===game.game_id&&!transfer?.running&&<GameTools game={game} refresh={async()=>{if(transfer?.game_id===game.game_id)setTransfer(undefined);await loadGames();}} started={t=>{setTransfer(t);check(n=>n+1);}}/>}
          </div>
        ))}
      </div>


    </div>
  );
}

/* ── 关于 ───────────────────────────────── */

function AboutTab() {
  return (
    <PanelSection title="DeckyStore 0.5.0 · 真机测试">
      <DevicePanel/>
      <PanelSectionRow>
        <div style={{fontSize:14, color:"#cbd9e5", lineHeight:1.55}}>
          <p>基于 NewFreedeck 0.3 与 Freedeck 0.6 开发。</p>
          <p>「已安装」显示两套游戏记录。「多网盘」管理资源池任务、账号授权和旧版存档。</p>
          <p>仅限研发测试，禁止商业获利。请使用有权访问的资源。</p>
        </div>
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" onClick={() => Navigation.Navigate("/deckystore/classic/faq")}>使用帮助</ButtonItem>
      </PanelSectionRow>
    </PanelSection>
  );
}

/* ── 主面板入口 ─────────────────────────── */

function resetDeckyTabRowScroll(container: HTMLElement | null): void {
  if (!container) return;
  const row = container.querySelector('[class*="TabsRowScroll"], [class*="TabRowTabs"]') as HTMLElement | null;
  if (!row) return;
  row.style.scrollBehavior = "auto";
  row.scrollLeft = 0;
}

export default function HomePanel() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState("actions");
  const { login, loading } = useLoginState({ validateOnMount: true, refreshOnVisible: true });
  const [dlQueue, setDlQueue] = useState<DownloadTask[]>(getDownloadQueue);

  useEffect(() => {
    return onDownloadChange(setDlQueue);
  }, []);

  useEffect(() => {
    getDownloadPoller().resumeAll();
  }, []);

  // L1/R1 切换 Tab
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isL1 = e.key === "PageUp" || e.key === "[" || e.code === "BracketLeft";
      const isR1 = e.key === "PageDown" || e.key === "]" || e.code === "BracketRight";
      if (!isL1 && !isR1) return;
      const idx = TAB_ORDER.indexOf(tab);
      if (isL1 && idx > 0) { setTab(TAB_ORDER[idx - 1]); e.preventDefault(); }
      if (isR1 && idx < TAB_ORDER.length - 1) { setTab(TAB_ORDER[idx + 1]); e.preventDefault(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab]);

  // 切 tab 后重置 Steam Tabs 标题栏水平滚动位置
  useEffect(() => {
    const handle = requestAnimationFrame(() => {
      resetDeckyTabRowScroll(containerRef.current);
    });
    return () => cancelAnimationFrame(handle);
  }, [tab]);

  const onLogin = () => {
    try { Router.CloseSideMenus?.(); } catch {}
    try { Navigation.Navigate(LOGIN_ROUTE); } catch {}
  };

  // 内容 tab 放入 Tabs 内部（与 LibraryPage 一致），实现常驻 tab 栏 + L1/R1 切换
  const homeTabs = useMemo(() => [
    {
      id: "actions",
      title: "首页",
      content: (
        <ActionsTab
          login={login} loading={loading} onLogin={onLogin}
          dlQueue={dlQueue}
        />
      ),
    },
    { id: "preview", title: "已安装", content: tab === "preview" ? <PreviewTab /> : null },
    { id: "classic", title: "多网盘", content: tab === "classic" ? <ClassicPanel /> : null },
    { id: "about",   title: "诊断",     content: tab==="about" ? <AboutTab /> : null },
  ], [tab, login, loading, onLogin, dlQueue]);

  return (
    <div
      ref={containerRef}
      className="freedeck-home-root"
      style={{
        width: "100%",
        height: "calc(100vh - 96px)",
        minHeight: "calc(100vh - 96px)",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <style>{HOME_PANEL_CSS}{FOCUS_TRIGGER_CSS}</style>
      <Tabs
        tabs={homeTabs}
        activeTab={tab}
        onShowTab={(id: string) => setTab(id)}
        autoFocusContents={false}
      />
    </div>
  );
}
