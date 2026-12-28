/* ═══════════════════════════════════════════
   NewFreedeck — 模拟器平台游戏网格
   ═══════════════════════════════════════════ */

import {useNextPage} from "./library/usePages";
import { SteamSpinner, Focusable } from "@decky/ui";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { getPlatformGames } from "./api";
import { GameCard, getLibraryFocusClassName } from "./library/GameCard";
import { focusNavigableElementWithRetry } from "./library/focus";
import type { CatalogItem } from "./api";

const GRID_COLS = 5;
const GRID_CARD_W = 133;
const GRID_GAP = 33;
const PAGE_SIZE = 25;

export const EMU_PLATFORM_CSS = `
.freedeck-emu-platform-grid {
  width: 100%;
}
.freedeck-emu-platform-grid .freedeck-emu-platform-grid-stage {
  width: 100%;
  max-width: 806px;
  margin: 0 auto;
  padding: 0 4px 20px;
  box-sizing: border-box;
}
`;

const LOAD_MORE_IDX = -1;

export function EmuPlatformGrid({ platform, onOpen }: {
  platform: string;
  onOpen: (item: CatalogItem, el: HTMLElement) => void;
}) {
  const [games, setGames] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const platformCacheRef = useRef<Map<string, { games: CatalogItem[]; total: number }>>(new Map());
  const pendingRestoreIndexRef = useRef<number | null>(null);

  const gameCount = games.length;
  const loadMoreActive = hasMore && !loadingMore;
  const total = gameCount + (loadMoreActive ? 1 : 0);

  // 聚焦辅助
  const focusEl = useCallback((idx: number) => {
    return focusNavigableElementWithRetry(() => {
      const wrapper = cardRefs.current.get(idx);
      return wrapper?.querySelector(".freedeck-library-grid-card-button") as HTMLElement | null;
    });
  }, []);

  const restoreFocusedCard = useCallback((idx: number | null) => {
    if (idx == null || gameCount <= 0) return false;
    const safe = Math.max(0, Math.min(idx, gameCount - 1));
    return focusEl(safe);
  }, [focusEl, gameCount]);

  // 首次加载
  useEffect(() => {
    const cached = platformCacheRef.current.get(platform);
    if (cached && cached.games.length > 0) {
      setGames(cached.games);
      setPage(Math.ceil(cached.games.length / PAGE_SIZE));
      setHasMore(cached.games.length < cached.total);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    let alive = true;
    getPlatformGames({ platform, page: 1, page_size: PAGE_SIZE }).then(r => {
      if (!alive) return;
      if (r?.status === "success" && r.data?.games?.length) {
        const g = r.data.games as CatalogItem[];
        platformCacheRef.current.set(platform, { games: g, total: r.data.total || g.length });
        setGames(g);
        setHasMore(r.data.has_more ?? false);
        setPage(1);
      }
      setLoading(false);
    }).catch(() => { if (alive) { setLoading(false); setError(true); } });
    return () => { alive = false; };
  }, [platform]);

  // 加载更多
  const pending = useRef(false);
  const loadMore = useCallback(async (manual = false) => {
    if (loadingMore || !hasMore || pending.current) return;
    pending.current = true;
    // 记录加载后焦点应跳转到的第一张新卡片索引
    if (manual) pendingRestoreIndexRef.current = gameCount;
    setLoadingMore(true);
    const next = page + 1;
    try {
      const r = await getPlatformGames({ platform, page: next, page_size: PAGE_SIZE });
      if (r?.status === "success" && r.data?.games?.length) {
        setGames(prev => {
          const merged = [...prev, ...(r.data!.games as CatalogItem[])];
          // 更新缓存
          platformCacheRef.current.set(platform, { games: merged, total: r.data!.total || merged.length });
          return merged;
        });
        setHasMore(r.data.has_more ?? false);
        setPage(next);
      }
    } catch {} finally {
      pending.current = false;
      setLoadingMore(false);
    }
  }, [page, hasMore, loadingMore, platform, gameCount]);

  const marker = useNextPage(gameCount,hasMore,loadMore);
  // 加载完成后恢复焦点到第一张新卡片
  useEffect(() => {
    if (loadingMore) return;
    if (pendingRestoreIndexRef.current == null) return;
    const restoreIndex = pendingRestoreIndexRef.current;
    pendingRestoreIndexRef.current = null;
    restoreFocusedCard(restoreIndex);
  }, [games.length, loadingMore, restoreFocusedCard]);

  const onNavigate = useCallback((idx: number, btn: number) => {
    // ── 当前焦点在「加载更多」按钮上 ──
    if (idx === LOAD_MORE_IDX) {
      if (btn === 9) { // UP → 跳回最后一行最后一个卡片
        const lastCard = gameCount - 1;
        if (lastCard >= 0) { focusEl(lastCard); return true; }
        return false;
      }
      return false; // LEFT/RIGHT/DOWN: 焦点停留
    }

    // ── 当前焦点在游戏卡片上 ──
    const count = gameCount;
    if (count === 0) return false;
    const row = Math.floor(idx / GRID_COLS);
    const col = idx % GRID_COLS;
    let next = -1;

    if (btn === 11) { // LEFT
      if (col > 0) next = idx - 1;
    } else if (btn === 12) { // RIGHT
      if (col < GRID_COLS - 1 && idx + 1 < count) next = idx + 1;
    } else if (btn === 9) { // UP
      if (row > 0) next = idx - GRID_COLS;
    } else if (btn === 10) { // DOWN
      const below = idx + GRID_COLS;
      if (below < count) {
        next = below;
      } else if (loadMoreActive) {
        focusEl(LOAD_MORE_IDX);
        return true;
      }
    }

    if (next >= 0 && next < count) {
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

  if (loading) return (
    <div className="freedeck-emu-platform-grid">
      <div style={{ display:"flex",justifyContent:"center",padding:60 }}>
        <SteamSpinner style={{width:40,height:40}} />
      </div>
    </div>
  );

  if (error) return (
    <div className="freedeck-emu-platform-grid">
      <div style={{ display:"flex",flexDirection:"column",alignItems:"center",padding:60,color:"#8b929a",fontSize:13,gap:12 }}>
        <span>加载失败</span>
        <button onClick={() => {
          setError(false); setLoading(true);
          platformCacheRef.current.delete(platform);
          getPlatformGames({ platform, page: 1, page_size: PAGE_SIZE }).then(r => {
            if (r?.status === "success" && r.data?.games?.length) {
              const g = r.data.games as CatalogItem[];
              platformCacheRef.current.set(platform, { games: g, total: r.data.total || g.length });
              setGames(g);
              setHasMore(r.data.has_more ?? false);
              setPage(1);
            }
            setLoading(false);
          }).catch(() => { setLoading(false); setError(true); });
        }} style={{ background:"#1a2230",color:"#cac4d0",border:"1px solid #333",padding:"6px 16px",borderRadius:0,cursor:"pointer" }}>重试</button>
      </div>
    </div>
  );

  if (total === 0) return (
    <div className="freedeck-emu-platform-grid">
      <div style={{ display:"flex",justifyContent:"center",padding:60,color:"#8b929a",fontSize:13 }}>暂无游戏</div>
    </div>
  );

  const focusClass = getLibraryFocusClassName();

  return (
    <div className="freedeck-emu-platform-grid">
      <div className="freedeck-emu-platform-grid-stage">
        <div style={{
          display: "grid",
          gridTemplateColumns: `repeat(${GRID_COLS}, ${GRID_CARD_W}px)`,
          columnGap: GRID_GAP, rowGap: 37, justifyContent: "center",
          padding: `20px ${gridPadding}px 40px`,
        }}>
          {games.map((item, i) => (
            <GameCard key={item.game_id || i} item={item} gridIndex={i}
              columns={GRID_COLS} priority={i < 20}
              onFocusIndex={idx=>{if (idx >= gameCount-10) void loadMore();}} onNavigate={onNavigate} onOpen={onCardOpen} cardRefs={cardRefs} />
          ))}
          {hasMore && (
            <div
              ref={(el) => { if (el) cardRefs.current.set(LOAD_MORE_IDX, el); }}
              className="freedeck-library-grid-card freedeck-library-load-more-card"
              style={{ position: "relative", width: GRID_CARD_W, height: 200 }}
            >
              <div ref={marker} />
              <Focusable
                className="freedeck-library-grid-card-button"
                focusClassName={focusClass || undefined}
                onOKButton={loadingMore ? undefined : ()=>loadMore(true)}
                onOKActionDescription={loadingMore ? undefined : "加载更多"}
                onGamepadDirection={(e: CustomEvent) => {
                  const btn = Number(e?.detail?.button ?? -1);
                  if (btn === 9) {
                    const last = gameCount - 1;
                    if (last >= 0) {
                      focusEl(last);
                      e.preventDefault?.();
                    }
                  }
                }}
                style={{
                  width: "100%", height: "200px", minHeight: "200px", maxHeight: "200px",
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
      </div>
    </div>
  );
}