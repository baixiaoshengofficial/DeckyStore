//! Optional, unprivileged bridge for local and mounted game libraries.
use library::{rom::identify, Game, Launch, Request};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    env,
    fs::{self, File},
    io::{self, Read, Write},
    os::unix::fs::PermissionsExt,
    path::{Path, PathBuf},
};
use tiny_http::{Header, Method, Response, Server};
type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;
const ADDR: &str = "127.0.0.1:20164";
const LIMIT: u64 = 128 * 1024 * 1024 * 1024;

struct Store {
    source: PathBuf,
    dest: PathBuf,
    emulators: BTreeMap<String, PathBuf>,
    index: BTreeMap<String, (Game, PathBuf)>,
}
fn scan_files(root: &Path) -> Result<Vec<PathBuf>> {
    let mut files = vec![];
    let mut pending = vec![root.to_owned()];
    let mut visited = 0;
    while let Some(dir) = pending.pop() {
        for entry in fs::read_dir(dir)? {
            visited += 1;
            if visited > 100000 {
                return Err("目录超过 10 万项，请选择较小的目录".into());
            }
            let entry = entry?;
            if entry.file_name().to_string_lossy().starts_with('.') {
                continue;
            }
            let kind = entry.file_type()?;
            if kind.is_dir() {
                pending.push(entry.path())
            } else if kind.is_file() {
                files.push(entry.path())
            }
        }
    }
    files.sort_unstable();
    Ok(files)
}
fn unpack(file: File, out: &Path) -> Result<()> {
    let mut archive = zip::ZipArchive::new(file)?;
    if archive.len() > 50000 {
        return Err("压缩包文件过多".into());
    }
    let mut left = LIMIT;
    for i in 0..archive.len() {
        let mut item = archive.by_index(i)?;
        if item.is_symlink() || item.size() > left {
            return Err("压缩包包含链接或超出大小限制".into());
        }
        let rel = item.enclosed_name().ok_or("压缩包路径越界")?;
        if rel
            .components()
            .any(|c| !matches!(c, std::path::Component::Normal(_)))
        {
            return Err("压缩包路径无效".into());
        }
        let path = out.join(rel);
        if item.is_dir() {
            fs::create_dir_all(&path)?;
            continue;
        }
        fs::create_dir_all(path.parent().ok_or("路径无效")?)?;
        let mut writer = File::create_new(path)?;
        let n = io::copy(&mut item.by_ref().take(left + 1), &mut writer)?;
        if n != item.size() || n > left {
            return Err("解压文件大小不符".into());
        }
        writer.sync_all()?;
        left -= n;
    }
    Ok(())
}
fn quote(path: &Path) -> Result<String> {
    let path = path.to_str().ok_or("路径编码不可用")?;
    if path
        .chars()
        .any(|c| c.is_control() || "\\\"$`%".contains(c))
    {
        return Err("路径包含不支持的字符".into());
    }
    Ok(format!("\"{path}\""))
}
impl Store {
    fn scan(&mut self) -> Result<Vec<Game>> {
        let mut index = BTreeMap::new();
        let mut games = vec![];
        for path in scan_files(&self.source)? {
            let Some(name) = path.to_str() else { continue };
            let Some((platform, title)) = identify(name) else {
                continue;
            };
            if name.to_ascii_lowercase().ends_with(".rar")
                || name.to_ascii_lowercase().ends_with(".7z")
            {
                continue;
            }
            let md = path.metadata()?;
            let id = format!(
                "{:x}",
                Sha256::digest(format!("{}\0{}\0{:?}", name, md.len(), md.modified()?))
            );
            let game = Game {
                title,
                platform,
                game_id: id.clone(),
                file_name: path.file_name().unwrap().to_string_lossy().into(),
                categories: path
                    .parent()
                    .and_then(Path::file_name)
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into(),
                size_bytes: md.len().to_string(),
                installed: self.dest.join(&id).is_dir(),
                ..Game::default()
            };
            games.push(game.clone());
            index.insert(id, (game, path));
        }
        self.index = index;
        Ok(games)
    }
    fn launch(&self, game: &Game, root: &Path) -> Result<Launch> {
        let pc = game.platform == "pc";
        let mut choices = scan_files(root)?
            .into_iter()
            .filter(|p| {
                if pc {
                    p.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe"))
                } else {
                    identify(p.to_str().unwrap_or_default())
                        .is_some_and(|(plat, _)| plat == game.platform)
                }
            })
            .collect::<Vec<_>>();
        if choices.len() != 1 {
            return Err("未找到唯一启动文件，未注册快捷方式".into());
        }
        let path = choices.remove(0);
        let (exe, options, tool) = if pc {
            (quote(&path)?, String::new(), "proton_experimental".into())
        } else {
            (
                quote(
                    self.emulators
                        .get(&game.platform)
                        .ok_or("请先在本地服务配置对应模拟器")?,
                )?,
                quote(&path)?,
                String::new(),
            )
        };
        Ok(Launch {
            title: game.title.clone(),
            exe,
            start: quote(path.parent().unwrap())?,
            options,
            tool,
        })
    }
    fn install(&self, id: &str) -> Result<Launch> {
        let (game, path) = self.index.get(id).ok_or("请重新扫描")?;
        let dest = self.dest.join(id);
        if dest.exists() {
            if dest.is_symlink() || !dest.is_dir() {
                return Err("安装路径冲突".into());
            }
            return self.launch(game, &dest);
        }
        if path.canonicalize()? != *path || !path.starts_with(&self.source) || !path.is_file() {
            return Err("源文件路径已变化".into());
        }
        let file = File::open(path)?;
        let md = file.metadata()?;
        if format!(
            "{:x}",
            Sha256::digest(format!(
                "{}\0{}\0{:?}",
                path.display(),
                md.len(),
                md.modified()?
            ))
        ) != id
        {
            return Err("文件已变化，请重新扫描".into());
        }
        let stage = tempfile::Builder::new()
            .prefix(".install-")
            .tempdir_in(&self.dest)?;
        if path
            .extension()
            .is_some_and(|x| x.eq_ignore_ascii_case("zip"))
        {
            unpack(file, stage.path())?
        } else {
            let mut target = File::create_new(stage.path().join(path.file_name().unwrap()))?;
            let mut sha = Sha256::new();
            let mut input = file;
            let mut buffer = vec![0; 1024 * 1024];
            loop {
                let n = input.read(&mut buffer)?;
                if n == 0 {
                    break;
                }
                target.write_all(&buffer[..n])?;
                sha.update(&buffer[..n]);
            }
            target.sync_all()?;
            let mut check = Sha256::new();
            io::copy(
                &mut File::open(stage.path().join(path.file_name().unwrap()))?,
                &mut check,
            )?;
            if target.metadata()?.len() != md.len() || check.finalize() != sha.finalize() {
                return Err("复制校验失败".into());
            }
        }
        self.launch(game, stage.path())?;
        fs::rename(stage.path(), &dest)?;
        self.launch(game, &dest)
    }
    fn dispatch(&mut self, req: Request) -> Result<String> {
        Ok(match req {
            Request::Scan => serde_json::to_string(&self.scan()?)?,
            Request::Install { id } => serde_json::to_string(&self.install(&id)?)?,
        })
    }
}
fn header(req: &tiny_http::Request, name: &'static str) -> String {
    req.headers()
        .iter()
        .find(|h| h.field.equiv(name))
        .map(|h| h.value.as_str().to_string())
        .unwrap_or_default()
}
fn serve(mut store: Store) -> Result<()> {
    let server = Server::http(ADDR)?;
    let mut key = [0u8; 16];
    File::open("/dev/urandom")?.read_exact(&mut key)?;
    let token = key.iter().map(|b| format!("{b:02x}")).collect::<String>();
    println!("配对码 {token}");
    for mut req in server.incoming_requests() {
        let origin = header(&req, "Origin");
        if header(&req, "Host") != ADDR
            || req.url() != "/library"
            || !matches!(
                origin.as_str(),
                "https://steamloopback.host"
                    | "https://steamloopback.host:443"
                    | "http://127.0.0.1:20164"
                    | ""
            )
        {
            let _ = req.respond(Response::empty(403));
            continue;
        }
        let (code, body) = if req.method() == &Method::Options {
            (204, String::new())
        } else if req.method() != &Method::Post
            || header(&req, "Authorization") != format!("Bearer {token}")
        {
            (403, "配对码无效".into())
        } else {
            let mut bytes = vec![];
            let result = (|| -> Result<String> {
                req.as_reader().take(4097).read_to_end(&mut bytes)?;
                if bytes.len() > 4096 {
                    return Err("请求过大".into());
                }
                store.dispatch(serde_json::from_slice(&bytes)?)
            })();
            match result {
                Ok(data) => (200, data),
                Err(e) => (400, e.to_string()),
            }
        };
        let mut response = Response::from_string(body).with_status_code(code);
        for (name, value) in [
            ("Access-Control-Allow-Origin", origin.as_str()),
            ("Access-Control-Allow-Methods", "POST"),
            (
                "Access-Control-Allow-Headers",
                "Authorization, Content-Type",
            ),
            ("Access-Control-Allow-Private-Network", "true"),
            ("Cache-Control", "no-store"),
        ] {
            if !value.is_empty() {
                response.add_header(Header::from_bytes(name, value).unwrap())
            }
        }
        let _ = req.respond(response);
    }
    Ok(())
}
fn main() -> Result<()> {
    let mut args = env::args().skip(1);
    let source = PathBuf::from(
        args.next()
            .ok_or("用法 deckystore-host <个人游戏目录> <安装目录> [gba=/模拟器路径 ...]")?,
    )
    .canonicalize()?;
    let dest = PathBuf::from(args.next().ok_or("缺少安装目录")?);
    if !source.is_dir() || source.parent().is_none() {
        return Err("请选择具体游戏目录".into());
    }
    if !dest.exists() {
        fs::create_dir_all(&dest)?;
        fs::set_permissions(&dest, fs::Permissions::from_mode(0o700))?;
    }
    let dest = dest.canonicalize()?;
    if dest.starts_with(&source) || source.starts_with(&dest) {
        return Err("源目录与目标目录不能重叠".into());
    }
    let mut emulators = BTreeMap::new();
    for arg in args {
        let (key, path) = arg.split_once('=').ok_or("模拟器格式为 gba=/路径")?;
        let path = Path::new(path).canonicalize()?;
        if !path.is_file() || path.metadata()?.permissions().mode() & 0o111 == 0 {
            return Err("模拟器不可执行".into());
        }
        emulators.insert(key.to_string(), path);
    }
    serve(Store {
        source,
        dest,
        emulators,
        index: BTreeMap::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture() -> (tempfile::TempDir, Store) {
        let tmp = tempfile::tempdir().unwrap();
        let source = tmp.path().join("library");
        let dest = tmp.path().join("games");
        fs::create_dir(&source).unwrap();
        fs::create_dir(&dest).unwrap();
        (
            tmp,
            Store {
                source,
                dest,
                index: BTreeMap::new(),
                emulators: BTreeMap::from([("gba".into(), PathBuf::from("/bin/true"))]),
            },
        )
    }
    fn zip_at(path: &Path, names: &[&str]) {
        let mut zip = zip::ZipWriter::new(File::create_new(path).unwrap());
        for name in names {
            zip.start_file(*name, zip::write::SimpleFileOptions::default())
                .unwrap();
            zip.write_all(b"fixture").unwrap();
        }
        zip.finish().unwrap();
    }
    #[test]
    fn scan_skips_symlinks_and_hidden_files() {
        let (_tmp, mut store) = fixture();
        fs::write(store.source.join(".hidden.gba"), b"x").unwrap();
        std::os::unix::fs::symlink("/dev/null", store.source.join("link.gba")).unwrap();
        assert!(store.scan().unwrap().is_empty());
    }
    #[test]
    fn rom_is_verified_and_idempotent() {
        let (_tmp, mut store) = fixture();
        fs::write(store.source.join("测试.gba"), b"abc").unwrap();
        let game = store.scan().unwrap().remove(0);
        let launch = store.install(&game.game_id).unwrap();
        assert_eq!(launch.exe, "\"/bin/true\"");
        assert!(launch.options.ends_with("测试.gba\""));
        assert_eq!(
            store.install(&game.game_id).unwrap().options,
            launch.options
        );
        assert!(store.scan().unwrap()[0].installed);
        assert_eq!(
            fs::read(store.dest.join(game.game_id).join("测试.gba")).unwrap(),
            b"abc"
        );
    }
    #[test]
    fn changed_source_requires_rescan() {
        let (_tmp, mut store) = fixture();
        let p = store.source.join("test.gba");
        fs::write(&p, b"abc").unwrap();
        let game = store.scan().unwrap().remove(0);
        fs::write(&p, b"changed").unwrap();
        assert!(store.install(&game.game_id).is_err());
        assert!(store.install("../unknown").is_err());
    }
    #[test]
    fn zip_only_publishes_one_launch_target() {
        let (_tmp, mut store) = fixture();
        zip_at(
            &store.source.join("Test.zip"),
            &["bin/Test.exe", "assets/file"],
        );
        let game = store.scan().unwrap().remove(0);
        let launch = store.install(&game.game_id).unwrap();
        assert!(launch.exe.ends_with("bin/Test.exe\""));
        assert_eq!(launch.tool, "proton_experimental");
    }
    #[test]
    fn no_partial_installs() {
        for names in [
            vec!["../bad.exe"],
            vec!["a.exe", "b.exe"],
            vec!["a.txt"],
            vec!["/abs.exe"],
        ] {
            let (tmp, mut store) = fixture();
            zip_at(&store.source.join("game.zip"), &names);
            let game = store.scan().unwrap().remove(0);
            assert!(store.install(&game.game_id).is_err());
            assert_eq!(fs::read_dir(&store.dest).unwrap().count(), 0);
            assert!(!tmp.path().join("bad.exe").exists());
        }
    }
    #[test]
    fn rpc_only_accepts_catalog_ids() {
        assert!(serde_json::from_str::<Request>(
            r#"{"action":"install","id":"G","exe":"anything"}"#
        )
        .is_err());
    }
}
