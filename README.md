# DeckyStore Rust · 0.6.0-alpha.2

此分支将插件 UI、目录引擎、本地服务、安装逻辑和打包工具全部用 Rust 实现。UI 编译为 WebAssembly，Decky 要求的 dist/index.js 由 wasm-bindgen 和 Rust 打包器生成，负责加载 Wasm、传入目录数据并对接宿主的 React。插件不包含 Python、PyO3、Node 运行时或旧后端。宿主 Decky Loader 自身仍使用 Python。

**这是独立的架构测试版。** 与 0.5.0 有功能差距。请保留旧版和已有数据，使用独立目录测试。此版本没有迁移天翼、百度账号登录与直链下载、在线资源池、自动云存档、断点续传、模拟器管理、游戏搬盘与旧安装记录。官方与多网盘目录可以搜索和打开分享链接，一键安装只覆盖下方个人盘场景。

## 面板操作

支持 Decky 焦点组件时，方向键切换控件，A 选择或切换筛选值，X 跳到搜索。打开分享时优先调用 Steam 网页导航，若没有跳转，可展开分享地址。

## 安装和测试

1. 用 Decky Loader 开发者选项安装附件 `DeckyStore-Rust-0.6.0-alpha.2.zip`。面板名称为 DeckyStore Rust。可单独使用离线目录，无需本地服务。不要用 GitHub 自动生成的源码压缩包安装。
2. 打开官方分类，预期 7,041 条原始记录分为 5,798 组。搜索「ＦＩＮＡＬ」应有 76 组。向下滚动加载下一页，检查来源、分类、版本和收藏。全部来源会去重，两个目录的数量不会直接相加。
3. 测试个人盘时，在 SteamOS 桌面模式下载独立附件 `deckystore-host`，以日常用户身份启动。它只在运行期间监听 127.0.0.1:20164，不安装自启动服务。示例中的第一个目录需要已经存在，可以使用本地、NAS 或挂载后的个人云盘。第二个目录为独立的安装目录。请使用自己有权使用、来源可信的测试文件。

```bash
cd ~/Downloads
chmod +x deckystore-host
./deckystore-host "$HOME/Games/Library" "$HOME/Games/DeckyStore-Rust"
```

4. 如需安装 ROM，在命令末尾追加平台和模拟器可执行文件路径，例如 `gba=/实际路径/mGBA`。模拟器必须能接收 ROM 路径作为参数。保持程序运行，在插件「连接本地 / 已挂载云盘」里输入终端显示的 32 位配对码。配对码随服务重启而变化，不要分享。切换桌面和游戏模式可能结束终端进程，可先在桌面模式的 Steam 大屏界面测试。
5. 点「扫描游戏」，再点「一键安装」。支持单文件 ROM、含单个 EXE 的 PC ZIP，以及放在对应平台目录中的单 ROM ZIP。暂不处理 7z、RAR、多 EXE 和复杂多盘安装。安装先写入临时目录，通过检查后再发布。Steam 快捷方式通过运行中的 SteamClient 注册。若返回了 ID 但游戏没显示，先到 Steam 库核对，避免重复导入。
6. 若连接失败，检查服务是否仍在运行、配对码是否对应本次启动，以及 Steam 浏览器是否允许本地网络连接。无需关闭浏览器安全检查。按 Ctrl+C 停止服务。在 Decky 中卸载该独立插件即可退出测试，已安装游戏和 Steam 快捷方式需自行保留或单独移除。

## 项目结构

| Rust crate | 职责 |
| --- | --- |
| library | Unicode 搜索、目录分组、分类、版本排序、容量与文件识别 |
| ui | WebAssembly 面板、自动分页、收藏、配对、Steam 热注册 |
| host | Linux 本地服务，按本次扫描的 ID 处理游戏文件 |
| pack | 校验数据源、生成搜索索引、打包 Wasm 和宿主接口 |

## 构建

在 Linux x86-64 使用稳定版 Rust，并安装与 Cargo.lock 匹配的 wasm-bindgen CLI。打包器仅从校验过的上游 0.6 归档读取四份 CSV，无需安装 Python 或 npm。

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.105 --locked
mkdir -p .cache
curl -fL https://github.com/panyiwei-home/Freedeck/releases/download/0.6/freedeck.v.0.6.zip -o .cache/0.6.zip
cargo test --release --workspace --locked
cargo build --release --locked -p ui --target wasm32-unknown-unknown
cargo build --release --locked -p pack -p host
target/release/pack
```

输出位于 release 目录。也可通过环境变量 DECKYSTORE_CATALOG_ZIP 指定本地归档路径。许可证见 LICENSE 和 THIRD_PARTY.txt。

## 验证边界

开发环境使用 Chromium、React 与模拟 SteamClient 测试插件挂载、搜索、自动翻页、收藏、配对、复制和快捷方式调用。测试浏览器已授予本地网络权限。尚未在 Steam Deck 真机、真实 Steam 客户端或云盘账号上验证。若宿主不允许 WebAssembly 或本地回环访问，插件加载或个人盘连接可能受限。

### 跨窗口回归检查

`crates/ui/src/browser_check.rs` 在 310 像素宽的 iframe 中创建目录，检查输入、分页、按键与再次挂载。测试功能默认关闭。用以下命令构建后，在临时本地站点使用普通脚本加载 target/check/ui.js，在空白页面的控制台运行 `await wasm_bindgen(); wasm_bindgen.check_panel()`。若检查失败会抛出异常。

```bash
cargo build --locked --release --target wasm32-unknown-unknown -p ui --features browser-check
wasm-bindgen --target no-modules --out-dir target/check target/wasm32-unknown-unknown/release/ui.wasm
```

正式打包前重新构建默认功能的 ui，不启用 browser-check。
