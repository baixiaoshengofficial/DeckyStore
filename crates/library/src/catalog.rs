//! Search and version selection. No host calls are made while filtering an index.
use regex::Regex;
use std::cmp::Reverse;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;
use unicode_casefold::UnicodeCaseFold;
use unicode_normalization::UnicodeNormalization;

macro_rules! pattern {
    ($name:ident,$pattern:literal) => {
        static $name: LazyLock<Regex> = LazyLock::new(|| Regex::new($pattern).unwrap());
    };
}
pattern!(NON_WORD, r"[^A-Za-z0-9]+");
pattern!(
    EDITION,
    r"\b(digital\s+deluxe|deluxe|gold|ultimate|complete|definitive|collector|premium)\s+edition\b"
);
pattern!(EDITION_SUFFIX, r"\s+edition\b");
pattern!(BRACKETS, r"(?:\s*[（(【\[].*?[）)】\]])+$");
pattern!(
    CN_EDITION,
    r"(数字豪华版|豪华版|黄金版|终极版|完整版|完全版|决定版|年度版|传奇版|典藏版|加强版)\s*$"
);
pattern!(VERSION, r"[0-9]+(?:[._-][0-9]+)*");
pattern!(
    PREMIUM,
    r"(?i)豪华|deluxe|gold|ultimate|complete|collector|premium|definitive|传奇|典藏|年度|加强"
);
pattern!(
    DISC,
    r"(?i)(?:disc|disk|cd|dvd|umd)[\s._-]*([0-9]+)|([abcd一二三四])盘"
);
pattern!(SIZE, r"(?i)^([0-9]+(?:\.[0-9]+)?)\s*([kmgtp]?)(?:i?b)?$");

pub fn normalized(text: &str) -> String {
    text.nfkc()
        .case_fold()
        .filter(|c| !c.is_whitespace() && !"-_·:‐–—".contains(*c))
        .collect()
}

pub fn platform(value: &str) -> String {
    let key = value.trim().to_lowercase();
    match key.as_str() {
        "ns" => "switch",
        "nes" | "famicom" => "fc",
        "snes" => "sfc",
        "megadrive" | "genesis" => "md",
        "gameboy" => "gb",
        "gameboyadvance" => "gba",
        "nintendods" => "nds",
        "psx" | "playstation" => "ps1",
        "playstation2" => "ps2",
        "playstation3" => "ps3",
        "playstationportable" => "psp",
        _ => return key,
    }
    .into()
}

pub fn genre(value: &str) -> &str {
    match value {
        "射击游戏" => "枪战射击",
        "格斗游戏" => "格斗清版",
        other => other,
    }
}

pub fn title_key(raw: &str) -> String {
    let title = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut parts = title
        .split(['/', '|', '｜'])
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let en = parts
        .clone()
        .rfind(|s| s.bytes().any(|b| b.is_ascii_alphabetic()))
        .unwrap_or("");
    if en.chars().count() > 6 {
        let cleaned = NON_WORD.replace_all(en, " ").trim().to_lowercase();
        let short = EDITION.replace_all(&cleaned, "");
        return EDITION_SUFFIX
            .replace_all(&short, "")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
    }
    let base = BRACKETS.replace(parts.next().unwrap_or(&title), "");
    CN_EDITION.replace(base.trim(), "").trim().to_lowercase()
}

pub fn disc(text: &str) -> Option<u32> {
    let captures = DISC.captures(text)?;
    if let Some(n) = captures.get(1) {
        return n.as_str().parse().ok();
    }
    match captures.get(2)?.as_str().to_ascii_lowercase().as_str() {
        "a" | "一" => Some(1),
        "b" | "二" => Some(2),
        "c" | "三" => Some(3),
        "d" | "四" => Some(4),
        _ => None,
    }
}

pub fn bytes(text: &str) -> u64 {
    let text = text.trim();
    if let Ok(n) = text.parse::<u64>() {
        return n;
    }
    let Some(c) = SIZE.captures(text) else {
        return 0;
    };
    let power = match c[2].to_ascii_uppercase().as_str() {
        "K" => 1,
        "M" => 2,
        "G" => 3,
        "T" => 4,
        "P" => 5,
        _ => 0,
    };
    let n = c[1].parse::<f64>().unwrap_or_default() * 1024f64.powi(power);
    if n >= 1. && n < i64::MAX as f64 {
        n as u64
    } else {
        0
    }
}

pub fn format_size(mut n: u64) -> String {
    if n == 0 {
        return String::new();
    }
    if n < 1024 {
        return format!("{n} B");
    }
    let mut scaled = n as f64;
    let mut unit = "KiB";
    for u in ["KiB", "MiB", "GiB", "TiB"] {
        unit = u;
        scaled /= 1024.;
        n /= 1024;
        if n < 1024 {
            break;
        }
    }
    format!("{scaled:.2} {unit}")
}

#[derive(Eq, Ord, PartialOrd, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Order(
    bool,
    u32,
    bool,
    Vec<Reverse<u64>>,
    bool,
    usize,
    Reverse<u64>,
);

impl Order {
    pub fn is_disc(&self) -> bool {
        !self.0
    }
    pub fn new(title: &str, version: &str, size: u64) -> Self {
        let number = disc(title).or_else(|| disc(version));
        let parts: Vec<_> = VERSION
            .find(if version.is_empty() { title } else { version })
            .into_iter()
            .flat_map(|m| m.as_str().split(['.', '-', '_']))
            .filter_map(|s| s.parse().ok().map(Reverse))
            .collect();
        Self(
            number.is_none(),
            number.unwrap_or_default(),
            parts.is_empty(),
            parts,
            PREMIUM.is_match(title),
            title.chars().count(),
            Reverse(size),
        )
    }
}

#[derive(serde::Serialize, serde::Deserialize)]
pub struct Row {
    pub platform: String,
    pub genre: String,
    pub id: String,
    pub url: String,
    pub file: String,
    pub group: String,
    pub names: [String; 3],
    pub text: String,
    pub order: Order,
    pub size: u64,
}

pub type Ref = (usize, usize);
pub struct Group {
    pub items: Vec<Ref>,
    pub discs: usize,
}

pub struct Query<'a> {
    pub query: &'a str,
    pub platform: &'a str,
    pub genre: &'a str,
    pub limit: u64,
    pub dedup: bool,
}

impl Query<'_> {
    pub fn run(&self, sources: &[(&str, &[Row])]) -> Vec<Group> {
        let terms: Vec<_> = self
            .query
            .split_whitespace()
            .map(normalized)
            .filter(|t| !t.is_empty())
            .collect();
        let target = platform(self.platform);
        let category = genre(self.genre);
        let mut seen = HashSet::new();
        let mut titles = HashMap::new();
        let mut groups: Vec<Group> = vec![];
        let mut others = vec![];
        for (i, (origin, items)) in sources.iter().enumerate() {
            for (j, r) in items.iter().enumerate() {
                if !matches!(target.as_str(), "" | "all") && r.platform != target {
                    continue;
                }
                if !matches!(category, "" | "all") && !r.genre.contains(category) {
                    continue;
                }
                if !terms.iter().all(|term| r.text.contains(term)) {
                    continue;
                }
                if self.dedup && !seen.insert((&r.platform, &r.id, &r.url, &r.file)) {
                    continue;
                }
                let pos = (i, j);
                if *origin != "官方" {
                    others.push(Group {
                        items: vec![pos],
                        discs: 0,
                    });
                } else if r.group.is_empty() {
                    groups.push(Group {
                        items: vec![pos],
                        discs: 0,
                    });
                } else {
                    let n = *titles.entry((&r.platform, &r.group)).or_insert_with(|| {
                        groups.push(Group {
                            items: vec![],
                            discs: 0,
                        });
                        groups.len() - 1
                    });
                    groups[n].items.push(pos);
                    if r.order.is_disc() {
                        groups[n].discs += 1;
                    }
                }
            }
        }
        groups.extend(others);
        let row = |&(i, j): &Ref| &sources[i].1[j];
        for g in &mut groups {
            if g.items.len() > 1 {
                g.items.sort_by(|a, b| row(a).order.cmp(&row(b).order));
            }
        }
        if self.limit != 0 {
            groups.retain(|g| {
                let size = if g.discs > 1 {
                    g.items
                        .iter()
                        .try_fold(0u64, |sum, id| {
                            let n = row(id).size;
                            if n == 0 {
                                None
                            } else {
                                sum.checked_add(n)
                            }
                        })
                        .unwrap_or(0)
                } else {
                    row(&g.items[0]).size
                };
                size > 0 && size <= self.limit
            });
        }
        if !terms.is_empty() {
            let needle = terms.concat();
            groups.sort_by_cached_key(|g| {
                let names = &row(&g.items[0]).names;
                if names.contains(&needle) {
                    0
                } else if names.iter().any(|n| n.starts_with(&needle)) {
                    1
                } else if names.iter().any(|n| n.contains(&needle)) {
                    2
                } else {
                    3
                }
            });
        }
        groups
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn folded() {
        assert_eq!(normalized("ＤｅＭＯ_Ａ-Ｂ · Straße"), "demoabstrasse");
    }
    #[test]
    fn storage() {
        assert_eq!(bytes("1.5 GiB"), 1610612736);
        assert_eq!(bytes("文件夹"), 0);
        assert_eq!(format_size(4096), "4.00 KiB");
    }
    #[test]
    fn discs() {
        assert_eq!(disc("Disco Elysium"), None);
        assert_eq!(disc("disc-02"), Some(2));
        assert_eq!(disc("三盘"), Some(3));
    }
    #[test]
    fn titles() {
        assert_eq!(title_key("游戏 / Example Deluxe Edition"), "example");
        assert_eq!(title_key("游戏豪华版（中文）"), "游戏");
    }
    #[test]
    fn versions() {
        assert!(Order::new("x", "v2.10", 0) < Order::new("x", "v2.2", 0));
    }
}
