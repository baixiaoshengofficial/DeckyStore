pub mod catalog;
pub mod rom;
use catalog::*;
use serde::{Deserialize, Serialize};

pub const OFFICIAL: &str = "官方";
pub const COMMUNITY: &str = "多网盘";
pub const PERSONAL: &str = "我的云盘";
#[derive(Default, Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct Game {
    pub game_id: String,
    pub title: String,
    pub title_zh: String,
    pub title_en: String,
    pub platform: String,
    pub categories: String,
    pub category_parent: String,
    pub down_url: String,
    pub pwd: String,
    pub file_name: String,
    pub version: String,
    pub size_bytes: String,
    pub filesize_z: String,
    pub size_text: String,
    pub server: String,
    pub installed: bool,
}
impl Game {
    pub fn key(&self, origin: &str) -> String {
        format!(
            "{origin}/{}/{}:{}",
            self.platform, self.game_id, self.file_name
        )
    }
    pub fn row(&self, origin: &str) -> Row {
        let platform = platform(if self.platform.is_empty() {
            "pc"
        } else {
            &self.platform
        });
        let genre = genre(&self.categories).to_owned();
        let size = [&self.size_bytes, &self.filesize_z, &self.size_text]
            .into_iter()
            .map(|s| bytes(s))
            .find(|n| *n > 0)
            .unwrap_or_default();
        let group = [&self.title_zh, &self.title_en, &self.title]
            .into_iter()
            .find(|x| !x.trim().is_empty())
            .map(|x| title_key(x))
            .unwrap_or_default();
        let text = normalized(
            &[
                self.title.as_str(),
                &self.title_zh,
                &self.title_en,
                &self.file_name,
                &self.version,
                &self.category_parent,
                &self.categories,
                &self.platform,
                &self.game_id,
                &self.server,
                &platform,
                &genre,
                origin,
            ]
            .join("\0"),
        );
        Row {
            platform,
            genre,
            id: self.game_id.clone(),
            url: self.down_url.clone(),
            file: self.file_name.clone(),
            group,
            names: [
                normalized(&self.title),
                normalized(&self.title_zh),
                normalized(&self.title_en),
            ],
            text,
            order: Order::new(
                &self.title,
                &self.version,
                self.size_bytes.parse().unwrap_or_default(),
            ),
            size,
        }
    }
}
#[derive(Serialize, Deserialize)]
pub struct Shelf {
    pub origin: String,
    pub games: Vec<Game>,
    pub rows: Vec<Row>,
}
impl Shelf {
    pub fn new(origin: &str, games: Vec<Game>) -> Self {
        let rows = games.iter().map(|g| g.row(origin)).collect();
        Self {
            origin: origin.into(),
            games,
            rows,
        }
    }
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Launch {
    pub title: String,
    pub exe: String,
    pub start: String,
    pub options: String,
    pub tool: String,
}
#[derive(Serialize, Deserialize, Debug)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
pub enum Request {
    Scan,
    Install { id: String },
}
#[test]
fn matching_keeps_category_and_source() {
    let s = Shelf::new(
        PERSONAL,
        vec![Game {
            title: "Ｄｅｍｏ-2".into(),
            categories: "动作".into(),
            ..Game::default()
        }],
    );
    let q = Query {
        query: "demo2 动作 云盘",
        platform: "all",
        genre: "",
        limit: 0,
        dedup: true,
    };
    assert_eq!(q.run(&[(PERSONAL, &s.rows)]).len(), 1);
}
