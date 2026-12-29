use base64::{engine::general_purpose::STANDARD, Engine};
use library::{catalog::Query, Game, Shelf, COMMUNITY, OFFICIAL};
use sha2::{Digest, Sha256};
use std::{
    env,
    fs::{self, File},
    io::{Read, Write},
    path::Path,
    process::Command,
};
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
fn data() -> Result<Vec<u8>> {
    let path = env::var("DECKYSTORE_CATALOG_ZIP").unwrap_or_else(|_| ".cache/0.6.zip".into());
    let raw = fs::read(path)?;
    if format!("{:x}", Sha256::digest(&raw))
        != "04329d07761c42cc481e97ddd4fc180fa51eb1d0388761424a8c90a18a822c62"
    {
        return Err("unexpected catalog archive".into());
    }
    let mut zip = ZipArchive::new(std::io::Cursor::new(raw))?;
    let mut shelves = [vec![], vec![]];
    for (name, platform, index) in [
        ("freedeck_catalog", "pc", 0),
        ("gamebox_all_links_20260221_234730", "pc", 1),
        ("gba_catalog", "gba", 1),
        ("ps1_catalog", "ps1", 1),
    ] {
        let mut file = zip.by_name(&format!(
            "freedeck-plugin/defaults/tianyi_catalog/{name}.csv"
        ))?;
        let mut bytes = Vec::new();
        file.read_to_end(&mut bytes)?;
        for record in csv::Reader::from_reader(&bytes[..]).deserialize::<Game>() {
            let mut g = record?;
            if g.title.is_empty() || !g.down_url.starts_with("https://") {
                continue;
            }
            if g.platform.is_empty() {
                g.platform = platform.into()
            }
            shelves[index].push(g)
        }
    }
    let main = Shelf::new(OFFICIAL, std::mem::take(&mut shelves[0]));
    let count = Query {
        query: "",
        genre: "",
        platform: "",
        limit: 0,
        dedup: true,
    }
    .run(&[(OFFICIAL, &main.rows)])
    .len();
    println!(
        "official {}, grouped {count}, community {}",
        main.games.len(),
        shelves[1].len()
    );
    let mut writer = flate2::write::GzEncoder::new(vec![], flate2::Compression::best());
    bincode::serialize_into(
        &mut writer,
        &[main, Shelf::new(COMMUNITY, std::mem::take(&mut shelves[1]))],
    )?;
    Ok(writer.finish()?)
}
fn main() -> Result<()> {
    let raw = data()?;
    let output = Path::new("release");
    fs::create_dir_all(output)?;
    if !Command::new("wasm-bindgen")
        .args([
            "--target",
            "web",
            "--no-typescript",
            "--out-dir",
            "target/web",
            "target/wasm32-unknown-unknown/release/ui.wasm",
        ])
        .status()?
        .success()
    {
        return Err("wasm-bindgen failed".into());
    }
    let wasm = fs::read("target/web/ui_bg.wasm")?;
    let mut js = fs::read_to_string("target/web/ui.js")?.replace("export default __wbg_init;", "");
    // Only the Decky ESM entry and byte decoding live outside WebAssembly.
    js.push_str(&format!(
        r#"
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
initSync({{module:decode("{}")}});
export default ()=>plugin(SP_REACT,decode("{}"));
"#,
        STANDARD.encode(wasm),
        STANDARD.encode(raw)
    ));
    let mut zip = ZipWriter::new(File::create(
        output.join("DeckyStore-Rust-0.6.0-alpha.1.zip"),
    )?);
    for (path, bytes) in [
        ("plugin.json", fs::read("plugin.json")?),
        ("package.json", fs::read("package.json")?),
        ("dist/index.js", js.into_bytes()),
        ("LICENSE", fs::read("LICENSE")?),
        ("THIRD_PARTY.txt", fs::read("THIRD_PARTY.txt")?),
    ] {
        zip.start_file(
            format!("DeckyStoreRust/{path}"),
            SimpleFileOptions::default().unix_permissions(0o644),
        )?;
        zip.write_all(&bytes)?;
    }
    zip.finish()?;
    fs::copy("target/release/host", output.join("deckystore-host"))?;
    Ok(())
}
