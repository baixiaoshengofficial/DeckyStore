#!/usr/bin/env python3
"""Heuristic category classifier for emulator catalogs."""

from __future__ import annotations

import re
from typing import Dict, Iterable, List, Sequence, Tuple

GENRE_ACTION_ADVENTURE = "动作冒险"
GENRE_RPG = "角色扮演"
GENRE_STRATEGY = "策略战棋"
GENRE_SPORTS_RACING = "体育竞速"
GENRE_HORROR = "恐怖惊悚"
GENRE_CASUAL = "休闲益智"
GENRE_SHOOTER = "枪战射击"
GENRE_SIM = "模拟经营"

PLATFORM_LABELS = {
    "nds": "NDS",
    "gba": "GBA",
    "ps3": "PS3",
    "md": "MD",
}

GENRE_KEYWORDS: Sequence[Tuple[str, Sequence[str]]] = (
    (
        GENRE_HORROR,
        (
            "silent hill",
            "resident evil",
            "biohazard",
            "fatal frame",
            "corpse party",
            "dead space",
            "siren",
            "寂静岭",
            "生化危机",
            "零",
            "死魂曲",
            "尸体派对",
            "恐怖",
            "惊悚",
        ),
    ),
    (
        GENRE_SPORTS_RACING,
        (
            "gran turismo",
            "ridge racer",
            "wipeout",
            "burnout",
            "need for speed",
            "initial d",
            "outrun",
            "f-zero",
            "f zero",
            "mario kart",
            "kart",
            "racing",
            "race",
            "rally",
            "drift",
            "motogp",
            "moto gp",
            "motocross",
            "mx vs atv",
            "virtua tennis",
            "top spin",
            "fifa",
            "pes",
            "winning eleven",
            "pro evolution soccer",
            "nba",
            "nba 2k",
            "madden",
            "mlb",
            "baseball",
            "football",
            "soccer",
            "golf",
            "tennis",
            "skate",
            "ssx",
            "boxing",
            "wwe",
            "ufc",
            "gt赛车",
            "山脊赛车",
            "反重力赛车",
            "极速",
            "竞速",
            "赛车",
            "拉力",
            "漂移",
            "摩托",
            "网球",
            "足球",
            "篮球",
            "棒球",
            "高尔夫",
            "拳击",
            "滑雪",
            "滑板",
            "摔跤",
        ),
    ),
    (
        GENRE_STRATEGY,
        (
            "fire emblem",
            "advance wars",
            "super robot wars",
            "tactics",
            "tactical",
            "disgaea",
            "civilization",
            "romance of the three kingdoms",
            "dynasty tactics",
            "ogre battle",
            "yu-gi-oh",
            "yugioh",
            "pokemon conquest",
            "信长之野望",
            "三国志",
            "大战略",
            "战棋",
            "策略",
            "机战",
            "火焰纹章",
            "高级战争",
            "圣女贞德",
            "太阁立志传",
            "卡片",
            "卡牌",
            "棋牌",
            "将棋",
            "围棋",
            "国际象棋",
        ),
    ),
    (
        GENRE_RPG,
        (
            "final fantasy",
            "dragon quest",
            "pokemon",
            "persona",
            "shin megami tensei",
            "megami tensei",
            "kingdom hearts",
            "monster hunter",
            "atelier",
            "tales of",
            "tales ",
            "chrono",
            "xenogears",
            "xenosaga",
            "xenoblade",
            "suikoden",
            "mana",
            "wild arms",
            "atelier",
            "ys ",
            "the legend of heroes",
            "legend of heroes",
            "valkyria",
            "phantasy star",
            "disney magical world",
            "dragon ball z attack of the saiyans",
            "口袋妖怪",
            "宝可梦",
            "神奇宝贝",
            "宠物小精灵",
            "最终幻想",
            "勇者斗恶龙",
            "女神异闻录",
            "真女神转生",
            "怪物猎人",
            "炼金工房",
            "传说",
            "伊苏",
            "英雄传说",
            "轨迹",
            "幻想水浒传",
            "圣剑",
            "王国之心",
            "女武神",
            "梦幻之星",
            "角色扮演",
            "rpg",
        ),
    ),
    (
        GENRE_SHOOTER,
        (
            "call of duty",
            "battlefield",
            "medal of honor",
            "doom",
            "quake",
            "borderlands",
            "metal slug",
            "gradius",
            "r-type",
            "rtype",
            "raiden",
            "contra",
            "time crisis",
            "house of the dead",
            "ace combat",
            "star fox",
            "shoot",
            "shooter",
            "gun",
            "sniper",
            "枪战",
            "射击",
            "合金弹头",
            "魂斗罗",
            "雷电",
            "沙罗曼蛇",
            "兵蜂",
            "死亡之屋",
            "时空危机",
            "皇牌空战",
            "星际火狐",
        ),
    ),
    (
        GENRE_SIM,
        (
            "simcity",
            "the sims",
            "tycoon",
            "theme park",
            "theme hospital",
            "animal crossing",
            "harvest moon",
            "story of seasons",
            "nintendogs",
            "tamagotchi",
            "fashion",
            "petz",
            "farm",
            "zoo",
            "rollercoaster",
            "train simulator",
            "korg ds-10",
            "sim",
            "模拟城市",
            "模拟人生",
            "牧场物语",
            "动物之森",
            "任天狗",
            "电子宠物",
            "时尚",
            "宠物",
            "农场",
            "动物园",
            "主题公园",
            "主题医院",
            "经营",
            "养成",
            "合成模拟",
        ),
    ),
    (
        GENRE_CASUAL,
        (
            "tetris",
            "picross",
            "puyo",
            "brain age",
            "cooking mama",
            "professor layton",
            "rhythm heaven",
            "elite beat agents",
            "osu! tatakae! ouendan",
            "taiko",
            "dance",
            "puzzle",
            "sudoku",
            "mahjong",
            "dr. mario",
            "bejeweled",
            "bust-a-move",
            "puzzle bobble",
            "mr. driller",
            "touch! generations",
            "俄罗斯方块",
            "数独",
            "拼图",
            "益智",
            "脑锻炼",
            "料理妈妈",
            "雷顿教授",
            "节奏天国",
            "应援团",
            "太鼓达人",
            "劲舞",
            "麻将",
            "泡泡龙",
            "钻地小子",
            "音乐",
            "舞蹈",
        ),
    ),
)

SERIES_OVERRIDES: Sequence[Tuple[str, str]] = (
    ("metal gear solid", GENRE_ACTION_ADVENTURE),
    ("合金装备", GENRE_ACTION_ADVENTURE),
    ("god of war", GENRE_ACTION_ADVENTURE),
    ("战神", GENRE_ACTION_ADVENTURE),
    ("uncharted", GENRE_ACTION_ADVENTURE),
    ("神秘海域", GENRE_ACTION_ADVENTURE),
    ("tomb raider", GENRE_ACTION_ADVENTURE),
    ("古墓丽影", GENRE_ACTION_ADVENTURE),
    ("castlevania", GENRE_ACTION_ADVENTURE),
    ("恶魔城", GENRE_ACTION_ADVENTURE),
    ("zelda", GENRE_ACTION_ADVENTURE),
    ("塞尔达", GENRE_ACTION_ADVENTURE),
    ("mario", GENRE_ACTION_ADVENTURE),
    ("马里奥", GENRE_ACTION_ADVENTURE),
    ("sonic", GENRE_ACTION_ADVENTURE),
    ("索尼克", GENRE_ACTION_ADVENTURE),
    ("bleach", GENRE_ACTION_ADVENTURE),
    ("死神", GENRE_ACTION_ADVENTURE),
    ("naruto", GENRE_ACTION_ADVENTURE),
    ("火影忍者", GENRE_ACTION_ADVENTURE),
    ("one piece", GENRE_ACTION_ADVENTURE),
    ("海贼王", GENRE_ACTION_ADVENTURE),
    ("dynasty warriors", GENRE_ACTION_ADVENTURE),
    ("真三国无双", GENRE_ACTION_ADVENTURE),
    ("street fighter", GENRE_ACTION_ADVENTURE),
    ("tekken", GENRE_ACTION_ADVENTURE),
    ("virtua fighter", GENRE_ACTION_ADVENTURE),
    ("guilty gear", GENRE_ACTION_ADVENTURE),
    ("king of fighters", GENRE_ACTION_ADVENTURE),
    ("拳皇", GENRE_ACTION_ADVENTURE),
    ("铁拳", GENRE_ACTION_ADVENTURE),
    ("vr快打", GENRE_ACTION_ADVENTURE),
    ("苍翼默示录", GENRE_ACTION_ADVENTURE),
    ("罪恶装备", GENRE_ACTION_ADVENTURE),
    ("steins gate", GENRE_ACTION_ADVENTURE),
    ("命运石之门", GENRE_ACTION_ADVENTURE),
    ("ace attorney", GENRE_ACTION_ADVENTURE),
    ("逆转裁判", GENRE_ACTION_ADVENTURE),
)


def _normalize_text(value: object) -> str:
    text = str(value or "").strip().lower()
    text = text.replace("&", " and ")
    text = re.sub(r"[\u2010-\u2015]", "-", text)
    text = re.sub(r"[^0-9a-z\u4e00-\u9fff]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _collect_texts(*values: object) -> List[str]:
    texts: List[str] = []
    for value in values:
        normalized = _normalize_text(value)
        if normalized:
            texts.append(normalized)
    return texts


def _contains_any(texts: Iterable[str], keywords: Iterable[str]) -> bool:
    for keyword in keywords:
        token = _normalize_text(keyword)
        if not token:
            continue
        for text in texts:
            if token in text:
                return True
    return False


def _looks_like_platform_label(value: str, platform: str) -> bool:
    normalized = _normalize_text(value)
    if not normalized:
        return True
    platform_token = _normalize_text(platform)
    platform_label = _normalize_text(PLATFORM_LABELS.get(platform, platform))
    return normalized in {platform_token, platform_label}


def classify_emulator_category(
    platform: object,
    *,
    title: object = "",
    title_zh: object = "",
    title_en: object = "",
    file_name: object = "",
    version: object = "",
    existing_categories: object = "",
) -> str:
    normalized_platform = _normalize_text(platform)
    existing = str(existing_categories or "").strip()
    if existing and not _looks_like_platform_label(existing, normalized_platform):
        return existing

    texts = _collect_texts(title, title_zh, title_en, file_name, version)

    for keyword, genre in SERIES_OVERRIDES:
        if _contains_any(texts, [keyword]):
            return genre

    for genre, keywords in GENRE_KEYWORDS:
        if _contains_any(texts, keywords):
            return genre

    return GENRE_ACTION_ADVENTURE


def build_emulator_categories(
    platform: object,
    *,
    title: object = "",
    title_zh: object = "",
    title_en: object = "",
    file_name: object = "",
    version: object = "",
    existing_categories: object = "",
    include_platform: bool = False,
) -> str:
    genre = classify_emulator_category(
        platform,
        title=title,
        title_zh=title_zh,
        title_en=title_en,
        file_name=file_name,
        version=version,
        existing_categories=existing_categories,
    )
    if not include_platform:
        return genre
    platform_label = PLATFORM_LABELS.get(_normalize_text(platform), str(platform or "").strip().upper())
    return "/".join([part for part in [platform_label, genre] if part])
