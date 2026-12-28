/* ═══════════════════════════════════════════
   NewFreedeck — 游戏库 (Tab 缓存 + 分页加载)
   ═══════════════════════════════════════════ */

import { useNextPage, usePages } from "./library/usePages";
import { scanProgress, scanPersonal, installPersonal } from "./api";
import { searchCommunity } from "./classic";
import { Navigation, Tabs, SteamSpinner, Focusable, TextField, DropdownItem, ButtonItem, PanelSection } from "@decky/ui";
import { toaster } from "@decky/api";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { getShelfGames, getPlatformGames, getCuratedShelf, playLaterList, playLaterRemove } from "./api";
import { ShelfView } from "./library/ShelfView";
import { GameCard, getLibraryFocusClassName } from "./library/GameCard";
import { InstallOverlay } from "./library/InstallOverlay";
import { EmulatorTab } from "./EmulatorTab";
import type { EmulatorMode } from "./EmulatorTab";
import { EmuPlatformGrid, EMU_PLATFORM_CSS } from "./EmuPlatformTab";
import { CarouselBanner } from "./library/CarouselBanner";
import type { CarouselBannerItem } from "./library/CarouselBanner";
import { focusNavigableElement, focusNavigableElementWithRetry } from "./library/focus";
import { LIBRARY_CSS, FOCUS_TRIGGER_CSS } from "./styles";
import type { CatalogItem, DownloadTask, PlayLaterItem } from "./api";
import { upsertDownload } from "./downloadStore";
import { getDownloadPoller } from "./downloadPoller";


const TAB_ORDER = ["home", "pc", "emulator", "search", "cloud", "pool", "later"];
const TAB_META: Record<string, string> = {
  home: "首页", pc: "PC游戏", emulator: "模拟器游戏", search: "搜索", cloud:"我的云盘", pool: "社区资源", later: "稍后再玩",
};

const EMU_PLATFORM_TABS: { id: EmulatorMode; title: string }[] = [
  { id: "ps1", title: "PS1" },
  { id: "ps2", title: "PS2" },
  { id: "ps3", title: "PS3" },
  { id: "psp", title: "PSP" },
  { id: "switch", title: "Switch" },
  { id: "3ds", title: "3DS" },
  { id: "gba", title: "GBA" },
  { id: "nds", title: "NDS" },
  { id: "fc", title: "FC" },
  { id: "md", title: "MD" },
];

/* ═══════════════════════════════════════════
   LibraryPage
   ═══════════════════════════════════════════ */

export default function LibraryPage({initialTab="home"}:{initialTab?:string} = {}) {
  const [tab, setTab] = useState(initialTab);
  const [mode, setMode] = useState<"normal" | "emulator">("normal");
  const [activeEmuPlatform, setActiveEmuPlatform] = useState<EmulatorMode>("ps1");
  const [games, setGames] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const cacheRef = useRef(new Map<string, { games: CatalogItem[]; page: number; more: boolean }>());
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const requestId = useRef(0);

  const [selectedGame, setSelectedGame] = useState<CatalogItem | null>(null);
  const [sourceRect, setSourceRect] = useState<DOMRect | null>(null);
  const lastFocusedCardRef = useRef<HTMLElement | null>(null);

  const handleOpen = useCallback((item: CatalogItem, el: HTMLElement) => {
    // 保存当前聚焦的卡片，关闭安装页后恢复
    lastFocusedCardRef.current = el.closest(".freedeck-library-grid-card") as HTMLElement | null;
    setSourceRect(el.getBoundingClientRect()); setSelectedGame(item);
  }, []);
  const handleClose = useCallback(() => {
    setSelectedGame(null); setSourceRect(null);
    // 恢复焦点到之前选中的卡片
    const restoreEl = lastFocusedCardRef.current;
    if (restoreEl) {
      lastFocusedCardRef.current = null;
      setTimeout(() => focusNavigableElement(restoreEl), 80);
    }
  }, []);

  const handleEnterEmulatorMode = useCallback((platform: EmulatorMode) => {
    setMode("emulator");
    setActiveEmuPlatform(platform);
  }, []);

  const handleStartDownload = useCallback(async (task: DownloadTask, coverUrl: string) => {
    setSelectedGame(null); setSourceRect(null);
    const initial = { ...task, cover_url: coverUrl } as any;
    upsertDownload(initial, coverUrl);
    getDownloadPoller().addTask(task.task_id, coverUrl);
  }, []);

  const handleCancelDownload = useCallback(async (taskId: string) => {
    await getDownloadPoller().cancelTask(taskId);
  }, []);

  // 页面挂载时恢复进行中的下载轮询
  useEffect(() => {
    getDownloadPoller().resumeAll();
  }, []);

  // 模拟器模式返回普通模式的处理函数
  const handleEmulatorBack = useCallback(() => {
    setMode("normal");
    setTab("emulator");
  }, []);

  const PAGE_SIZE = 25;

  // Keep the cursor with its page data. A response for a previous tab must
  // never replace the active tab or append the same page twice.
  const pendingPage = useRef(false);
  useEffect(() => {
    const id = ++requestId.current;
    pendingPage.current = false;
    setLoadingMore(false);
    setLoadError("");
    const cached = cacheRef.current.get(tab);
    setGames(cached?.games ?? []);
    setPage(cached?.page ?? 1);
    setHasMore(cached?.more ?? false);
    if (cached || !["home", "pc"].includes(tab)) { setLoading(false); return; }
    setLoading(true);
    const request = tab === "home" ? getShelfGames({ limit: 24 })
      : getPlatformGames({ platform: "pc", page: 1, page_size: PAGE_SIZE });
    request.then(r => {
      if (id !== requestId.current) return;
      if (r?.status !== "success") throw new Error(r?.message || "读取游戏库失败");
      if (!r.data?.games?.length) throw new Error("暂无游戏，请刷新目录或检查网络");
      const games = r.data.games as CatalogItem[];
      const more = "has_more" in r.data && Boolean(r.data.has_more);
      cacheRef.current.set(tab, { games, page: 1, more });
      setGames(games);
      setHasMore(more);
    }).catch(e => {
      if (id === requestId.current) setLoadError(e.message);
    }).finally(() => { if (id === requestId.current) setLoading(false); });
    return () => { requestId.current++; };
  }, [tab, reload]);

  const loadPcMore = useCallback(async () => {
    if (tab !== "pc" || pendingPage.current || !hasMore) return;
    const id = requestId.current;
    pendingPage.current = true;
    setLoadingMore(true);
    try {
      const r = await getPlatformGames({ platform: "pc", page: page+1, page_size: PAGE_SIZE });
      if (id !== requestId.current) return;
      if (r?.status !== "success" || !r.data) throw new Error(r?.message || "加载失败");
      const merged = [...games, ...(r.data.games ?? [])] as CatalogItem[];
      const more = Boolean(r.data.has_more && r.data.games?.length);
      cacheRef.current.set("pc", {games: merged, page: page+1, more});
      setGames(merged);
      setHasMore(more);
      setPage(page+1);
    } catch (e: any) {
      if (id === requestId.current) toaster.toast({title:"DeckyStore", body:e.message});
    } finally {
      if (id === requestId.current) { pendingPage.current = false; setLoadingMore(false); }
    }
  }, [tab, games, page, hasMore]);

  const spinner = <div style={{ display:"flex",justifyContent:"center",padding:60 }}><SteamSpinner style={{width:40,height:40}} /></div>;
  const showSpinner = loading && games.length === 0;

  // Tab 切换后聚焦第一个内容元素
  const tabFocusIndexRef = useRef<number>(0);
  const handleShowTab = useCallback((id: string) => {
    if (tab !== id) tabFocusIndexRef.current = 0; // 切 tab 时重置
    setTab(id);
  }, [tab]);

  const normalTabs = TAB_ORDER.map(id => ({
    id, title: TAB_META[id],
    content: id === "pool" || id === "cloud" ? <SearchPool key={id} fixed={id === "pool" ? "资源池" : "我的云盘"} onOpen={handleOpen} />
      : loadError && ["home", "pc"].includes(id) ? <PanelSection title={loadError}>
          <ButtonItem layout="below" onClick={() => setReload(x=>x+1)}>重新加载</ButtonItem>
        </PanelSection>
      : showSpinner ? spinner
      : id === "home" ? <HomeTab games={games} onOpen={handleOpen} initialFocus={tabFocusIndexRef.current === 0} onInitialFocused={() => { tabFocusIndexRef.current = 1; }} />
      : id === "pc"   ? <GridTab games={games} hasMore={hasMore} loadingMore={loadingMore} onLoadMore={loadPcMore} onOpen={handleOpen} autoFocusFirst={tabFocusIndexRef.current === 0} onAutoFocused={() => { tabFocusIndexRef.current = 1; }} />
      : id === "emulator" ? <EmulatorTab onOpen={handleOpen} onEnterEmulatorMode={handleEnterEmulatorMode} autoFocusFirst={tabFocusIndexRef.current === 0} onAutoFocused={() => { tabFocusIndexRef.current = 1; }} />
      : id === "search" ? <SearchPool onOpen={handleOpen} />
      : id === "later" ? <PlayLaterTab onOpen={handleOpen} />
      : null,
  }));

  const emuTabs = EMU_PLATFORM_TABS.map(p => ({
    id: p.id,
    title: p.title,
    content: <EmuPlatformGrid key={p.id} platform={p.id} onOpen={handleOpen} />,
  }));

  const tabs = mode === "normal" ? normalTabs : emuTabs;

  return (
    <div className="nf-library-root" style={{
      width: "100%", height: "100vh", display: "flex", flexDirection: "column",
      background: "#0e141b", color: "#cac4d0",
      paddingTop: 40, boxSizing: "border-box",
    }}>
      <style>{LIBRARY_CSS}{FOCUS_TRIGGER_CSS}{EMU_PLATFORM_CSS}{NF_CSS}</style>

      <Tabs
        tabs={tabs}
        activeTab={mode === "normal" ? tab : activeEmuPlatform}
        onShowTab={(id: string) => {
          if (mode === "normal") handleShowTab(id);
          else setActiveEmuPlatform(id as EmulatorMode);
        }}
        autoFocusContents={false}
        {...(mode === "emulator" ? { onCancelFromTabHeader: handleEmulatorBack } : {})}
      />

      {loading && games.length > 0 && (
        <div style={{ position:"fixed",bottom:0,left:0,right:0,height:2,zIndex:100,
          background:"linear-gradient(90deg,transparent,#369ff4,transparent)",
          animation:"nf-loading-bar 1.2s ease-in-out infinite" }} />
      )}

      {selectedGame && sourceRect && (
        <InstallOverlay game={selectedGame} sourceRect={sourceRect} onClose={handleClose}
          onStartDownload={handleStartDownload} />
      )}

      {/* 书架区 */}
    </div>
  );
}

/* ═══════════════════════════════════════════
   HomeTab
   ═══════════════════════════════════════════ */

// 模拟器平台列表（用于首页书架）
const EMU_SHELVES = [
  { id: "gba", title: "GBA 精选" },
  { id: "ps1", title: "PS1 精选" },
  { id: "ps2", title: "PS2 精选" },
  { id: "psp", title: "PSP 精选" },
  { id: "nds", title: "NDS 精选" },
  { id: "3ds", title: "3DS 精选" },
  { id: "fc",  title: "FC 精选" },
  { id: "md",  title: "MD 精选" },
];

type ShelfRow = { title: string; items: CatalogItem[]; cardRefs: Map<number, HTMLDivElement> };

/* ── 资源池搜索组件 ──────────────────── */

const PLATFORM_OPTIONS = [
  { data: "all", label: "全部" },
  { data: "pc", label: "PC" },
  { data: "ps1", label: "PS1" },
  { data: "ps2", label: "PS2" },
  { data: "ps3", label: "PS3" },
  { data: "psp", label: "PSP" },
  { data: "switch", label: "Switch" },
  { data: "3ds", label: "3DS" },
  { data: "gba", label: "GBA" },
  { data: "nds", label: "NDS" },
  { data: "fc", label: "FC" },
  { data: "md", label: "MD" },
  { data: "arcade", label: "街机" },
];

const DEFAULT_PLATFORM = "all";

const GENRE_OPTIONS = [
  { data: "all", label: "全部" },
  { data: "动作冒险", label: "动作冒险" },
  { data: "恐怖惊悚", label: "恐怖惊悚" },
  { data: "角色扮演", label: "角色扮演" },
  { data: "策略战棋", label: "策略战棋" },
  { data: "模拟经营", label: "模拟经营" },
  { data: "休闲益智", label: "休闲益智" },
  { data: "枪战射击", label: "枪战射击" },
  { data: "体育竞速", label: "体育竞速" },
  { data: "格斗清版", label: "格斗清版" },
  { data:"卡牌桌游",label:"卡牌桌游" },
  { data:"即时战略",label:"即时战略" },
];
const DEFAULT_GENRE = "all";

const SOURCE_OPTIONS = [
  { data: "all", label: "全部" },
  { data: "官方", label: "官方" },
  { data: "资源池", label: "社区资源" },
  { data:"多网盘", label:"多网盘" },
  { data:"我的云盘", label:"我的云盘" },
];
const DEFAULT_SOURCE = "all";

function SearchPool({ onOpen, fixed }: { fixed?:string; onOpen: (item: CatalogItem, el: HTMLElement) => void }) {
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState(DEFAULT_PLATFORM);
  const [genre, setGenre] = useState(DEFAULT_GENRE);
  const [source, setSource] = useState(fixed || DEFAULT_SOURCE);
  const [revision, refresh] = useState(0);
  const [provider, setProvider] = useState("天翼");
  const [path, setPath] = useState(()=>localStorage.getItem("ds.path.天翼")||"/Games");
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState("");
  const enabled = !!fixed || !!query.trim() || source !== "all";
  const local = usePages(query.trim(),platform,genre,source,enabled && source !== "资源池",revision);
  const pool = usePages(query.trim(),platform,genre,"资源池",enabled && ["all","资源池"].includes(source),revision);
  // Append new pages in arrival order so the focused card never shifts when
  // a slower source returns or the other source advances a page.
  const [results,setResults] = useState<CatalogItem[]>([]);
  useEffect(()=>{
    setResults(old=>{
      const current = new Set([...local.items,...pool.items]);
      const retained = old.filter(x=>current.delete(x));
      return [...retained,...current];
    });
  },[local.items,pool.items]);
  const loading = !results.length && (local.busy || pool.busy);
  const more = local.more || pool.more;
  const loadNext = () => {
    if (local.more) local.load();
    if (pool.more) pool.load();
  };
  const marker = useNextPage(results.length,more,loadNext);
  useEffect(()=>{
    if(!scanning) return;
    let live=true;
    const timer=setInterval(async ()=>{
      try{
        const r=await scanProgress({provider});
        if(live && r.data?.running) setNotice("已扫描 "+r.data.folders+" 个目录，识别到 "+r.data.count+" 款");
      }catch{}
    },1200);
    return ()=>{live=false;clearInterval(timer);};
  },[provider,scanning]);
  const scan = async () => {
    if(scanning){
      try{await scanProgress({provider,cancel:true});}catch{setNotice("取消失败，请稍后重试");}
      return;
    }
    setScanning(true);
    setNotice("");
    try {
      const r = await scanPersonal({provider,path});
      if(r.status==="success") localStorage.setItem("ds.path."+provider,path);
      setNotice(r.status === "success" ? provider+"识别到 "+r.data?.count+" 款，选择游戏即可安装" : r.message || "扫描失败");
    } catch { setNotice("读取超时，请选择较小的目录重试"); }
    finally { setScanning(false); refresh(x=>x+1); }
  };
  const installing = useRef(new Set<string>());
  const install = async (item:CatalogItem) => {
    if (installing.current.has(item.game_id)) return;
    installing.current.add(item.game_id);
    try {
      const response = await installPersonal({game_id:item.game_id});
      if (response.status !== "success" || !response.data) throw Error(response.message || "安装失败");
      upsertDownload(response.data,"");
      getDownloadPoller().addTask(response.data.task_id);
      toaster.toast({title:"已开始安装",body:item.title});
    } catch (e:any) { toaster.toast({title:"无法安装",body:e.message}); }
    finally { installing.current.delete(item.game_id); }
  };
  const searchCardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const searchInputRef = useRef<HTMLDivElement>(null);
  const dropdown1Ref = useRef<HTMLDivElement>(null);
  const dropdown2Ref = useRef<HTMLDivElement>(null);
  const dropdown3Ref = useRef<HTMLDivElement>(null);

  const onCardOpen = (item:CatalogItem) => {
    if (item.origin === "我的云盘") { void install(item); return; }
    const el = searchCardRefs.current.get(results.indexOf(item));
    if (el) onOpen(item, el);
  };

  // ── 导航辅助 ──
  const focusResultCard = useCallback((idx: number) => {
    const wrapper = searchCardRefs.current.get(idx);
    if (!wrapper) return false;
    return focusNavigableElementWithRetry(
      () => wrapper.querySelector(".freedeck-library-grid-card-button") as HTMLElement | null,
    );
  }, []);

  const focusSearchInput = useCallback(() => {
    return focusNavigableElementWithRetry(
      () => searchInputRef.current?.querySelector("input, textarea") as HTMLElement | null,
    );
  }, []);

  const focusDropdown = useCallback((ref: React.RefObject<HTMLDivElement | null>) => {
    return focusNavigableElementWithRetry(
      () => ref.current?.querySelector("button, [tabindex], .Focusable, [class*='Focusable']") as HTMLElement | null,
    );
  }, []);

  const columns = 5;
  const cardWidth = 133 + 12;

  // 结果网格导航：LEFT/RIGHT 行内移动；UP 第一行→搜索栏；DOWN 跨行
  const onNavigateResults = useCallback((idx: number, btn: number) => {
    const count = results.length;
    if (count === 0) return false;
    if (btn === 11) { // LEFT
      if (idx > 0) return focusResultCard(idx - 1);
      return false;
    }
    if (btn === 12) { // RIGHT
      if (idx + 1 < count) return focusResultCard(idx + 1);
      return false;
    }
    if (btn === 9) { // UP
      if (idx >= columns) return focusResultCard(idx - columns);
      // 第一行 UP → 平台筛选栏
      return fixed ? focusSearchInput() : focusDropdown(dropdown1Ref);
    }
    if (btn === 10) { // DOWN
      const below = idx + columns;
      if (below < count) return focusResultCard(below);
      return false;
    }
    return false;
  }, [results, focusResultCard, focusSearchInput]);

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* 搜索栏 — TextField */}
      <div ref={searchInputRef} style={{ padding: "12px 0", flexShrink: 0 }}>
        <TextField
          label={fixed === "资源池" ? "搜索社区资源" : fixed ? "搜索我的云盘" : "整库搜索 · 游戏名、文件名、平台"}
          bShowClearAction
          value={query}
          onChange={(e: any) => setQuery(e?.target?.value || "")}
        />
      </div>

      {fixed === "我的云盘" && <>
        <div style={{display:"flex",gap:10,alignItems:"center"}}>
          <DropdownItem label="云盘" rgOptions={["天翼","百度"].map(data=>({data,label:data}))} selectedOption={provider} onChange={o=>{if(!scanning){const next=String(o.data);setProvider(next);setPath(localStorage.getItem("ds.path."+next)||"/Games");setNotice("");}}} />
          <TextField label="游戏目录" value={path} onChange={(e:any)=>{if(!scanning)setPath(e.target.value)}} />
          <ButtonItem layout="below" onClick={scan}>{scanning?"停止扫描":"扫描游戏"}</ButtonItem>
        </div>
        <div role="status" style={{fontSize:13,color:"#a6dbff"}}>{notice || "先登录网盘，再扫描指定目录。选择卡片一键安装，建议按 PC、PS2、Switch 等分文件夹。"}</div>
      </>}
      {fixed === "资源池" && <div style={{display:"flex",alignItems:"center",gap:12}}>
        <span>来自腾讯文档的社区分享，安装需登录对应网盘。</span>
        <ButtonItem layout="below" onClick={()=>searchCommunity(query)}>投稿与点赞</ButtonItem>
        <ButtonItem layout="below" onClick={()=>refresh(x=>x+1)}>刷新</ButtonItem>
      </div>}
      {!fixed && <>
      {/* 筛选栏 — 平台 / 类型 / 来源 横向排列 */}
      <div style={{ padding: "0 0 10px", flexShrink: 0, display: "flex", gap: 8 }}>
        <div ref={dropdown1Ref} style={{ flex: 1, minWidth: 0 }}>
          <DropdownItem
            label="平台"
            rgOptions={PLATFORM_OPTIONS}
            selectedOption={platform}
            onChange={option => setPlatform(String(option.data))}
            strDefaultLabel="全部"
          />
        </div>
        <div ref={dropdown2Ref} style={{ flex: 1, minWidth: 0 }}>
          <DropdownItem
            label="类型"
            rgOptions={GENRE_OPTIONS}
            selectedOption={genre}
            onChange={option => setGenre(String(option.data))}
            strDefaultLabel="全部"
          />
        </div>
        <div ref={dropdown3Ref} style={{ flex: 1, minWidth: 0 }}>
          <DropdownItem
            label="来源"
            rgOptions={SOURCE_OPTIONS}
            selectedOption={source}
            onChange={option => setSource(String(option.data))}
            strDefaultLabel="全部"
          />
        </div>
      </div>

      </>}
      <div style={{flex:1,minHeight:0,overflowY:"auto",paddingBottom:40}}>
        {enabled && <div style={{fontSize:13,padding:"5px 0 12px",color:"#b2defa"}}>
          已显示 {results.length} / {local.total+pool.total} {pool.busy && " · 正在读取社区资源…"}
          {(local.message || pool.message) && <ButtonItem layout="below" onClick={()=>refresh(x=>x+1)}>
            {local.message || pool.message} · 重试
          </ButtonItem>}
        </div>}
        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
            <SteamSpinner style={{ width: 32, height: 32 }} />
          </div>
        ) : !enabled ? (
          <div style={{ textAlign: "center", padding: 60, color: "#8b929a", fontSize: 13 }}>
            搜索游戏库、社区分享和已扫描的云盘游戏
          </div>
        ) : results.length === 0 ? (
          <div style={{ textAlign: "center", padding: 60, color: "#8b929a", fontSize: 13 }}>
            {local.message || pool.message ? "暂无可显示的结果" : source === "我的云盘" ? "请在「我的云盘」页扫描游戏目录" : "未找到匹配的游戏"}
          </div>
        ) : (
          <div style={{
            display: "grid",
            gridTemplateColumns: `repeat(${columns}, ${cardWidth}px)`,
            justifyContent: "space-between",
            gap: "12px 0",
          }}>
            {results.map((item, i) => (
              <GameCard
                key={[item.origin,item.platform,item.game_id,item.file_name,i].join("-")}
                badge={[item.platform.toUpperCase(),item.origin === "资源池" ? "社区" : item.origin,item.origin === "我的云盘" ? item.server : (item.genre || item.category_parent || "").slice(0,12)].filter(Boolean).join(" · ")}
                onFocusIndex={idx=>{if (more && idx >= results.length-10) loadNext();}}
                item={item}
                gridIndex={i}
                columns={columns}
                priority={i < 10}
                onNavigate={onNavigateResults}
                onOpen={onCardOpen}
                cardRefs={searchCardRefs}
              />
            ))}
            {more && <div ref={marker} style={{gridColumn:"1/-1"}}>
              <ButtonItem layout="below" onClick={loadNext}>继续加载</ButtonItem>
            </div>}
          </div>
        )}
      </div>
    </div>
  );
}

function HomeTab({ games, onOpen, initialFocus, onInitialFocused }: {
  games: CatalogItem[];
  onOpen: (item: CatalogItem, el: HTMLElement) => void;
  initialFocus: boolean;
  onInitialFocused: () => void;
}) {
  const [emuShelves, setEmuShelves] = useState<{ platform: string; title: string; items: CatalogItem[] }[]>([]);
  const shuffled = useMemo(() => [...games].sort(() => Math.random() - 0.5), [games]);
  const shelfRegistry = useRef<Map<number, ShelfRow>>(new Map());

  const allShelves = useMemo(() => {
    const list: { id: number; title: string; items: CatalogItem[] }[] = [
      { id: 0, title: "智能推荐", items: shuffled },
    ];
    emuShelves.forEach((s, i) => {
      list.push({ id: i + 1, title: s.title, items: s.items });
    });
    return list;
  }, [shuffled, emuShelves]);

  const focusAt = useCallback((rowId: number, col: number) => {
    const row = shelfRegistry.current.get(rowId);
    if (!row) return false;
    const safe = Math.max(0, Math.min(col, row.items.length - 1));
    const wrapper = row.cardRefs.get(safe);
    if (!wrapper) return false;
    return focusNavigableElementWithRetry(
      () => wrapper.querySelector(".freedeck-library-grid-card-button") as HTMLElement | null,
    );
  }, []);

  // 首次加载自动聚焦第一行第一张卡片
  useEffect(() => {
    if (!initialFocus) return;
    const t = setTimeout(() => {
      focusAt(0, 0);
      onInitialFocused();
    }, 100);
    return () => clearTimeout(t);
  }, [focusAt, initialFocus, onInitialFocused]);

  const makeOnNavigate = useCallback((rowId: number, count: number) => {
    return (idx: number, btn: number) => {
      if (btn === 11) { // LEFT: 行内左移，行首则跳到上一行末尾
        if (idx > 0) return focusAt(rowId, idx - 1);
        if (rowId > 0) {
          const prevCount = shelfRegistry.current.get(rowId - 1)?.items.length ?? 0;
          if (prevCount > 0) return focusAt(rowId - 1, prevCount - 1);
        }
        return false;
      }
      if (btn === 12) { // RIGHT: 行内右移，行尾则跳到下一行开头
        if (idx + 1 < count) return focusAt(rowId, idx + 1);
        const nextRow = shelfRegistry.current.get(rowId + 1);
        if (nextRow && nextRow.items.length > 0) return focusAt(rowId + 1, 0);
        return false;
      }
      if (btn === 9) { // UP
        if (rowId === 0) return false;
        const targetItems = shelfRegistry.current.get(rowId - 1)?.items.length ?? 0;
        if (targetItems === 0) return false;
        return focusAt(rowId - 1, Math.min(idx, targetItems - 1));
      }
      if (btn === 10) { // DOWN
        const target = shelfRegistry.current.get(rowId + 1);
        if (!target || target.items.length === 0) return false;
        return focusAt(rowId + 1, Math.min(idx, target.items.length - 1));
      }
      return false;
    };
  }, [focusAt]);

  const makeOnCardOpen = useCallback((rowId: number) => {
    return (item: CatalogItem) => {
      const row = shelfRegistry.current.get(rowId);
      if (!row) return;
      for (const [idx, wrapper] of row.cardRefs) {
        if (row.items[idx]?.game_id === item.game_id) { onOpen(item, wrapper); return; }
      }
    };
  }, [onOpen]);

  useEffect(() => {
    let alive = true;
    const results: typeof emuShelves = [];
    const fetchBatch = async (batch: typeof EMU_SHELVES) => {
      await Promise.all(batch.map(async ({ id, title }) => {
        try {
          const r = await getCuratedShelf({ platform: id, limit: 20 });
          if (r?.status === "success" && r.data?.games?.length && alive) {
            results.push({ platform: id, title, items: r.data.games as CatalogItem[] });
            setEmuShelves([...results]);
          }
        } catch {}
      }));
    };
    (async () => {
      await fetchBatch(EMU_SHELVES.slice(0, 3)); if (!alive) return;
      await new Promise(r => setTimeout(r, 200));
      await fetchBatch(EMU_SHELVES.slice(3, 6)); if (!alive) return;
      await new Promise(r => setTimeout(r, 200));
      await fetchBatch(EMU_SHELVES.slice(6));
    })();
    return () => { alive = false; };
  }, []);

  return (
    <div style={{ paddingBottom: 40 }}>

      {allShelves.map(shelf => (
        <HomeShelfRow
          key={shelf.id} rowId={shelf.id} title={shelf.title} items={shelf.items}
          registry={shelfRegistry}
          onNavigate={makeOnNavigate(shelf.id, shelf.items.length)}
          onCardOpen={makeOnCardOpen(shelf.id)}
        />
      ))}
    </div>
  );
}

/* ── 单个书架行（注册到全局 registry） ── */
function HomeShelfRow({ rowId, title, items, registry, onNavigate, onCardOpen }: {
  rowId: number; title: string; items: CatalogItem[];
  registry: React.MutableRefObject<Map<number, ShelfRow>>;
  onNavigate: (idx: number, btn: number) => boolean;
  onCardOpen: (item: CatalogItem) => void;
}) {
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // 注册/更新到全局 registry
  useEffect(() => {
    registry.current.set(rowId, { title, items, cardRefs: cardRefs.current });
    return () => { registry.current.delete(rowId); };
  }, [rowId, title, items, registry]);

  return (
    <ShelfView title={title} items={items}
      cardRefs={cardRefs} onNavigate={onNavigate} onOpen={onCardOpen} />
  );
}

/* ═══════════════════════════════════════════
   GridTab — PC 宫格 + 加载更多
   ═══════════════════════════════════════════ */

const GRID_COLS = 5;
const GRID_CARD_W = 133;
const GRID_GAP = 33;

function GridTab({ games, hasMore, loadingMore, onLoadMore, onOpen, autoFocusFirst, onAutoFocused }: {
  games: CatalogItem[]; hasMore: boolean; loadingMore: boolean;
  onLoadMore: () => void; onOpen: (item: CatalogItem, el: HTMLElement) => void;
  autoFocusFirst: boolean; onAutoFocused: () => void;
}) {
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const lastFocusedCardIndexRef = useRef(0);
  const pendingRestoreIndexRef = useRef<number | null>(null);
  const gameCount = games.length;
  const marker = useNextPage(gameCount,hasMore,onLoadMore);
  const LOAD_MORE_IDX = -1;                   // 固定哨兵索引，不受 games 增长影响
  const loadMoreActive = hasMore && !loadingMore;
  const total = gameCount + (loadMoreActive ? 1 : 0);

  // 清理超出范围的卡片 ref（games 增长后旧哨兵已无用）
  useEffect(() => {
    const map = cardRefs.current;
    for (const key of map.keys()) {
      if (key !== LOAD_MORE_IDX && key >= gameCount) map.delete(key);
    }
  }, [gameCount]);

  // 聚焦辅助：rAF 延迟确保 Decky 内部焦点释放后再设置
  const focusEl = useCallback((idx: number) => {
    return focusNavigableElementWithRetry(() => {
      const wrapper = cardRefs.current.get(idx);
      return wrapper?.querySelector(".freedeck-library-grid-card-button") as HTMLElement | null;
    });
  }, []);

  const handleCardFocus = useCallback((idx: number) => {
    lastFocusedCardIndexRef.current = idx;
    if (idx >= gameCount-10 && loadMoreActive) onLoadMore();
  }, [gameCount,loadMoreActive,onLoadMore]);

  const restoreFocusedCard = useCallback((idx: number | null) => {
    if (idx == null || gameCount <= 0) return false;
    const safe = Math.max(0, Math.min(idx, gameCount - 1));
    lastFocusedCardIndexRef.current = safe;
    return focusEl(safe);
  }, [focusEl, gameCount]);

  // Tab 切换后聚焦第一个游戏卡片
  useEffect(() => {
    if (!autoFocusFirst || gameCount === 0 || loadingMore) return;
    const t = setTimeout(() => {
      if (focusEl(0)) onAutoFocused();
    }, 100);
    return () => clearTimeout(t);
  }, [autoFocusFirst, gameCount, loadingMore, focusEl, onAutoFocused]);

  const handleLoadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    // 加载后焦点跳到第一张新卡片
    pendingRestoreIndexRef.current = gameCount;
    onLoadMore();
  }, [gameCount, hasMore, loadingMore, onLoadMore]);

  useEffect(() => {
    if (loadingMore) return;
    if (pendingRestoreIndexRef.current == null) return;
    const restoreIndex = pendingRestoreIndexRef.current;
    pendingRestoreIndexRef.current = null;
    restoreFocusedCard(restoreIndex);
  }, [games.length, loadingMore, restoreFocusedCard]);

  // 统一导航（游戏卡片 + 加载更多按钮为同一焦点组）
  const onNavigate = useCallback((idx: number, btn: number) => {
    // ── 当前焦点在「加载更多」按钮上 ──
    if (idx === LOAD_MORE_IDX) {
      if (btn === 9) { // UP → 跳回最后一行最后一个卡片
        const lastCard = gameCount - 1;
        if (lastCard >= 0) { restoreFocusedCard(lastCard); return true; }
        return false;
      }
      // LEFT(11) / RIGHT(12) / DOWN(10): 焦点停留
      return false;
    }

    // ── 当前焦点在游戏卡片上 ──
    const row = Math.floor(idx / GRID_COLS);
    const col = idx % GRID_COLS;
    let next = -1;

    if (btn === 11) { // LEFT
      if (col > 0) next = idx - 1;
    } else if (btn === 12) { // RIGHT
      if (col < GRID_COLS - 1 && idx + 1 < gameCount) next = idx + 1;
    } else if (btn === 9) { // UP
      if (row > 0) next = idx - GRID_COLS;
    } else if (btn === 10) { // DOWN
      const below = idx + GRID_COLS;
      if (below < gameCount) {
        next = below;
      } else if (loadMoreActive) {
        lastFocusedCardIndexRef.current = idx;
        focusEl(LOAD_MORE_IDX);
        return true;
      }
    }

    if (next >= 0 && next < gameCount) {
      focusEl(next);
      return true;
    }
    return false;
  }, [gameCount, loadMoreActive, focusEl]);

  const onCardOpen = useCallback((item: CatalogItem) => {
    for (const [idx, el] of cardRefs.current)
      if (el && games[idx]?.game_id === item.game_id) { onOpen(item, el); return; }
  }, [games, onOpen]);

  const gridPadding = useMemo(() => {
    const gridW = GRID_COLS * GRID_CARD_W + (GRID_COLS - 1) * GRID_GAP;
    return Math.max(0, (800 - gridW) / 2 - 16);
  }, []);

  if (total === 0) return <div style={{ display:"flex",justifyContent:"center",padding:60,color:"#8b929a",fontSize:13 }}>暂无游戏</div>;

  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: `repeat(${GRID_COLS}, ${GRID_CARD_W}px)`,
      columnGap: GRID_GAP, rowGap: 37, justifyContent: "center",
      padding: `20px ${gridPadding}px 40px`,
    }}>
      {games.map((item, i) => (
        <GameCard key={item.game_id || i} item={item} gridIndex={i}
          columns={GRID_COLS} priority={i < 20}
          onNavigate={onNavigate} onOpen={onCardOpen} cardRefs={cardRefs}
          onFocusIndex={handleCardFocus} />
      ))}
      {hasMore && (
        <div
          ref={(el) => { if (el) cardRefs.current.set(LOAD_MORE_IDX, el); }}
          className="freedeck-library-load-more-card"
          style={{ width: GRID_CARD_W, height: 200 }}
        >
          <div ref={marker} />
          <Focusable
            className="freedeck-library-grid-card-button"
            onOKButton={loadingMore ? undefined : handleLoadMore}
            onOKActionDescription={loadingMore ? undefined : "加载更多"}
            onGamepadDirection={(e: CustomEvent) => {
              const btn = Number(e?.detail?.button ?? -1);
              // UP → 回到最后一行最后一个卡片
              if (btn === 9) {
                const last = gameCount - 1;
                if (last >= 0) {
                  restoreFocusedCard(last);
                  e.preventDefault?.();
                }
              }
              // LEFT/RIGHT/DOWN: 焦点停留
            }}
            style={{
              width: "100%", height: 200, minHeight: 200, maxHeight: 200,
              padding: 0, borderRadius: 0, border: "none",
              background: "transparent", display: "block",
              pointerEvents: loadingMore ? "none" : "auto",
              opacity: loadingMore ? 0.6 : 1,
        } as any}
          >
            <div className="freedeck-library-grid-card-frame freedeck-library-load-more-card-frame"
              style={{ width: "100%", height: "100%" }}>
              <div className="freedeck-library-load-more-card-inner">
                <div className="freedeck-library-load-more-card-title">
                  {loadingMore ? "加载中..." : "加载更多"}
                </div>
                <div className="freedeck-library-load-more-card-subtitle">
                  {loadingMore ? "请稍候" : "继续获取更多资源"}
                </div>
              </div>
            </div>
          </Focusable>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════
   PlayLaterTab — 稍后再玩网格 + 移除
   ═══════════════════════════════════════════ */

function PlayLaterTab({ onOpen }: { onOpen: (item: CatalogItem, el: HTMLElement) => void }) {
  const [items, setItems] = useState<PlayLaterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState("");
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const focusedRef = useRef(false);

  // 挂载时加载稍后再玩列表
  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const r = await playLaterList();
        if (alive && r?.status === "success") setItems((r.data?.items || []) as PlayLaterItem[]);
      } catch {} finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  // 首次有数据时聚焦第一张卡片
  useEffect(() => {
    if (focusedRef.current || items.length === 0) return;
    focusedRef.current = true;
    const t = setTimeout(() => {
      const wrapper = cardRefs.current.get(0);
      focusNavigableElementWithRetry(
        () => wrapper?.querySelector(".freedeck-library-grid-card-button") as HTMLElement | null,
      );
    }, 150);
    return () => clearTimeout(t);
  }, [items.length]);

  const handleRemove = useCallback(async (item: PlayLaterItem) => {
    const itemId = String(item.play_later_id || "").trim();
    if (!itemId || removingId) return;
    setRemovingId(itemId);
    try {
      const r = await playLaterRemove({ item_id: itemId });
      if (r?.status !== "success") throw new Error(r?.message || "移除稍后再玩失败");
      if (!r.data?.removed) throw new Error(r.data?.message || "稍后再玩条目不存在");
      setItems(prev => prev.filter(it => it.play_later_id !== itemId));
      toaster.toast({ title: "已移除稍后再玩", body: item.title_zh || item.title || "", duration: 2400 });
    } catch (e: any) {
      toaster.toast({ title: "稍后再玩", body: String(e?.message || e), duration: 4000 });
    } finally {
      setRemovingId("");
    }
  }, [removingId]);

  const focusCard = useCallback((idx: number) => {
    const wrapper = cardRefs.current.get(idx);
    if (!wrapper) return false;
    return focusNavigableElementWithRetry(
      () => wrapper.querySelector(".freedeck-library-grid-card-button") as HTMLElement | null,
    );
  }, []);

  const onNavigate = useCallback((idx: number, btn: number) => {
    const count = items.length;
    const row = Math.floor(idx / GRID_COLS);
    const col = idx % GRID_COLS;
    let next = -1;
    if (btn === 11) { if (col > 0) next = idx - 1; }
    else if (btn === 12) { if (col < GRID_COLS - 1 && idx + 1 < count) next = idx + 1; }
    else if (btn === 9) { if (row > 0) next = idx - GRID_COLS; }
    else if (btn === 10) { if (idx + GRID_COLS < count) next = idx + GRID_COLS; }
    if (next >= 0 && next < count) return focusCard(next);
    return false;
  }, [items.length, focusCard]);

  const onCardOpen = useCallback((item: CatalogItem) => {
    const targetId = (item as PlayLaterItem).play_later_id;
    for (const [idx, el] of cardRefs.current)
      if (el && items[idx]?.play_later_id === targetId) { onOpen(item, el); return; }
  }, [items, onOpen]);

  const gridPadding = useMemo(() => {
    const gridW = GRID_COLS * GRID_CARD_W + (GRID_COLS - 1) * GRID_GAP;
    return Math.max(0, (800 - gridW) / 2 - 16);
  }, []);

  if (loading) {
    return <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
      <SteamSpinner style={{ width: 40, height: 40 }} />
    </div>;
  }

  if (items.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "80px 40px", color: "#8b929a", fontSize: 13 }}>
        还没有加入任何“稍后再玩”游戏。
      </div>
    );
  }

  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: `repeat(${GRID_COLS}, ${GRID_CARD_W}px)`,
      columnGap: GRID_GAP, rowGap: 37, justifyContent: "center",
      padding: `20px ${gridPadding}px 40px`,
    }}>
      {items.map((item, i) => (
        <PlayLaterCard key={item.play_later_id || item.game_id || i}
          item={item} gridIndex={i} columns={GRID_COLS} priority={i < 20}
          onNavigate={onNavigate} onOpen={onCardOpen} cardRefs={cardRefs}
          removing={removingId === item.play_later_id}
          onRemove={() => handleRemove(item)} />
      ))}
    </div>
  );
}

/* ── 稍后再玩卡片（GameCard 结构 + ✕ 移除） ── */

function PlayLaterCard(props: {
  item: PlayLaterItem;
  gridIndex: number;
  columns: number;
  priority: boolean;
  onNavigate: (idx: number, button: number) => boolean;
  onOpen: (item: CatalogItem) => void;
  cardRefs: React.MutableRefObject<Map<number, HTMLDivElement>>;
  onRemove: () => void;
  removing: boolean;
}) {
  const { item, gridIndex, columns, priority, onNavigate, onOpen, cardRefs, onRemove, removing } = props;
  const [sideLeft, setSideLeft] = useState(false);
  const [imgErr, setImgErr] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const cover = !imgErr ? (item.cover_url || "") : "";
  const title = item.title_zh || item.title || "";
  const subtitle = title !== item.title_en && item.title_en ? item.title_en : "";
  const size = item.size_text || "";
  const preloadedRef = useRef(false);
  const onFocus = useCallback(() => {
    setSideLeft(gridIndex % columns === columns - 1);
    if (!preloadedRef.current && cover) {
      preloadedRef.current = true;
      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "image";
      link.href = cover;
      document.head.appendChild(link);
    }
  }, [columns, gridIndex, cover]);

  useEffect(() => {
    if (rootRef.current) cardRefs.current.set(gridIndex, rootRef.current);
    return () => { cardRefs.current.delete(gridIndex); };
  }, [gridIndex, cardRefs]);

  return (
    <div
      ref={rootRef}
      className="freedeck-library-grid-card"
      onFocusCapture={onFocus}
      onMouseEnter={onFocus}
      style={{ position: "relative" }}
    >
      <Focusable
        className="freedeck-library-grid-card-button"
        focusClassName={getLibraryFocusClassName() || undefined}
        onFocus={() => { onFocus(); }}
        onBlur={() => {}}
        onOKButton={() => onOpen(item)}
        onClick={() => onOpen(item)}
        onOKActionDescription="查看"
        onSecondaryActionDescription={removing ? "移除中…" : "移除稍后再玩"}
        onSecondaryButton={() => { if (!removing) onRemove(); }}
        onGamepadDirection={(e: CustomEvent) => {
          const btn = Number(e?.detail?.button ?? -1);
          if (btn >= 0 && onNavigate(gridIndex, btn)) {
            e.preventDefault?.();
            e.stopPropagation?.();
          }
        }}
        style={{
          width: "100%", height: "200px", minHeight: "200px", maxHeight: "200px",
          padding: "0", overflow: "visible", borderRadius: "0", border: "none",
          background: "transparent", boxShadow: "none", display: "block",
          cursor: "pointer", textAlign: "left",
          transition: "background 210ms ease",
        } as any}
      >
        <div className="freedeck-library-grid-card-frame">
          {/* 封面 */}
          <div className="freedeck-library-grid-card-cover-wrap">
            {cover ? (
              <img
                className="freedeck-library-grid-card-cover"
                src={cover}
                alt={title}
                loading={priority ? "eager" : "lazy"}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgErr(true)}
              />
            ) : null}
          </div>

          {/* 侧边信息 */}
          <div className={`freedeck-library-grid-card-sideinfo${sideLeft ? " is-sideinfo-left" : ""}`}>
            <div className="freedeck-library-grid-card-sideinfo-title">{title || "-"}</div>
            {subtitle && <div className="freedeck-library-grid-card-sideinfo-subtitle">{subtitle}</div>}
            {size && <div className="freedeck-library-grid-card-sideinfo-size">存储空间 {size}</div>}
          </div>
        </div>
      </Focusable>
    </div>
  );
}

const NF_CSS = `
.nf-library-root .Panel.Focusable[class*="tabs"],
.nf-library-root .tabpanel, .nf-library-root [class*="TabContent"],
.nf-library-root [class*="tabcontent"],
.nf-library-root .Panel.Focusable[class*="tabs"] > div,
.nf-library-root .Panel.Focusable[class*="tabs"] > div > div {
  overflow: auto !important; overflow-x: hidden !important; flex: 1 !important;
}
.nf-library-root [class*="tabs"] .Panel.Focusable,
.nf-library-root .tabpanel .Panel.Focusable { overflow: auto !important; }
@keyframes nf-loading-bar {
  0% { opacity:0; transform:translateX(-100%); }
  50% { opacity:1; }
  100% { opacity:0; transform:translateX(100%); }
}
`;
