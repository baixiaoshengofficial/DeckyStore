# DeckyStore 0.3.1

面向 Steam Deck 和 SteamOS x86-64 的 Decky Loader 插件。这是基于 [NewFreedeck 0.3](https://github.com/panyiwei-home/Freedeck/releases/tag/N03) 与 [Freedeck 0.6](https://github.com/panyiwei-home/Freedeck/releases/tag/0.6) 发布附件的整合测试版。原项目目录保持不变。

## 安装和迁移

1. 备份 `~/.local/share/NewFreedeck/`、`~/.local/share/Freedeck/`、游戏存档和 Steam 的 `shortcuts.vdf`。首次启动可能迁移旧记录与快捷方式。
2. 停用原插件，避免两个进程同时写入记录、注册菜单或争用本机端口 20064 和 20065。
3. 在 Decky Loader 的开发者选项中安装 [DeckyStore-0.3.1.zip](https://github.com/baixiaoshengofficial/DeckyStore/releases/download/deckystore-v0.3.1/DeckyStore-0.3.1.zip)，重载插件。源码包用于开发。
4. 打开「首页 → 游戏库」。天翼下载沿用 0.3 的登录和目录。「多网盘」管理 0.6 的网盘会话、任务、安装记录和云存档。百度授权入口在「网盘授权与云存档」，如无可用配置，先保存自己的 OpenAPI 应用信息。
5. 在「已安装」核对记录。两个来源按安装路径去重。多网盘记录保留来源标记，卸载请求交给对应的管理模块。请先用可恢复的测试游戏验证云存档。

插件默认使用普通用户权限。关屏下载、自动休眠和部分系统操作可能受设备权限影响。沿用原作者的研发测试用途说明，请只使用有权访问的账号和资源。

## 0.3.1 真机测试重点

- 进入「诊断」，核对下载缓存与安装目录、剩余容量和共用空间提示。外置盘路径位于 `/run/media/` 下时，主队列会检查挂载状态。
- 主库与个人云盘在下载前按已知大小检查空间。裸 ROM 计入复制所需空间，压缩包依赖目录提供的安装大小。检查不会预留磁盘空间，并发任务可能改变可用容量。
- 连续点击安装或多个任务使用同名下载文件时，检查队列中只出现一次。分卷任务取消失败后可再次取消，剩余分卷不会单独触发安装。

## 基础功能

[安装、回退与实机检查清单](TEST-0.3.1.md)

- 新增「诊断」，展示安装盘可用空间、目录数量、运行组件状态和已恢复的主库任务数。
- 主库使用独立的任务记录、临时安装目录和校验流程。升级前请让旧版任务完成。自动清理仅允许处理已成功安装的归档。解压失败和导入失败可以分别重试。
- 统一使用已设置的安装目录。个人盘可以停止扫描，扫描失败时保留同一会话上一次成功的结果。搜索支持标题优先、分类别名和分页结果复用。
- 主库 PC 自动云存档首次使用默认关闭，沿用已有设置。冲突在首页处理，恢复前先校验全部文件并备份会被替换的本地存档。主库天翼接口启用证书校验。
- 新模块包括 `task_journal.py`、`install_storage.py`、`save_safety.py`、`search_library.py` 以及 `src/DevicePanel.tsx`。多网盘兼容模块仍独立运行。

## 使用说明

- 在 PC、模拟器平台、搜索、社区和个人网盘列表中接近底部时自动追加结果。仍可手动加载。旧版多网盘网格也支持自动翻页。
- 「整库搜索」覆盖主目录、多网盘目录、当前会话已扫描的个人目录和在线社区。支持中英文标题、文件名、平台和多个关键词。先筛选再分页，同款主库版本合并，卡片显示平台、来源及可用分类。社区独立加载，失败时可重试。
- 「社区资源」即原资源池，读取腾讯文档的社区投稿。列表可以直接查看，点赞、投稿进入原页面。缓存过期时会提示刷新。能读取目录仅表明文档可访问，各分享的有效性与网盘权限需分别核对。
- 「我的云盘」支持首页登录的天翼和多网盘设置中的百度 OpenAPI。选择网盘，输入实际目录（默认 `/Games`），点击「扫描游戏」。只读递归扫描，每次最多 500 个目录。更换账号或重载插件后请重新扫描。两盘的扫描结果可同时检索，卡片标明网盘。
- 推荐路径为 `/Games/PC/示例.zip`、`/Games/PS2/示例.iso`、`/Games/Switch/示例.nsp`。支持单个 ZIP、7z、RAR 和可识别的单文件 ROM。未标平台的压缩包按 PC 处理，ISO 等有歧义的文件请放进平台子目录。暂不支持个人盘分卷、多文件光盘、带自定义密码的压缩包和散装游戏文件夹。
- 选中个人盘卡片按 A 即开始下载、解压和导入。只安装自己信任的文件。安装目录以个人条目 ID 隔离，已存在时停止，避免覆盖。运行模拟器游戏前需要配置相应模拟器。
- 新装游戏使用 SteamClient 在运行中的 Steam 里注册快捷方式。多网盘导入等待前端返回真实 AppID，未确认时报告错误。失败后请先核对 Steam 库，避免重复导入。封面和已安装标签可能稍后更新。此功能针对新装游戏，插件升级、卸载和部分修复操作仍沿用旧流程。

## 模块和迁移范围

| 功能 | 入口与实现 |
|---|---|
| 主面板、搜索、收藏、模拟器 | `src/HomePanel.tsx`、`src/LibraryPage.tsx`、`src/EmuManagerPage.tsx` |
| 百度、天翼、资源池浏览、投稿和点赞 | `src/classic.tsx` 与 `py_modules/classic/`。主库遇到百度或 CTFile 分享时调用多网盘安装计划 |
| 云存档与历史 | 保留 0.3 的天翼自动同步和冲突处理，0.6 的百度备份、恢复和游玩记录使用多网盘页面 |
| 关屏下载、运行库修复、Steam 菜单、模拟器包与 CRT | 延续 0.6 的页面和任务流程，补上街机模拟器下载接口 |
| 统一已安装视图 | `py_modules/library_index.py` 读取旧记录，保留独立配置和任务数据库 |
| 目录与下载 | `py_modules/catalog_source.py` 从缓存和随包 CSV 恢复，合并并发刷新。主下载链路由 Python 管理 aria2，Rust 提供解压、目录与 Steam 相关接口 |
| 插件更新 | `py_modules/classic/updates.py` 校验版本、包名、SHA-256、文件路径和必要文件，保留上一版备份 |

兼容层使用 `classic_` 前缀区分同名 RPC，在第一次调用时启动旧服务。0.6 的前端和业务服务仍有较大的源文件。此次重写集中在入口、生命周期、跨版本调度、搜索、下载控制、更新和构建流程。两套存档历史、下载队列与登录凭证各自独立。

## 构建和验证

在本目录中使用 Linux x86-64、Node.js 22 或 24、Python 3.11+ 和稳定版 Rust 工具链。

```bash
npm ci
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements-dev.txt
npm test
npm run test:rust
npm run package
```

`npm run package` 会校验两份上游 ZIP 的 SHA-256，提取运行工具、离线目录、网页和存档清单，执行 TypeScript 检查、Rollup 编译、模拟 Decky 路由测试、Rust 编译与 ZIP 完整性检查。安装包包含兼容模块使用的 Node.js、aria2、7zz、PS3 ISO 工具及随附许可。调试缓存、依赖目录和源码映射不会进入安装包。

首次构建需要连接 GitHub。离线构建可通过 `DECKYSTORE_CACHE` 指向含有 `0.6.zip` 和 `N03.zip` 的缓存目录。对应文件名与校验值见 `tools/package.py`。生成资源后可使用 `npm run build` 单独重建界面。

### 离线运行测试

使用普通用户和空的临时 HOME，停用占用端口的插件。测试脚本使用模拟的 Decky 主机，在本机提供临时 ZIP，实际执行 aria2 下载、7zz 解压和文件比对。

```bash
work=$(mktemp -d)
unzip -q release/DeckyStore.zip -d "$work"
mkdir "$work/home"
script="$PWD/tools/smoke.py"
(cd "$work/DeckyStore" && HOME="$work/home" python3 "$script")
```

### 可选配置

| 环境变量 | 用途 |
|---|---|
| `DECKYSTORE_CATALOG_URL` | HTTPS 目录根地址。默认为原项目域名下的 freedeck-catalog，设为空字符串可仅用本地目录 |
| `DECKYSTORE_UPDATE_URL` | 直接返回更新清单的 HTTPS 地址，默认未启用。安装包地址也需直接返回文件 |
| `DECKYSTORE_SGDB_DEFAULT_API_KEY` | SteamGridDB 封面服务密钥 |
| `DECKYSTORE_BAIDU_SECRET` | 对应上游默认百度应用的授权配置。自有应用可在界面设置 |
| `DECKYSTORE_BAIDU_ALIST_DEFAULT_APP_SECRET` | 可选的 AList 授权配置 |

更新清单包含 `name`、`version`、`url` 和 `sha256`。名称固定为 `DeckyStore`，版本使用三段数字。只应使用可信的发布服务。更新需要插件父目录的写入权限，缺少权限时请通过 Decky 安装本地 ZIP。

## 验证边界

开发环境已验证类型、前端挂载和卸载、Python 与 Rust 测试、两个目录的离线读取和本地下载解压。仍需在 Steam Deck 上验证真实账号授权、远端资源池、存档跨设备恢复、模拟器启动、手柄导航和系统休眠。打包成功不代表外部服务一直可用。
