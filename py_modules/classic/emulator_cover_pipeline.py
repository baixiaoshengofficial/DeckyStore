from __future__ import annotations

import re
import unicodedata
from typing import Dict, Iterable, List, Sequence, Tuple
from urllib.parse import quote, unquote, urlsplit


EMULATOR_COVER_PLATFORMS = {"switch", "ps1", "ps2", "ps3", "psp", "3ds", "gba", "nds", "fc", "md", "arcade"}

_LIBRETRO_PLATFORM_SPECS: Dict[str, Dict[str, str]] = {
    "3ds": {
        "repo": "Nintendo_-_Nintendo_3DS",
        "direct_dir": "Nintendo - Nintendo 3DS",
    },
    "gba": {
        "repo": "Nintendo_-_Game_Boy_Advance",
        "direct_dir": "Nintendo - Game Boy Advance",
    },
    "ps1": {
        "repo": "Sony_-_PlayStation",
        "direct_dir": "Sony - PlayStation",
    },
    "ps2": {
        "repo": "Sony_-_PlayStation_2",
        "direct_dir": "Sony - PlayStation 2",
    },
    "psp": {
        "repo": "Sony_-_PlayStation_Portable",
        "direct_dir": "Sony - PlayStation Portable",
    },
    "nds": {
        "repo": "Nintendo_-_Nintendo_DS",
        "direct_dir": "Nintendo - Nintendo DS",
    },
    "fc": {
        "repo": "Nintendo_-_Nintendo_Entertainment_System",
        "direct_dir": "Nintendo - Nintendo Entertainment System",
    },
    "md": {
        "repo": "Sega_-_Mega_Drive_-_Genesis",
        "direct_dir": "Sega - Mega Drive - Genesis",
    },
}

_LIBRETRO_REPO_TO_PLATFORM = {
    spec["repo"]: platform for platform, spec in _LIBRETRO_PLATFORM_SPECS.items()
}
_LIBRETRO_DIRECT_TO_PLATFORM = {
    spec["direct_dir"]: platform for platform, spec in _LIBRETRO_PLATFORM_SPECS.items()
}

_GBA_PRECISE_NAMED_BOXART_BY_COMPACT_TITLE: Dict[str, Tuple[str, ...]] = {
    "pokemon firered": (
        "Named_Boxarts/Pokemon - FireRed Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - FireRed Version (USA).png",
        "Named_Boxarts/Pokemon - FireRed Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pocket Monsters - FireRed (Japan).png",
        "Named_Boxarts/Pocket Monsters - FireRed (Japan) (Rev 1).png",
    ),
    "pokemon firered version": (
        "Named_Boxarts/Pokemon - FireRed Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - FireRed Version (USA).png",
        "Named_Boxarts/Pokemon - FireRed Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pocket Monsters - FireRed (Japan).png",
        "Named_Boxarts/Pocket Monsters - FireRed (Japan) (Rev 1).png",
    ),
    "pocket monsters firered": (
        "Named_Boxarts/Pokemon - FireRed Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - FireRed Version (USA).png",
        "Named_Boxarts/Pokemon - FireRed Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pocket Monsters - FireRed (Japan).png",
        "Named_Boxarts/Pocket Monsters - FireRed (Japan) (Rev 1).png",
    ),
    "pokemon leafgreen": (
        "Named_Boxarts/Pokemon - LeafGreen Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - LeafGreen Version (USA).png",
        "Named_Boxarts/Pokemon - LeafGreen Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pocket Monsters - LeafGreen (Japan).png",
        "Named_Boxarts/Pocket Monsters - LeafGreen (Japan) (Rev 1).png",
    ),
    "pokemon leafgreen version": (
        "Named_Boxarts/Pokemon - LeafGreen Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - LeafGreen Version (USA).png",
        "Named_Boxarts/Pokemon - LeafGreen Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pocket Monsters - LeafGreen (Japan).png",
        "Named_Boxarts/Pocket Monsters - LeafGreen (Japan) (Rev 1).png",
    ),
    "pocket monsters leafgreen": (
        "Named_Boxarts/Pokemon - LeafGreen Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - LeafGreen Version (USA).png",
        "Named_Boxarts/Pokemon - LeafGreen Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pocket Monsters - LeafGreen (Japan).png",
        "Named_Boxarts/Pocket Monsters - LeafGreen (Japan) (Rev 1).png",
    ),
    "pokemon ruby": (
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe) (Rev 2).png",
        "Named_Boxarts/Pocket Monsters - Ruby (Japan).png",
        "Named_Boxarts/Pocket Monsters - Ruby (Japan) (Rev 1).png",
    ),
    "pokemon ruby version": (
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe) (Rev 2).png",
        "Named_Boxarts/Pocket Monsters - Ruby (Japan).png",
        "Named_Boxarts/Pocket Monsters - Ruby (Japan) (Rev 1).png",
    ),
    "pocket monsters ruby": (
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pokemon - Ruby Version (USA, Europe) (Rev 2).png",
        "Named_Boxarts/Pocket Monsters - Ruby (Japan).png",
        "Named_Boxarts/Pocket Monsters - Ruby (Japan) (Rev 1).png",
    ),
    "pokemon sapphire": (
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe) (Rev 2).png",
        "Named_Boxarts/Pocket Monsters - Sapphire (Japan).png",
        "Named_Boxarts/Pocket Monsters - Sapphire (Japan) (Rev 1).png",
    ),
    "pokemon sapphire version": (
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe) (Rev 2).png",
        "Named_Boxarts/Pocket Monsters - Sapphire (Japan).png",
        "Named_Boxarts/Pocket Monsters - Sapphire (Japan) (Rev 1).png",
    ),
    "pocket monsters sapphire": (
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe) (Rev 1).png",
        "Named_Boxarts/Pokemon - Sapphire Version (USA, Europe) (Rev 2).png",
        "Named_Boxarts/Pocket Monsters - Sapphire (Japan).png",
        "Named_Boxarts/Pocket Monsters - Sapphire (Japan) (Rev 1).png",
    ),
    "pokemon emerald": (
        "Named_Boxarts/Pokemon - Emerald Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Emerald Version (USA, Europe) (Alternate).png",
        "Named_Boxarts/Pocket Monsters - Emerald (Japan).png",
    ),
    "pokemon emerald version": (
        "Named_Boxarts/Pokemon - Emerald Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Emerald Version (USA, Europe) (Alternate).png",
        "Named_Boxarts/Pocket Monsters - Emerald (Japan).png",
    ),
    "pocket monsters emerald": (
        "Named_Boxarts/Pokemon - Emerald Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Emerald Version (USA, Europe) (Alternate).png",
        "Named_Boxarts/Pocket Monsters - Emerald (Japan).png",
    ),
    "pokemon mystery dungeon red rescue team": (
        "Named_Boxarts/Pokemon Mystery Dungeon - Red Rescue Team (USA, Australia).png",
        "Named_Boxarts/Pokemon Mystery Dungeon - Red Rescue Team (Europe) (En,Fr,De,Es,It).png",
    ),
    "pokemon mystery dungeon red rescue team version": (
        "Named_Boxarts/Pokemon Mystery Dungeon - Red Rescue Team (USA, Australia).png",
        "Named_Boxarts/Pokemon Mystery Dungeon - Red Rescue Team (Europe) (En,Fr,De,Es,It).png",
    ),
    "pokemon pinball": (
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (USA).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Europe) (En,Fr,De,Es,It).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Japan).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Japan) (Rev 1).png",
    ),
    "pokemon pinball ruby sapphire": (
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (USA).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Europe) (En,Fr,De,Es,It).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Japan).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Japan) (Rev 1).png",
    ),
    "pokemon pinball ruby and sapphire": (
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (USA).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Europe) (En,Fr,De,Es,It).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Japan).png",
        "Named_Boxarts/Pokemon Pinball - Ruby _ Sapphire (Japan) (Rev 1).png",
    ),
    "pokemon flora sky": (
        "Named_Boxarts/Pokemon - Emerald Version (USA, Europe).png",
        "Named_Boxarts/Pokemon - Emerald Version (USA, Europe) (Alternate).png",
    ),
    "rpg maker advance": (
        "Named_Boxarts/RPG Tsukuru Advance (Japan).png",
    ),
    "detective academy q": (
        "Named_Boxarts/Tantei Gakuen Q - Kyuukyoku Trick ni Idome! (Japan).png",
    ),
    "detective academy q challenging the ultimate trick": (
        "Named_Boxarts/Tantei Gakuen Q - Kyuukyoku Trick ni Idome! (Japan).png",
    ),
    "nobunaga ibun": (
        "Named_Boxarts/Nobunaga Ibun (Japan).png",
    ),
    "chobits for game boy advance atashi dake no hito": (
        "Named_Boxarts/Chobits for Game Boy Advance - Atashi Dake no Hito (Japan).png",
    ),
    "dragon quest characters torneko no daibouken 2 advance": (
        "Named_Boxarts/Dragon Quest Characters - Torneko no Daibouken 2 Advance - Fushigi no Dungeon (Japan).png",
    ),
    "summon night swordcraft story hajimari no ishi": (
        "Named_Boxarts/Summon Night - Craft Sword Monogatari - Hajimari no Ishi (Japan).png",
    ),
    "korokke great toki no boukensha": (
        "Named_Boxarts/Croket! Great - Toki no Boukensha (Japan).png",
    ),
    "detective conan dawn of the monument": (
        "Named_Boxarts/Meitantei Conan - Akatsuki no Monument (Japan).png",
    ),
    "detective conan dawn of monument": (
        "Named_Boxarts/Meitantei Conan - Akatsuki no Monument (Japan).png",
    ),
    "detective conan nerawareta tantei": (
        "Named_Boxarts/Meitantei Conan - Nerawareta Tantei (Japan).png",
    ),
    "hamtaro 4 nijiiro daikoushin dechu": (
        "Named_Boxarts/Tottoko Hamutarou 4 - Nijiiro Daikoushin Dechu (Japan).png",
    ),
    "dokapon q monster hunter": (
        "Named_Boxarts/Dokapon Q - Monster Hunter! (Japan).png",
    ),
    "daisenryaku for game boy advance": (
        "Named_Boxarts/Daisenryaku for Game Boy Advance (Japan).png",
    ),
    "daisenryaku gba": (
        "Named_Boxarts/Daisenryaku for Game Boy Advance (Japan).png",
    ),
    "simple 2960 tomodachi series vol 2 the shanghai": (
        "Named_Boxarts/Shanghai Advance (Japan).png",
    ),
    "shanghai advance": (
        "Named_Boxarts/Shanghai Advance (Japan).png",
    ),
    "ganbare goemon new age shutsudou": (
        "Named_Boxarts/Goemon - New Age Shutsudou! (Japan).png",
    ),
    "zettaizetsumei dangerous jiisan shijou saikyou no dogeza": (
        "Named_Boxarts/Zettaizetsumei Dangerous Jiisan - Shijou Saikyou no Dogeza (Japan).png",
    ),
    "ultraman keibitai kaijuu totsugeki": (
        "Named_Boxarts/Ultra Keibitai - Monster Attack (Japan).png",
    ),
    "taiketsu ultraman": (
        "Named_Boxarts/Taiketsu! Ultra Hero (Japan).png",
    ),
    "battle ultraman heroes": (
        "Named_Boxarts/Taiketsu! Ultra Hero (Japan).png",
    ),
    "tokimeki cooking series 2": (
        "Named_Boxarts/Dokidoki Cooking Series 2 - Gourmet Kitchen - Suteki na Obentou (Japan).png",
    ),
}

_FC_PRECISE_NAMED_BOXART_BY_TITLE_KEY: Dict[str, Tuple[str, ...]] = {
    "小霸王中英文电脑学习卡": (
        "Named_Boxarts/Study and Game 32 in 1 (199x)(-)[p].png",
    ),
    "学生电脑": (
        "Named_Boxarts/Study Box (19xx)(Fukutake Shoten)(JP).png",
    ),
    "中学英文题库 神童魔棒 音乐欣赏": (
        "Named_Boxarts/Middle School English - Dong Dong Nao - Guo Zhong Ying Wen (1989)(Sachen)(TW)[p][SA-003].png",
    ),
    "特救指令": (
        "Named_Boxarts/Shatterhand (USA).png",
    ),
    "tokkyuu shirei solbrain": (
        "Named_Boxarts/Shatterhand (USA).png",
    ),
    "shatterhand": (
        "Named_Boxarts/Shatterhand (USA).png",
    ),
    "吞食天地 三国外传": (
        "Named_Boxarts/Tenchi wo Kurau II - Shokatsu Koumei Den (1991-04-05)(Capcom)(JP).png",
    ),
    "tenchi wo kurau gaiden": (
        "Named_Boxarts/Tenchi wo Kurau II - Shokatsu Koumei Den (1991-04-05)(Capcom)(JP).png",
    ),
    "战斗原始人": (
        "Named_Boxarts/Joe & Mac (1992-12)(Data East)(US).png",
    ),
    "原始人": (
        "Named_Boxarts/FC Genjin - Freakthoropus Computerus (Japan).png",
    ),
    "原始人2": (
        "Named_Boxarts/FC Genjin - Freakthoropus Computerus (Japan).png",
    ),
    "坦克风云": (
        "Named_Boxarts/Great Tank (Japan).png",
    ),
    "守护者坦克": (
        "Named_Boxarts/Great Tank (Japan).png",
    ),
    "孙孙": (
        "Named_Boxarts/Son Son (Japan).png",
    ),
    "热血 街头篮球 加油吧 灌篮高手们": (
        "Named_Boxarts/Nekketsu! Street Basket - Ganbare Dunk Heroes (Japan).png",
    ),
    "封神榜 伏魔三太子": (
        "Named_Boxarts/Feng Shen Bang (Asia) (Ja) (Unl).png",
    ),
    "封神榜": (
        "Named_Boxarts/Feng Shen Bang (Asia) (Ja) (Unl).png",
    ),
    "最终幻想7": (
        "Named_Boxarts/Final Fantasy III (199x)(Waixing)(CN)[p].png",
    ),
    "最终幻想7 核心危机": (
        "Named_Boxarts/Final Fantasy III (199x)(Waixing)(CN)[p].png",
    ),
    "crisis core final fantasy vii": (
        "Named_Boxarts/Final Fantasy III (199x)(Waixing)(CN)[p].png",
    ),
    "最终幻想4 光与暗 水晶纷争": (
        "Named_Boxarts/Final Fantasy III (1990-04-27)(Square)(JP).png",
    ),
    "dissidia final fantasy": (
        "Named_Boxarts/Final Fantasy III (1990-04-27)(Square)(JP).png",
    ),
    "最终幻想3 终结篇": (
        "Named_Boxarts/Final Fantasy III (1990-04-27)(Square)(JP).png",
    ),
    "最终幻想2 光明篇": (
        "Named_Boxarts/Final Fantasy II (1988-12-17)(Square)(JP).png",
    ),
    "最终幻想1 黑暗篇": (
        "Named_Boxarts/Final Fantasy (1990-05)(Nintendo)(US).png",
    ),
    "勇者斗恶龙5 天空的新娘": (
        "Named_Boxarts/Yong Zhe Dou E Long - Dragon Quest 5 (199x)(Waixing)(CN)[h SmyNES][p][encrypted rom].png",
    ),
    "勇者斗恶龙": (
        "Named_Boxarts/Dragon Warrior (USA).png",
    ),
    "dragon quest v": (
        "Named_Boxarts/Yong Zhe Dou E Long - Dragon Quest 5 (199x)(Waixing)(CN)[h SmyNES][p][encrypted rom].png",
    ),
    "dragon quest 5": (
        "Named_Boxarts/Yong Zhe Dou E Long - Dragon Quest 5 (199x)(Waixing)(CN)[h SmyNES][p][encrypted rom].png",
    ),
    "dragon warrior": (
        "Named_Boxarts/Dragon Warrior (USA).png",
    ),
    "武士魂": (
        "Named_Boxarts/Wu Shi Hun (199x)(-)(AS)[p][Samurai Shodown].png",
    ),
    "samurai shodown": (
        "Named_Boxarts/Wu Shi Hun (199x)(-)(AS)[p][Samurai Shodown].png",
    ),
    "小魔怪2 新种诞生": (
        "Named_Boxarts/Gremlins 2 - The New Batch (USA).png",
    ),
    "gremlins 2 the new batch": (
        "Named_Boxarts/Gremlins 2 - The New Batch (USA).png",
    ),
    "天神之剑": (
        "Named_Boxarts/Sword Master (USA).png",
    ),
    "泰坦尼克号": (
        "Named_Boxarts/Titanic 1812 (199x)(Union Bond)(CN)[h TPU][p][G-0002].png",
    ),
    "水浒神兽": (
        "Named_Boxarts/Shui Hu Zhuan (1996)(Waixing)(CN)[p].png",
    ),
    "双鹰 乔兄弟的复仇": (
        "Named_Boxarts/Twin Eagle - Revenge Joe's Brother (1991-04-12)(Visco)(JP).png",
    ),
    "三眼神童": (
        "Named_Boxarts/Mitsume ga Tooru (Japan).png",
    ),
    "三国志2 霸王的大陆": (
        "Named_Boxarts/Sangokushi II - Haou no Tairiku (Japan).png",
    ),
    "三国志英杰传": (
        "Named_Boxarts/Sangokushi - Chuugen no Hasha (Japan).png",
    ),
    "七龙珠": (
        "Named_Boxarts/Dragon Ball - Shen Long no Nazo (1986-11-27)(Bandai)(JP).png",
    ),
    "洛克人x": (
        "Named_Boxarts/Rocman X (199x)(-)(AS)[p].png",
    ),
    "快杰洋枪丸3 对决 相凌轩": (
        "Named_Boxarts/Kaiketsu Yanchamaru 3 - Taiketsu! Zouringen (1993-03-30)(Irem)(JP).png",
    ),
    "空间暗影": (
        "Named_Boxarts/Space Shadow (Japan).png",
    ),
    "荆轲新传": (
        "Named_Boxarts/Jing Ke Xin Zhuan (199x)(-)(TW)[p].png",
    ),
    "筋肉人": (
        "Named_Boxarts/Kinnikuman - Muscle Tag Match (1985-11-08)(Bandai)(JP).png",
    ),
    "机械化突袭": (
        "Named_Boxarts/Metal Fighter (USA).png",
    ),
    "戈尔巴乔夫的水管大作战": (
        "Named_Boxarts/Gorby no Pipeline Daisakusen (Japan).png",
    ),
    "中国象棋": (
        "Named_Boxarts/Hidden Chinese Chess - An Qi (Asia) (Ja) (Unl).png",
    ),
    "中国雀士故事 东风": (
        "Named_Boxarts/AV Mahjong Club (Japan) (Unl).png",
    ),
    "中国麻将": (
        "Named_Boxarts/Family Mahjong (Japan).png",
    ),
    "真本西游记": (
        "Named_Boxarts/Zhen Ben Xi You Ji (1994)(Asder)(TW)[p].png",
    ),
    "大话西游": (
        "Named_Boxarts/Da Hua Xi You - A Chinese Odyssey (199x)(Union Bond)(CN)[p][G-0004].png",
    ),
    "战国群雄传": (
        "Named_Boxarts/Zhan Guo Qun Xiong Zhuan (1996)(Waixing)(CN)[h SmyNES][p][encrypted rom].png",
    ),
    "战国风云": (
        "Named_Boxarts/Takeshi no Sengoku Fuuunji (Japan).png",
    ),
    "包青天": (
        "Named_Boxarts/Bao Qing Tian (1996)(-)(AS)[p].png",
    ),
    "趣味方块": (
        "Named_Boxarts/Puzznic (Japan).png",
    ),
    "花式九球": (
        "Named_Boxarts/Championship Pool (USA).png",
    ),
    "偷看扑克": (
        "Named_Boxarts/Peek-A-Boo Poker (USA) (Unl).png",
    ),
    "高桥名人的冒险岛4": (
        "Named_Boxarts/Takahashi Meijin no Bouken Jima IV (1994-06-24)(Hudson)(JP).png",
    ),
    "adventure island iv": (
        "Named_Boxarts/Takahashi Meijin no Bouken Jima IV (1994-06-24)(Hudson)(JP).png",
    ),
    "takahashi meijin no bouken jima iv": (
        "Named_Boxarts/Takahashi Meijin no Bouken Jima IV (1994-06-24)(Hudson)(JP).png",
    ),
    "愤怒的小鸟": (
        "Named_Boxarts/Q Boy (1994)(Sachen)(TW)[p][TC-026].png",
    ),
    "angry birds": (
        "Named_Boxarts/Q Boy (1994)(Sachen)(TW)[p][TC-026].png",
    ),
    "赌神 掷骰战士": (
        "Named_Boxarts/Sugoro Quest - Dice no Senshitachi (Japan).png",
    ),
    "东方的传说": (
        "Named_Boxarts/Dong Fang de Chuan Shuo - The Hyrule Fantasy (199x)(-)(AS)[h SmyNES][p][encrypted rom].png",
    ),
    "导弹坦克": (
        "Named_Boxarts/Missile Tank (1994)(Y.S)(AS)[p].png",
    ),
    "冲啊冲啊 热血曲棍球部 人仰马翻大乱斗": (
        "Named_Boxarts/Ike Ike! Nekketsu Hockey-bu - Subette Koronde Dairantou (Japan).png",
    ),
    "成龙踢馆": (
        "Named_Boxarts/Spartan X (Japan).png",
    ),
    "超时空要塞": (
        "Named_Boxarts/Choujikuu Yousai - Macross (1985-12-10)(Bandai)(JP)[o].png",
    ),
    "超级玛利欧兄弟3": (
        "Named_Boxarts/Super Mario Bros. 3 (USA).png",
    ),
    "超级玛利欧兄弟2": (
        "Named_Boxarts/Super Mario Bros. 2 (USA).png",
    ),
    "踩气球": (
        "Named_Boxarts/Balloon Fight (1985-01-22)(Nintendo)(JP).png",
    ),
    "变形战机z": (
        "Named_Boxarts/Formation Z (Japan).png",
    ),
    "爆笑三国": (
        "Named_Boxarts/Sangokushi - Chuugen no Hasha (Japan).png",
    ),
    "半熟英雄 标题修正": (
        "Named_Boxarts/Hanjuku Hero (Japan).png",
    ),
    "半熟英雄": (
        "Named_Boxarts/Hanjuku Hero (Japan).png",
    ),
    "阿尔戈斯战士": (
        "Named_Boxarts/Argos no Senshi (1987-04-17)(Tecmo)(JP).png",
    ),
    "yiear功夫": (
        "Named_Boxarts/Yie Ar Kung-Fu (Japan) (Rev 1.4).png",
    ),
    "q波特": (
        "Named_Boxarts/Q Boy (1994)(Sachen)(TW)[p][TC-026].png",
    ),
    "fc原人": (
        "Named_Boxarts/FC Genjin - Freakthoropus Computerus (Japan).png",
    ),
    "足球小将2 超级神射手": (
        "Named_Boxarts/Captain Tsubasa II - Super Striker (Japan).png",
    ),
    "宇宙巡航机2 高弗的野望": (
        "Named_Boxarts/Gradius II (1988-12-16)(Konami)(JP).png",
    ),
}


def normalize_emulator_platform(platform: object) -> str:
    normalized = str(platform or "").strip().lower()
    return normalized if normalized in EMULATOR_COVER_PLATFORMS else ""


def dedupe_cover_urls(values: Iterable[object]) -> List[str]:
    ordered: List[str] = []
    seen: set[str] = set()
    for value in values:
        normalized = str(value or "").strip()
        if not normalized or normalized in seen:
            continue
        seen.add(normalized)
        ordered.append(normalized)
    return ordered


def build_emulator_proxy_url(origin: object, platform: object, game_id: object) -> str:
    normalized_platform = normalize_emulator_platform(platform)
    normalized_game_id = str(game_id or "").strip()
    normalized_origin = str(origin or "").strip().rstrip("/")
    if not normalized_platform or not normalized_game_id:
        return ""
    route = (
        f"/api/tianyi/emulator/{normalized_platform}/cover-image"
        f"?game_id={quote(normalized_game_id, safe='')}"
    )
    if not normalized_origin:
        return route
    return (
        f"{normalized_origin}{route}"
    )


def normalize_emulator_cover_title(value: object) -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    text = "".join(
        ch for ch in unicodedata.normalize("NFKD", text)
        if not unicodedata.combining(ch)
    )
    text = re.sub(r"\.[A-Za-z0-9]{2,5}$", "", text).strip()
    text = text.replace("_", " ")
    text = re.sub(r"\s+", " ", text).strip()

    previous = ""
    while text and text != previous:
        previous = text
        text = re.sub(r"\s*[\[(][^\])]{1,48}[\])]\s*$", "", text).strip()
        text = re.sub(r"(?i)\s+v\d+(?:\.\d+){0,3}\s*$", "", text).strip()
        text = re.sub(r"(?i)\s+(?:disc|umd|part|episode|side)\s*\d+\s*$", "", text).strip()

    text = re.sub(r"\s+", " ", text).strip(" -_:：")
    return text


def build_emulator_title_aliases(value: object) -> List[str]:
    base = normalize_emulator_cover_title(value)
    if not base:
        return []

    aliases: List[str] = []

    def push(candidate: object) -> None:
        normalized = normalize_emulator_cover_title(candidate)
        if not normalized or normalized in aliases:
            return
        aliases.append(normalized)

    push(base)
    push(re.sub(r"\s*[:：]\s*", " - ", base))
    push(re.sub(r"\s*-\s*", ": ", base))
    push(re.sub(r"\s+", " ", re.sub(r"[^0-9A-Za-z\u4e00-\u9fff]+", " ", base)))
    push(re.sub(r"(?i)\b(?:the|a|an)\b", " ", base))

    for candidate in list(aliases):
        compact = re.sub(r"\s+", " ", re.sub(r"[^0-9A-Za-z\u4e00-\u9fff]+", " ", candidate)).strip()
        if compact:
            push(compact)
        without_suffix = re.sub(r"(?i)\s+(?:portable|collection|anthology|classics|remaster(?:ed)?)\s*$", "", candidate).strip()
        if without_suffix and without_suffix != candidate:
            push(without_suffix)

    for candidate in _build_pokemon_title_aliases(base):
        push(candidate)

    return aliases


def _normalize_precise_title_key(value: object) -> str:
    normalized = normalize_emulator_cover_title(value)
    if not normalized:
        return ""
    return re.sub(r"\s+", " ", re.sub(r"[^0-9A-Za-z\u4e00-\u9fff]+", " ", normalized.lower())).strip()


def _build_pokemon_title_aliases(value: object) -> List[str]:
    base = normalize_emulator_cover_title(value)
    if not base:
        return []

    aliases: List[str] = []

    def push(candidate: object) -> None:
        normalized = normalize_emulator_cover_title(candidate)
        if not normalized or normalized in aliases:
            return
        aliases.append(normalized)

    normalized = re.sub(r"\s+", " ", base).strip()
    lower = normalized.lower()
    if not (lower.startswith("pokemon ") or lower.startswith("pocket monsters ")):
        return aliases

    title = re.sub(r"(?i)^(pokemon|pocket monsters)\s+", "", normalized).strip(" -:：")
    if not title:
        return aliases

    for prefix in ("Pokemon", "Pocket Monsters"):
        push(f"{prefix} {title}")
        push(f"{prefix} - {title}")

        version_title = title
        if re.fullmatch(r"(?i)(firered|leafgreen|ruby|sapphire|emerald)", title):
            version_title = f"{title} Version"
        push(f"{prefix} {version_title}")
        push(f"{prefix} - {version_title}")

    if re.fullmatch(r"(?i)pinball\s+ruby\s+(?:and|&)\s+sapphire", title):
        push("Pokemon Pinball - Ruby & Sapphire")
        push("Pokemon Pinball Ruby & Sapphire")
        push("Pokemon Pinball - Ruby and Sapphire")

    if re.fullmatch(r"(?i)mystery dungeon\s+red rescue team", title):
        push("Pokemon Mystery Dungeon - Red Rescue Team")
        push("Pokemon Mystery Dungeon Red Rescue Team")

    return aliases


def expand_cover_source_candidates(url: object, platform: object = "") -> List[str]:
    normalized = str(url or "").strip()
    if not normalized:
        return []

    platform_hint = normalize_emulator_platform(platform)
    location = _extract_libretro_location(normalized, platform_hint)
    if location is None:
        return [normalized]

    resolved_platform, asset_path = location
    return _build_libretro_urls(resolved_platform, asset_path, preferred=normalized)


def build_emulator_cover_candidates(
    *,
    platform: object,
    game_id: object,
    remote_square_cover_url: object = "",
    remote_cover_url: object = "",
    title_candidates: Sequence[object] = (),
    origin: object = "",
    include_proxy: bool = True,
    prefer_proxy: bool = False,
) -> List[str]:
    normalized_platform = normalize_emulator_platform(platform)
    if not normalized_platform:
        return []

    candidates: List[str] = []
    proxy_url = build_emulator_proxy_url(origin, normalized_platform, game_id) if include_proxy else ""
    if prefer_proxy and proxy_url:
        candidates.append(proxy_url)

    for source_url in [remote_square_cover_url, remote_cover_url]:
        for candidate in expand_cover_source_candidates(source_url, normalized_platform):
            if candidate not in candidates:
                candidates.append(candidate)

    for candidate in build_libretro_named_boxart_candidates(normalized_platform, title_candidates):
        if candidate not in candidates:
            candidates.append(candidate)

    if not prefer_proxy and proxy_url and proxy_url not in candidates:
        candidates.append(proxy_url)

    return candidates


def build_libretro_named_boxart_candidates(platform: object, titles: Sequence[object]) -> List[str]:
    normalized_platform = normalize_emulator_platform(platform)
    if normalized_platform not in _LIBRETRO_PLATFORM_SPECS:
        return []

    urls: List[str] = []
    for candidate in build_precise_libretro_named_boxart_candidates(normalized_platform, titles):
        if candidate not in urls:
            urls.append(candidate)

    aliases: List[str] = []
    for raw in list(titles or []):
        for alias in build_emulator_title_aliases(raw):
            normalized = str(alias or "").strip()
            if not normalized or normalized in aliases:
                continue
            aliases.append(normalized)
            if len(aliases) >= 8:
                break
        if len(aliases) >= 8:
            break

    for alias in aliases:
        asset_path = f"Named_Boxarts/{alias}.png"
        for candidate in _build_libretro_urls(normalized_platform, asset_path):
            if candidate not in urls:
                urls.append(candidate)
    return urls


def build_precise_libretro_named_boxart_candidates(platform: object, titles: Sequence[object]) -> List[str]:
    normalized_platform = normalize_emulator_platform(platform)
    urls: List[str] = []
    asset_paths: List[str] = []
    if normalized_platform == "gba":
        asset_paths = _build_gba_precise_named_boxart_asset_paths(titles)
    elif normalized_platform == "fc":
        asset_paths = _build_fc_precise_named_boxart_asset_paths(titles)
    else:
        return []

    for asset_path in asset_paths:
        for candidate in _build_libretro_urls(normalized_platform, asset_path):
            if candidate not in urls:
                urls.append(candidate)
    return urls


def _build_gba_precise_named_boxart_asset_paths(titles: Sequence[object]) -> List[str]:
    asset_paths: List[str] = []

    def push(path: object) -> None:
        normalized = str(path or "").strip().lstrip("/")
        if not normalized or normalized in asset_paths:
            return
        asset_paths.append(normalized)

    for raw in list(titles or []):
        normalized = normalize_emulator_cover_title(raw)
        compact = _normalize_precise_title_key(normalized)
        if not compact:
            continue

        exact_paths = _GBA_PRECISE_NAMED_BOXART_BY_COMPACT_TITLE.get(compact)
        if exact_paths:
            for path in exact_paths:
                push(path)
            continue

    return asset_paths


def _build_fc_precise_named_boxart_asset_paths(titles: Sequence[object]) -> List[str]:
    asset_paths: List[str] = []

    def push(path: object) -> None:
        normalized = str(path or "").strip().lstrip("/")
        if not normalized or normalized in asset_paths:
            return
        asset_paths.append(normalized)

    for raw in list(titles or []):
        key = _normalize_precise_title_key(raw)
        if not key:
            continue
        exact_paths = _FC_PRECISE_NAMED_BOXART_BY_TITLE_KEY.get(key)
        if exact_paths:
            for path in exact_paths:
                push(path)

    return asset_paths


def _extract_libretro_location(url: str, platform_hint: str = "") -> Tuple[str, str] | None:
    try:
        parts = urlsplit(str(url or "").strip())
    except Exception:
        return None

    host = str(parts.netloc or "").strip().lower()
    path = str(parts.path or "").strip()
    if not host or not path:
        return None

    if host in {"cdn.jsdelivr.net", "fastly.jsdelivr.net"}:
        match = re.match(r"^/gh/libretro-thumbnails/([^/@]+)@[^/]+/(.+)$", path)
        if not match:
            return None
        repo = str(match.group(1) or "").strip()
        asset_path = str(match.group(2) or "").strip()
        resolved_platform = _LIBRETRO_REPO_TO_PLATFORM.get(repo, "")
        if platform_hint and resolved_platform and platform_hint != resolved_platform:
            return None
        if not resolved_platform:
            return None
        return resolved_platform, unquote(asset_path)

    if host == "raw.githubusercontent.com":
        match = re.match(r"^/libretro-thumbnails/([^/]+)/[^/]+/(.+)$", path)
        if not match:
            return None
        repo = str(match.group(1) or "").strip()
        asset_path = str(match.group(2) or "").strip()
        resolved_platform = _LIBRETRO_REPO_TO_PLATFORM.get(repo, "")
        if platform_hint and resolved_platform and platform_hint != resolved_platform:
            return None
        if not resolved_platform:
            return None
        return resolved_platform, unquote(asset_path)

    if host == "thumbnails.libretro.com":
        pieces = [unquote(piece) for piece in path.split("/") if piece]
        if len(pieces) < 2:
            return None
        direct_dir = str(pieces[0] or "").strip()
        resolved_platform = _LIBRETRO_DIRECT_TO_PLATFORM.get(direct_dir, "")
        if platform_hint and resolved_platform and platform_hint != resolved_platform:
            return None
        if not resolved_platform:
            return None
        asset_path = "/".join(pieces[1:])
        return resolved_platform, asset_path

    return None


def _build_libretro_urls(platform: str, asset_path: str, *, preferred: str = "") -> List[str]:
    spec = _LIBRETRO_PLATFORM_SPECS.get(str(platform or "").strip().lower())
    normalized_asset_path = str(asset_path or "").strip().strip("/")
    if not spec or not normalized_asset_path:
        return dedupe_cover_urls([preferred] if preferred else [])

    repo = str(spec["repo"])
    direct_dir = str(spec["direct_dir"])
    encoded_asset_path = quote(unquote(normalized_asset_path), safe="/")
    direct_dir_encoded = quote(direct_dir, safe="")

    urls = [
        preferred,
        f"https://thumbnails.libretro.com/{direct_dir_encoded}/{encoded_asset_path}",
        f"https://fastly.jsdelivr.net/gh/libretro-thumbnails/{repo}@master/{encoded_asset_path}",
        f"https://cdn.jsdelivr.net/gh/libretro-thumbnails/{repo}@master/{encoded_asset_path}",
        f"https://raw.githubusercontent.com/libretro-thumbnails/{repo}/master/{encoded_asset_path}",
    ]
    return dedupe_cover_urls(urls)
