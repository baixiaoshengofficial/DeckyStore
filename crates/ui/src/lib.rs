mod navigation;
use js_sys::{Function, Object, Promise, Reflect};
use library::{
    catalog::{format_size, Group, Query},
    Game, Launch, Request, Shelf, PERSONAL,
};
use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
    fmt::Write,
};
use wasm_bindgen::prelude::*;
use wasm_bindgen_futures::{spawn_local, JsFuture};
use web_sys::{Element, Event, HtmlInputElement, HtmlSelectElement, KeyboardEvent};

type Result<T> = std::result::Result<T, JsValue>;
fn get(obj: &JsValue, key: &str) -> Result<JsValue> {
    Reflect::get(obj, &key.into())
}
fn set(obj: &JsValue, key: &str, value: &JsValue) -> Result<()> {
    Reflect::set(obj, &key.into(), value).map(|_| ())
}
fn call(obj: &JsValue, name: &str, args: &[JsValue]) -> Result<JsValue> {
    let value = get(obj, name)?;
    if !value.is_function() {
        return Err("Steam 接口不可用".into());
    }
    let f = value.unchecked_into::<Function>();
    f.apply(obj, &args.iter().collect::<js_sys::Array>())
}
fn window() -> web_sys::Window {
    web_sys::window().unwrap()
}
fn escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}
fn storage() -> Option<web_sys::Storage> {
    window().local_storage().ok().flatten()
}
fn load<T: serde::de::DeserializeOwned + Default>(name: &str) -> T {
    storage()
        .and_then(|s| s.get_item(name).ok().flatten())
        .and_then(|v| serde_json::from_str(&v).ok())
        .unwrap_or_default()
}
fn save<T: serde::Serialize>(name: &str, value: &T) {
    if let Some(s) = storage() {
        let _ = s.set_item(name, &serde_json::to_string(value).unwrap());
    }
}
fn element(root: &Element, selector: &str) -> Element {
    root.query_selector(selector).unwrap().unwrap()
}
const PAGE: usize = 24;
struct App {
    root: Element,
    shelves: Vec<Shelf>,
    groups: Vec<Group>,
    visible: usize,
    scroll: i32,
    source: usize,
    favorites: BTreeSet<String>,
    shortcuts: BTreeMap<String, u32>,
    pending: bool,
    token: String,
}
thread_local! {static APP:RefCell<Option<App>>=const{RefCell::new(None)};}
fn with(f: impl FnOnce(&mut App)) {
    APP.with_borrow_mut(|a| {
        if let Some(a) = a {
            f(a)
        }
    })
}
const HTML: &str = r#"
<style>
.dsr{color:#eef5fb;font:14px/1.45 system-ui,sans-serif;padding:12px;background:#101b28;border-radius:12px;--mint:#6ce4ca}
.dsr *{box-sizing:border-box}.dsr header,.dsr nav,.dsr .line{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dsr h2{color:#f4f8fc;font-size:19px;margin:2px 0 10px}.dsr small{font-size:11px;color:#99b2c7}.dsr header small{margin-left:auto;letter-spacing:1px;color:var(--mint)}
.dsr input,.dsr button,.dsr select,.dsr a{border:1px solid #364b60;border-radius:7px;background:#1b3043;color:#f0f7ff;padding:7px;font:inherit;min-width:0;max-width:100%;text-decoration:none}
.dsr input{width:100%;background:#0b1520;margin-bottom:8px}.dsr select{flex:1;font-size:12px}.dsr button,.dsr a{cursor:pointer;font-size:12px}
.dsr [data-pad],.dsr :focus-visible{outline:2px solid #9deafa;outline-offset:1px}.dsr button:hover,.dsr a:hover{background:#345169}
.dsr button[aria-pressed=true],.dsr .primary{background:var(--mint);color:#082522;font-weight:650;border-color:transparent}
.dsr section{padding:9px 0}.dsr nav button{flex:auto;padding:6px 4px}.dsr article{padding:11px 8px;border-top:1px solid #324456;overflow-wrap:anywhere}
.dsr article strong{font-size:14px;display:block;margin:4px 0}.dsr article small{color:#83d9cd}.dsr article .line{margin-top:7px}
.dsr .list{max-height:49vh;overflow-y:auto;overscroll-behavior:contain}.dsr .msg{color:#fed68f;overflow-wrap:anywhere}
.dsr details{font-size:12px;padding:8px 0}.dsr summary{cursor:pointer}.dsr .count{margin:9px 0;color:#9ebbd2;font-size:12px}.dsr .more{width:100%}
</style>
<header><h2>游戏库</h2><small>RUST / α2</small></header>
<input class="query" type="search" placeholder="搜索全库 · 游戏名、分类、平台" aria-label="搜索全库">
<nav><button data-source="0" aria-pressed="true">全部</button><button data-source="1">官方</button><button data-source="2">多网盘</button><button data-source="3">个人盘</button><button data-source="4">收藏</button></nav>
<section class="line"><select class="platform" aria-label="平台"></select><select class="genre" aria-label="分类"></select><select class="size" aria-label="容量"><option value="0">不限容量</option><option value="1">≤ 1 GiB</option><option value="5">≤ 5 GiB</option><option value="20">≤ 20 GiB</option><option value="50">≤ 50 GiB</option></select></section>
<details class="pair"><summary>连接个人盘 · 需要本地服务</summary><p>先在掌机启动 deckystore-host，输入终端配对码。支持本地和已挂载目录中的 ROM、单 EXE 的 ZIP。</p><input type="password" class="key" autocomplete="off" placeholder="32 位配对码"><button data-scan="1">扫描游戏</button></details>
<small>官方和多网盘提供分享链接，个人盘支持安装。</small><div class="msg" role="status"></div><div class="count"></div><div class="list" tabindex="0"></div>
"#;
impl App {
    fn text(&self, key: &str, value: &str) {
        element(&self.root, key).set_text_content(Some(value))
    }
    fn platforms(&self) {
        let choices = self
            .shelves
            .iter()
            .flat_map(|s| s.rows.iter().map(|g| g.platform.as_str()))
            .collect::<BTreeSet<_>>();
        let mut html = String::from("<option value='all'>所有平台</option>");
        for p in choices {
            let _ = write!(
                html,
                "<option value='{}'>{}</option>",
                escape(p),
                escape(&p.to_uppercase())
            );
        }
        element(&self.root, ".platform").set_inner_html(&html);
        let genres = self
            .shelves
            .iter()
            .flat_map(|s| s.rows.iter().map(|g| g.genre.as_str()))
            .filter(|v| !v.is_empty())
            .collect::<BTreeSet<_>>();
        let mut html = String::from("<option value='all'>所有分类</option>");
        for genre in genres {
            let g = escape(genre);
            let _ = write!(html, "<option value='{g}'>{g}</option>");
        }
        element(&self.root, ".genre").set_inner_html(&html)
    }
    fn search(&mut self) {
        let query = element(&self.root, ".query")
            .unchecked_into::<HtmlInputElement>()
            .value();
        let select = |s| {
            element(&self.root, s)
                .unchecked_into::<HtmlSelectElement>()
                .value()
        };
        let platform = select(".platform");
        let limit = select(".size").parse::<u64>().unwrap_or(0) * 1024 * 1024 * 1024;
        let view = self
            .shelves
            .iter()
            .enumerate()
            .map(|(i, s)| {
                (
                    s.origin.as_str(),
                    if self.source == 0 || self.source == 4 || self.source == i + 1 {
                        s.rows.as_slice()
                    } else {
                        &[]
                    },
                )
            })
            .collect::<Vec<_>>();
        self.groups = Query {
            query: &query,
            platform: &platform,
            limit,
            genre: &select(".genre"),
            dedup: true,
        }
        .run(&view);
        if self.source == 4 {
            self.groups.retain(|g| {
                let (i, j) = g.items[0];
                self.favorites
                    .contains(&self.shelves[i].games[j].key(&self.shelves[i].origin))
            });
        }
        let list = element(&self.root, ".list");
        list.set_inner_html("");
        list.set_scroll_top(0);
        self.visible = 0;
        self.scroll = 0;
        self.more()
    }
    fn more(&mut self) {
        let list = element(&self.root, ".list");
        if let Ok(Some(btn)) = list.query_selector(".more") {
            btn.remove()
        }
        let end = (self.visible + PAGE).min(self.groups.len());
        let mut html = String::new();
        for n in self.visible..end {
            let group = &self.groups[n];
            let (i, j) = group.items[0];
            let s = &self.shelves[i];
            let g = &s.games[j];
            let r = &s.rows[j];
            let size = format_size(r.size);
            let cat = if r.genre.is_empty() {
                &g.category_parent
            } else {
                &r.genre
            };
            let star = if self.favorites.contains(&g.key(&s.origin)) {
                "★ 已收藏"
            } else {
                "☆ 收藏"
            };
            let _=write!(html,"<article><small>{} · {} · {} {}</small><strong>{}</strong><div class='line'><button data-fav='{n}'>{star}</button>",s.origin,escape(&r.platform.to_uppercase()),escape(cat),size,escape(&g.title));
            if i == 2 {
                let label = if self.shortcuts.contains_key(&g.game_id) {
                    "已注册"
                } else if g.installed {
                    "注册到 Steam"
                } else {
                    "一键安装"
                };
                let _ = write!(
                    html,
                    "<button class='primary' data-install='{n}'>{label}</button>"
                );
            } else {
                html.push_str(&link(g, "打开分享"))
            }
            html.push_str("</div>");
            if group.items.len() > 1 {
                let _ = write!(
                    html,
                    "<details><summary>{} 个{}</summary>",
                    group.items.len(),
                    if group.discs > 1 { "分盘" } else { "版本" }
                );
                for &(i, j) in &group.items {
                    let g = &self.shelves[i].games[j];
                    let _ = write!(
                        html,
                        "<p>{} {}</p>{}",
                        escape(&g.title),
                        escape(&g.version),
                        link(g, "查看")
                    );
                }
                html.push_str("</details>");
            }
            html.push_str("</article>")
        }
        self.visible = end;
        if end == 0 {
            html.push_str("<p>暂无结果，请更换关键词或检查来源。</p>")
        }
        if end < self.groups.len() {
            html.push_str("<button class='more' data-more='1'>加载下一页</button>")
        }
        let _ = list.insert_adjacent_html("beforeend", &html);
        self.text(
            ".count",
            &format!("已显示 {} / {} 项", end, self.groups.len()),
        );
    }
    fn event(&mut self, e: Event) {
        let Some(target) = e.target().and_then(|v| navigation::dom(v.into())) else {
            return;
        };
        match e.type_().as_str() {
            "scroll" => {
                self.scroll = target.scroll_top();
                if target.scroll_top() + target.client_height() + 80 >= target.scroll_height()
                    && self.visible < self.groups.len()
                {
                    self.more()
                }
                return;
            }
            "input" => {
                if target.class_name() == "query" {
                    self.search()
                }
                return;
            }
            "change" => {
                if target.tag_name() == "SELECT" {
                    self.search()
                }
                return;
            }
            _ => {}
        }
        if target.tag_name() == "A" {
            if let Some(url) = target
                .get_attribute("href")
                .filter(|v| v.starts_with("https://"))
            {
                if get(&window(), "DFL")
                    .and_then(|ui| get(&ui, "Navigation"))
                    .and_then(|nav| call(&nav, "NavigateToExternalWeb", &[url.clone().into()]))
                    .is_ok()
                {
                    e.prevent_default();
                }
                self.text(".msg", "如未跳转，可展开下方分享地址手动复制。");
                if let Some(details) = target
                    .next_element_sibling()
                    .filter(|v| v.tag_name() == "DETAILS")
                {
                    let _ = details.set_attribute("open", "");
                }
            }
            return;
        }
        let attr = |name| {
            target
                .get_attribute(name)
                .and_then(|n| n.parse::<usize>().ok())
        };
        if let Some(i) = attr("data-source") {
            for n in 0..5 {
                let _ = element(&self.root, &format!("[data-source='{n}']"))
                    .set_attribute("aria-pressed", if i == n { "true" } else { "false" });
            }
            self.source = i;
            if i == 3 && self.shelves[2].games.is_empty() {
                let _ = element(&self.root, ".pair").set_attribute("open", "");
            }
            self.search()
        } else if attr("data-more").is_some() {
            self.more()
        } else if let Some(n) = attr("data-fav") {
            let (i, j) = self.groups[n].items[0];
            let s = &self.shelves[i];
            let key = s.games[j].key(&s.origin);
            if self.favorites.remove(&key) {
                target.set_text_content(Some("☆ 收藏"))
            } else {
                self.favorites.insert(key);
                target.set_text_content(Some("★ 已收藏"))
            }
            save("deckystore-rust-favs", &self.favorites);
            if self.source == 4 {
                self.search()
            }
        } else if attr("data-scan").is_some() {
            let field = element(&self.root, ".key").unchecked_into::<HtmlInputElement>();
            let token = field.value().trim().to_owned();
            if !token.is_empty() {
                self.token = token;
                field.set_value("");
            }
            self.request(Request::Scan);
        } else if let Some(n) = attr("data-install") {
            let (i, j) = self.groups[n].items[0];
            let id = self.shelves[i].games[j].game_id.clone();
            if self.shortcuts.contains_key(&id) {
                self.text(".msg", "已注册，请在 Steam 库中查找该游戏");
            } else if i == 2 {
                self.request(Request::Install { id });
            }
        }
    }
    fn request(&mut self, req: Request) {
        if self.pending {
            return;
        }
        if self.token.len() != 32 || !self.token.bytes().all(|v| v.is_ascii_hexdigit()) {
            self.text(".msg", "请输入本地服务的 32 位配对码");
            return;
        }
        self.pending = true;
        self.text(".msg", "正在处理，请勿关闭面板…");
        let key = self.token.clone();
        spawn_local(async move {
            let result = run(&key, req).await;
            with(|app| {
                app.pending = false;
                app.text(
                    ".msg",
                    &result.unwrap_or_else(|e| {
                        e.as_string().unwrap_or_else(|| {
                            "连接失败，请检查本地服务、配对码和本地网络权限".into()
                        })
                    }),
                )
            })
        })
    }
}
fn link(g: &Game, label: &str) -> String {
    if !g.down_url.starts_with("https://") {
        return String::new();
    }
    format!(
        "<a href='{}' target='_blank' rel='noopener noreferrer'>{}</a><details><summary>分享地址</summary><input aria-label='分享地址' readonly value='{0}'></details> {}",
        escape(&g.down_url),
        label,
        if g.pwd.is_empty() {
            String::new()
        } else {
            format!("<small>提取码 {}</small>", escape(&g.pwd))
        }
    )
}
async fn run(key: &str, req: Request) -> Result<String> {
    let opts = web_sys::RequestInit::new();
    opts.set_method("POST");
    opts.set_body(&serde_json::to_string(&req).unwrap().into());
    let request = web_sys::Request::new_with_str_and_init("http://127.0.0.1:20164/library", &opts)?;
    request
        .headers()
        .set("Authorization", &format!("Bearer {key}"))?;
    let response = JsFuture::from(window().fetch_with_request(&request))
        .await
        .map_err(|_| "无法连接本地服务。请确认 deckystore-host 正在运行，并检查本地网络权限。")?
        .dyn_into::<web_sys::Response>()?;
    let body = JsFuture::from(response.text()?)
        .await?
        .as_string()
        .unwrap_or_default();
    if !response.ok() {
        return Err(body.into());
    }
    match req {
        Request::Scan => {
            let games: Vec<Game> = serde_json::from_str(&body).map_err(|_| "目录无效")?;
            let len = games.len();
            with(|a| {
                a.shelves[2] = Shelf::new(PERSONAL, games);
                a.platforms();
                element(&a.root, ".pair").remove_attribute("open").ok();
                element(&a.root, ".query")
                    .unchecked_into::<HtmlInputElement>()
                    .set_value("");
                element(&a.root, ".size")
                    .unchecked_into::<HtmlSelectElement>()
                    .set_value("0");
                a.source = 3;
                for n in 0..5 {
                    let _ = element(&a.root, &format!("[data-source='{n}']"))
                        .set_attribute("aria-pressed", if n == 3 { "true" } else { "false" });
                }
                a.search()
            });
            Ok(format!("发现 {len} 个游戏"))
        }
        Request::Install { id } => {
            let launch: Launch = serde_json::from_str(&body).map_err(|_| "安装返回无效")?;
            with(|a| {
                if let Some(game) = a.shelves[2].games.iter_mut().find(|g| g.game_id == id) {
                    game.installed = true;
                }
                a.search()
            });
            let apps = get(&window(), "SteamClient")
                .and_then(|c| get(&c, "Apps"))
                .map_err(|_| "文件已安装。Steam 接口不可用，请稍后点击注册到 Steam。")?;
            let result = call(
                &apps,
                "AddShortcut",
                &[
                    launch.title.into(),
                    launch.exe.into(),
                    launch.start.into(),
                    launch.options.clone().into(),
                ],
            )
            .map_err(|_| "文件已安装，Steam 未接收注册请求，请检查快捷方式。")?;
            let appid = JsFuture::from(Promise::resolve(&result))
                .await
                .map_err(|_| "文件已安装，Steam 注册失败，请先检查快捷方式。")?
                .as_f64()
                .unwrap_or_default() as i64 as u32;
            if !(0x80000000..0xffffffff).contains(&appid) {
                return Err("Steam 没有返回有效 ID，请检查快捷方式".into());
            }
            with(|a| {
                a.shortcuts.insert(id, appid);
                save("deckystore-rust-apps", &a.shortcuts);
                a.search()
            });
            let config_error = || {
                JsValue::from_str(
                    "快捷方式已创建，启动配置未完成。请检查 Steam 属性中的兼容工具和启动选项。",
                )
            };
            if !launch.tool.is_empty() {
                let result = call(
                    &apps,
                    "SpecifyCompatTool",
                    &[appid.into(), launch.tool.into()],
                )
                .map_err(|_| config_error())?;
                JsFuture::from(Promise::resolve(&result))
                    .await
                    .map_err(|_| config_error())?;
            }
            if !launch.options.is_empty() {
                let result = call(
                    &apps,
                    "SetShortcutLaunchOptions",
                    &[appid.into(), launch.options.into()],
                )
                .map_err(|_| config_error())?;
                JsFuture::from(Promise::resolve(&result))
                    .await
                    .map_err(|_| config_error())?;
            }
            let store = get(&window(), "appStore")?;
            if store.is_object() && get(&store, "GetAppOverviewByAppID")?.is_function() {
                for _ in 0..50 {
                    if call(&store, "GetAppOverviewByAppID", &[appid.into()])?.is_object() {
                        return Ok(format!("已注册到 Steam · {appid}"));
                    }
                    JsFuture::from(Promise::new(&mut |resolve, reject| {
                        if let Err(err) = window()
                            .set_timeout_with_callback_and_timeout_and_arguments_0(&resolve, 100)
                        {
                            let _ = reject.call1(&JsValue::NULL, &err);
                        }
                    }))
                    .await?;
                }
                return Ok(format!("Steam 已返回 {appid}，请在库中核对是否显示"));
            }
            Ok(format!("Steam 已返回快捷方式 ID {appid}"))
        }
    }
}
fn mount(root: Element, data: &[u8]) -> Result<()> {
    // Quick access hides by unmounting. Reattach the original view, preserving
    // filter state, scroll position and a single set of event listeners.
    let restored = APP.with_borrow(|a| a.as_ref().map(|app| (app.root.clone(), app.scroll)));
    if let Some((view, scroll)) = restored {
        root.append_child(&view)?;
        element(&view, ".list").set_scroll_top(scroll);
        return Ok(());
    }
    let view = root
        .owner_document()
        .ok_or("面板文档不可用")?
        .create_element("div")?;
    root.append_child(&view)?;
    let root = view;
    root.set_class_name("dsr");
    root.set_inner_html(HTML);
    let handler = Closure::<dyn FnMut(Event)>::new(|e| with(|app| app.event(e))).into_js_value();
    navigation::bind(&root)?;
    for ty in ["input", "change", "click"] {
        root.add_event_listener_with_callback(ty, handler.unchecked_ref())?;
    }
    element(&root, ".list").add_event_listener_with_callback("scroll", handler.unchecked_ref())?;
    APP.with_borrow_mut(|state| -> Result<()> {
        let [official, community]: [Shelf; 2] =
            bincode::deserialize_from(flate2::read::GzDecoder::new(data))
                .map_err(|_| "目录加载失败")?;
        *state = Some(App {
            root,
            shelves: vec![official, community, Shelf::new(PERSONAL, vec![])],
            groups: vec![],
            visible: 0,
            scroll: 0,
            source: 0,
            favorites: load("deckystore-rust-favs"),
            shortcuts: load("deckystore-rust-apps"),
            pending: false,
            token: String::new(),
        });
        Ok(())
    })?;
    with(|a| {
        a.platforms();
        a.search()
    });
    Ok(())
}
#[wasm_bindgen]
pub fn plugin(react: JsValue, data: Vec<u8>) -> Result<JsValue> {
    let config = Object::new();
    let props = Object::new();
    let callback = Closure::<dyn FnMut(JsValue)>::new(move |node: JsValue| {
        if let Some(root) = navigation::dom(node) {
            if let Err(err) = mount(root.clone(), &data) {
                root.set_text_content(Some("无法加载目录"));
                web_sys::console::error_1(&err)
            }
        }
    })
    .into_js_value();
    set(&props, "ref", &callback)?;
    set(
        &config,
        "content",
        &navigation::wrapper(
            &react,
            call(&react, "createElement", &["div".into(), props.into()])?,
        )?,
    )?;
    set(
        &config,
        "icon",
        &call(
            &react,
            "createElement",
            &["span".into(), JsValue::NULL, "◈".into()],
        )?,
    )?;
    set(&config, "name", &"DeckyStore Rust".into())?;
    let cleanup =
        Closure::<dyn FnMut()>::new(|| APP.with_borrow_mut(|a| *a = None)).into_js_value();
    set(&config, "onDismount", &cleanup)?;
    Ok(config.into())
}

#[cfg(all(feature = "browser-check", target_arch = "wasm32"))]
mod browser_check;
