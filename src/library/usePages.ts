import {useCallback, useEffect, useRef, useState} from "react";
import {listCatalog, type CatalogItem} from "../api";

// Keep one observer per page. A failed request stays on the manual retry button.
export function useNextPage(count: number, more: boolean, load: () => void) {
  const marker = useRef<HTMLDivElement>(null);
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    if (!more || !marker.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();
      latest.current();
    }, {rootMargin:"300px 0px"});
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [count, more]);
  return marker;
}

const empty = {items:[] as CatalogItem[], total:0, more:false, busy:false, failed:false, message:""};
export function usePages(query:string, platform:string, genre:string, source:string, enabled:boolean, revision:number, maxBytes=0, provider?:string) {
  const [state, set] = useState(empty);
  const lastRevision=useRef(revision);
  const next = useRef(() => {});
  useEffect(() => {
    let live = true, busy = false, page = 1, failed = false, snapshot = "";
    const forceRefresh=revision!==lastRevision.current;
    lastRevision.current=revision;
    set({...empty, busy:enabled});
    if (!enabled) { next.current = () => {}; return; }
    const load = async () => {
      if (!live || busy) return;
      busy = true;
      set(prev => ({...prev,busy:true,message:""}));
      try {
        const response = await listCatalog({query, platform, genre, source, page, page_size:40, max_bytes:maxBytes, provider, freeze:true, snapshot, refresh:(forceRefresh || failed) && page===1});
        if (!live) return;
        const data = response.data;
        if (!data || response.status !== "success") throw Error(response.message || "目录读取失败");
        const reset = data.page===1 && page>1;
        set(prev => ({items:reset ? data.items : [...prev.items,...data.items],
          total:data.total, more:data.has_more && !!data.items.length,
          busy:false, failed:false, message:data.warning || ""}));
        snapshot=data.snapshot || "";
        failed=false;
        page=data.page+1;
      } catch (e:any) {
        failed=true;
        if (live) set(prev => ({...prev,failed:true,busy:false,message:e.message || "加载失败"}));
      } finally { busy = false; }
    };
    next.current = load;
    const timer = setTimeout(load,query ? 280 : 0);
    return () => { live=false; clearTimeout(timer); };
  },[query,platform,genre,source,enabled,revision,maxBytes,provider]);
  return {...state, load:useCallback(() => next.current(),[])};
}
