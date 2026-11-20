import fs from "fs";
import path from "path";
import crypto from "crypto";
import { buildCharacterNameLookup } from "../src/lib/officialImporter.js";

function md5Hex(str) {
  return crypto.createHash("md5").update(str).digest("hex");
}

function getWikiFileUrlNode(fileName) {
  const clean = fileName.replace(/\s+/g, "_");
  const h = md5Hex(clean);
  return `https://static.wikitide.net/bluearchivewiki/${h[0]}/${h.slice(0, 2)}/${encodeURIComponent(clean)}`;
}

const VARIANT_JP_MAP = {
  "1st grade": "1年生",
  "1st grade School Swimsuit": "1年生・スク水",
  "1st year": "1年生",
  "2nd grade": "2年生",
  "2nd grade, no scarf": "2年生・マフラーなし",
  "AMAS": "AMAS（自律機械）",
  "Abi-Eshuh mode": "アビ・エシュフ装備",
  "Abi-Eshuh mode, Damaged": "アビ・エシュフ装備・負傷",
  "Avatar": "アバター",
  "Band, no decorations": "バンド・装飾なし",
  "Bandaged arm": "腕包帯",
  "Barrel": "樽",
  "Battle": "臨戦",
  "Battle, handgun": "臨戦・ハンドガン",
  "Battle, handgun, wounded": "臨戦・ハンドガン・負傷",
  "Battle, shotgun": "臨戦・ショットガン",
  "Battle, shotgun, handgun": "臨戦・SG/HG",
  "Battle, shotgun, handgun, wounded": "臨戦・SG/HG・負傷",
  "Battle, shotgun, wounded": "臨戦・ショットガン・負傷",
  "Battle, unarmed": "臨戦・非武装",
  "Battle, wounded": "臨戦・負傷",
  "Box": "段ボール",
  "Bunnysuit": "バニー",
  "Camping": "キャンプ",
  "Casual": "私服",
  "Cheerleader": "応援団",
  "Cured": "回復後",
  "Damaged": "負傷",
  "Decagrammaton": "デカグラマトン",
  "Decagrammaton, Damaged": "デカグラマトン・負傷",
  "Disguise": "変装",
  "Dress": "ドレス",
  "Dress Unarmed": "ドレス・非武装",
  "Expedition": "遠征",
  "False": "偽",
  "First version": "初期デザイン",
  "Guide": "ガイド",
  "Hatless": "帽子なし",
  "Helmet": "ヘルメット",
  "Helmet Gang": "ヘルメット団",
  "Highlander": "ハイランダー",
  "Hot Spring": "温泉",
  "Idol": "アイドル",
  "Kid": "幼少期",
  "Kimono": "着物・晴れ着",
  "Kindergarten": "幼稚園児",
  "Kindergarten, swimsuit": "幼稚園児・水着",
  "Leotard": "レオタード",
  "Mascot": "着ぐるみ",
  "Masked": "マスクあり",
  "Middle school": "中学生",
  "Miko": "巫女",
  "Miria": "ミリア変装",
  "New Year, First version": "正月・初期案",
  "Nightwear": "寝間着",
  "Nurse": "ナース",
  "Operator": "オペレーター",
  "Pajama": "パジャマ",
  "Part-Timer": "アルバイト",
  "Pirate": "海賊",
  "Pre-release design": "リリース前デザイン",
  "Prisoner": "囚人服",
  "Prototype": "試作デザイン",
  "Qipao": "キョンシー・チャイナ",
  "Robber": "覆面強盗",
  "School Festival": "学園祭",
  "School Swimsuit": "スクール水着",
  "School Uniform": "制服",
  "School swimsuit": "スクール水着",
  "Shiba Seki": "柴関ラーメン店員",
  "Sisterhood": "シスター",
  "Sleeveless": "袖なし",
  "Sleeveless Wounded": "袖なし・負傷",
  "Sportswear": "体操服",
  "Stage": "ステージ",
  "Standing": "立ち姿",
  "Suit": "スーツ",
  "Swimsuit": "水着",
  "Swimsuit Robber": "水着・覆面",
  "Swimsuit, Undressed": "水着・上着なし",
  "Swimsuit, no hose": "水着・ホースなし",
  "Swimsuit, no jacket": "水着・ジャケットなし",
  "Terror": "＊テラー",
  "Treated": "治療後",
  "Twilight 1": "黄昏1",
  "Twilight 2": "黄昏2",
  "Unarmed": "非武装",
  "Unknown": "正体不明",
  "Unknown, Robber": "正体不明・覆面",
  "Unknown, Wounded": "正体不明・負傷",
  "Unmasked": "素顔",
  "Unreleased design": "未実装デザイン",
  "Villain": "ヴィラン",
  "Winter": "冬服",
  "Wounded": "負傷",
};

const NPC_JP_FALLBACK = {
  "Rin": "リン",
  "Momoka": "モモカ",
  "Ayumu": "アユム",
  "Aoi": "アオイ",
  "Haine": "ハイネ",
  "Sumomo": "スモモ",
  "Kaya": "カヤ",
  "Student Council President": "連邦生徒会長",
  "Arona": "アロナ",
  "Plana": "プラナ",
  "Phrenapates": "プレナパテス",
  "Akira": "アキラ",
  "Akemi": "アケミ",
  "Yume": "ユメ",
  "Suou": "スオウ",
  "Kuzunoha": "クズノハ",
  "Shuro": "シュロ",
  "Kokuriko": "コクリコ",
  "Ayame": "アヤメ",
  "Kai": "カイ",
  "Azami": "アザミ",
  "Arata": "アラタ",
  "Kaguya": "カグヤ",
  "Shinon": "シノン",
  "Mai": "マイ",
  "Mirai": "ミライ",
  "Hiromi": "ヒロミ",
  "Maia": "マイア",
  "Sora": "ソラ",
  "Ein": "アイン",
  "Sof": "ソフ",
  "Ohr": "オウル",
  "Malkuth": "マルクト",
  "Yukino": "ユキノ",
  "Black Suit": "黒服",
  "Beatrice": "ベアトリーチェ",
  "Underground Dweller": "地下生活者",
  "Professor Smug": "ニヤニヤ教授",
  "Shiroko＊Terror": "シロコ＊テラー",
  "Nao": "ナオ",
  "Orwell": "オーウェル",
  "Natsuki": "ナツキ",
  "Kanae": "カナエ",
  "Suiko": "スイコ",
  "Nagomi": "ナゴミ",
  "Youko": "ヨウコ",
  "Sumika": "スミカ",
  "Karen": "カレン",
  "Mayumi": "マユミ",
  "Shouko": "ショウコ",
  "Minato": "ミナト",
  "Ami": "アミ",
  "Sanae": "サナエ",
  "Makina": "マキナ",
  "Sayuri": "サユリ",
  "Mitsuki": "ミツキ",
  "Nanami": "ナナミ",
  "Tsubasa": "ツバサ",
  "Misuzu": "ミスズ",
  "Pei": "ペイ",
  "Rone": "ロネ",
  "Miria (unused)": "ミリア（未使用）",
  "Kanna UN": "カンナ（未使用）",
  "Yukari (unused)": "ユカリ（未使用）",
};

const NPC_AFFILIATION_FALLBACK = {
  "アイン": "デカグラマトン",
  "ソフ": "デカグラマトン",
  "オウル": "デカグラマトン",
  "マルクト": "デカグラマトン",
  "アキラ": "七囚人",
  "アケミ": "七囚人",
  "カイ": "七囚人",
  "カイ（変装）": "七囚人",
  "ニヤニヤ教授": "七囚人",
  "アロナ": "シッテムの箱",
  "プラナ": "シッテムの箱",
  "プレナパテス": "シャーレ（別世界）",
  "クズノハ": "百鬼夜行（大預言者）",
  "アザミ": "花鳥風月部",
  "カグヤ": "京劇部",
  "ナナミ": "オデッセイ海洋高等学校",
  "ナオ": "ハイランダー鉄道学園",
  "ロネ": "ハイランダー鉄道学園",
  "ペイ": "山海経",
  "ミリア（未使用）": "未使用データ",
  "カンナ（未使用）": "ヴァルキューレ",
  "ユカリ（未使用）": "百花繚乱紛争調停委員会",
  "シロコ＊テラー": "アビドス（別世界）",
};

const MOB_OR_ENEMY_KEYWORDS = [
  "binah",
  "terra machina",
  "inquisitor",
  "saint francesca",
  "crusaderchan",
  "tech-level",
  "madame thousand",
  "the purge",
  "lunch duty",
  "sapper truck",
  "ambulance",
  "power loader",
  "mobster",
  "angler",
  "club member",
  "team member",
];

const MOB_JP_MAP = {
  "Binah": { name: "ビナー", category: "enemy_boss", affiliation: "デカグラマトン・総力戦ボス" },
  "Terra_Machina": { name: "テラ・マキナ", category: "enemy_boss", affiliation: "ゲマトリア・敵" },
  "Terra Machina": { name: "テラ・マキナ", category: "enemy_boss", affiliation: "ゲマトリア・敵" },
  "Inquisitor_-_0": { name: "インクイジター0号", category: "enemy_boss", affiliation: "敵・オートマタ" },
  "Inquisitor - 0": { name: "インクイジター0号", category: "enemy_boss", affiliation: "敵・オートマタ" },
  "Saint_Francesca": { name: "聖フランチェスカ", category: "enemy_boss", affiliation: "敵・オートマタ" },
  "Saint Francesca": { name: "聖フランチェスカ", category: "enemy_boss", affiliation: "敵・オートマタ" },
  "CrusaderChan": { name: "クルセイダーちゃん（戦車）", category: "enemy_boss", affiliation: "補習授業部・搭乗兵器" },
  "Tech-level_7": { name: "テックレベル7", category: "enemy_boss", affiliation: "敵・メカ" },
  "Tech-level 7": { name: "テックレベル7", category: "enemy_boss", affiliation: "敵・メカ" },
  "Madame_Thousand": { name: "マダム・サウザンド", category: "enemy_boss", affiliation: "敵・メカ" },
  "Madame Thousand": { name: "マダム・サウザンド", category: "enemy_boss", affiliation: "敵・メカ" },
  "The_Purge": { name: "ザ・パージ", category: "enemy_boss", affiliation: "敵・メカ" },
  "The Purge": { name: "ザ・パージ", category: "enemy_boss", affiliation: "敵・メカ" },
  "Lunch_Duty": { name: "ランチデューティー", category: "enemy_boss", affiliation: "敵・メカ" },
  "Lunch Duty": { name: "ランチデューティー", category: "enemy_boss", affiliation: "敵・メカ" },
  "Sapper_Truck": { name: "工兵トラック", category: "enemy_boss", affiliation: "敵・メカ" },
  "Sapper Truck": { name: "工兵トラック", category: "enemy_boss", affiliation: "敵・メカ" },
  "Ambulance": { name: "救急車（救護騎士団）", category: "enemy_boss", affiliation: "トリニティ・車両" },
  "Power_Loader": { name: "パワーローダー", category: "enemy_boss", affiliation: "メカ・重機" },
  "Power Loader": { name: "パワーローダー", category: "enemy_boss", affiliation: "メカ・重機" },
  "Hyakkiyako_Chlorella_Observation_Club_Member": { name: "百鬼夜行 クロレラ観察部員", category: "mob_student", affiliation: "百鬼夜行" },
  "Hyakkiyako Chlorella Observation Club Member": { name: "百鬼夜行 クロレラ観察部員", category: "mob_student", affiliation: "百鬼夜行" },
  "Hyakkiyako Chlorella Observation Club Member_(Swimsuit)": { name: "百鬼夜行 クロレラ観察部員（水着）", category: "mob_student", affiliation: "百鬼夜行" },
  "Hyakkiyako_Chlorella_Observation_Club_Member_(Swimsuit)": { name: "百鬼夜行 クロレラ観察部員（水着）", category: "mob_student", affiliation: "百鬼夜行" },
  "Mobster": { name: "マフィア構成員（カルパッチョ幹部等）", category: "enemy_boss", affiliation: "ブラックマーケット" },
  "Shanhaijing_Martial_Arts_Club_Member": { name: "山海経 武術部員", category: "mob_student", affiliation: "山海経" },
  "Shanhaijing Martial Arts Club Member": { name: "山海経 武術部員", category: "mob_student", affiliation: "山海経" },
  "Angler": { name: "釣り人", category: "mob_student", affiliation: "キヴォトス住民" },
  "Track_and_Field_Team_Member": { name: "陸上部員（ミレニアム）", category: "mob_student", affiliation: "ミレニアム" },
  "Track and Field Team Member": { name: "陸上部員（ミレニアム）", category: "mob_student", affiliation: "ミレニアム" },
  "Angel_of_Revelation": { name: "黙示録の天使", category: "enemy_boss", affiliation: "アリウス・天使像" },
  "Trumpeting_Angel": { name: "ラッパを吹く天使", category: "enemy_boss", affiliation: "アリウス・天使像" },
  "Barbara": { name: "聖女バルバラ", category: "enemy_boss", affiliation: "アリウス・天使像" },
  "Nameless_Priest": { name: "無名の祭司", category: "enemy_boss", affiliation: "無名の祭司" },
  "Maestro": { name: "マエストロ", category: "enemy_boss", affiliation: "ゲマトリア" },
  "Maestro_(Damaged)": { name: "マエストロ（負傷）", category: "enemy_boss", affiliation: "ゲマトリア" },
  "Francis": { name: "フランシス", category: "enemy_boss", affiliation: "ゲマトリア" },
  "Golconde": { name: "ゴルコンダ", category: "enemy_boss", affiliation: "ゲマトリア" },
  "Decalcomania": { name: "デカルコマニー", category: "enemy_boss", affiliation: "ゲマトリア" },
  "Decagrammaton_Automaton": { name: "デカグラマトン オートマトン", category: "enemy_boss", affiliation: "デカグラマトン" },
  "Deca_Labor": { name: "デカグラマトン 労働機械", category: "enemy_boss", affiliation: "デカグラマトン" },
  "Small_AMAS": { name: "小型AMAS", category: "enemy_boss", affiliation: "ミレニアム・自律機械" },
  "Blackstone_Mercenary_Automaton": { name: "ブラックストーン傭兵オートマトン", category: "enemy_boss", affiliation: "傭兵・敵" },
  "Kaiser_Corporation_President": { name: "カイザーコーポレーション社長", category: "enemy_boss", affiliation: "カイザーコーポレーション" },
  "Kaiser_PMC": { name: "カイザーPMC兵", category: "enemy_boss", affiliation: "カイザーPMC" },
  "Kaiser_PMC_Automaton": { name: "カイザーPMC オートマトン", category: "enemy_boss", affiliation: "カイザーPMC" },
  "Kaiser_PMC_Director": { name: "カイザーPMC理事", category: "enemy_boss", affiliation: "カイザーPMC" },
  "Kaiser_PMC_General": { name: "カイザーPMC将軍", category: "enemy_boss", affiliation: "カイザーPMC" },
  "Kaiten_Black": { name: "カイテンジャー ブラック", category: "enemy_boss", affiliation: "カイテンジャー" },
  "Kaiten_Green": { name: "カイテンジャー グリーン", category: "enemy_boss", affiliation: "カイテンジャー" },
  "Kaiten_Pink": { name: "カイテンジャー ピンク", category: "enemy_boss", affiliation: "カイテンジャー" },
  "Kaiten_Red": { name: "カイテンジャー レッド", category: "enemy_boss", affiliation: "カイテンジャー" },
  "Kaiten_Yellow": { name: "カイテンジャー イエロー", category: "enemy_boss", affiliation: "カイテンジャー" },
  "Kurokame_Gang_Automaton": { name: "黒亀組オートマトン", category: "enemy_boss", affiliation: "黒亀組" },
  "Helmet_Gangster_Black": { name: "ヘルメット団（黒）", category: "enemy_boss", affiliation: "カタカタヘルメット団" },
  "Helmet_Gangster_Red": { name: "ヘルメット団（赤）", category: "enemy_boss", affiliation: "カタカタヘルメット団" },
  "Sukeban_Thug_SMG": { name: "スケバン（SMG）", category: "enemy_boss", affiliation: "街のチンピラ・スケバン" },
  "Sukeban_Thug_HMG": { name: "スケバン（HMG）", category: "enemy_boss", affiliation: "街のチンピラ・スケバン" },
  "Sukeban_Thug_SR": { name: "スケバン（SR）", category: "enemy_boss", affiliation: "街のチンピラ・スケバン" },
  "Sukeban_Thug_MG_(Swimsuit)": { name: "スケバン（水着・MG）", category: "enemy_boss", affiliation: "街のチンピラ・スケバン" },
  "Sukeban_Thug_SMG_(Swimsuit)": { name: "スケバン（水着・SMG）", category: "enemy_boss", affiliation: "街のチンピラ・スケバン" },
  "Arius_Student_GL": { name: "アリウス生徒（GL）", category: "mob_student", affiliation: "アリウス分校" },
  "Arius_Student_GL_(Unmasked)": { name: "アリウス生徒（素顔・GL）", category: "mob_student", affiliation: "アリウス分校" },
  "Arius_Student_SMG": { name: "アリウス生徒（SMG）", category: "mob_student", affiliation: "アリウス分校" },
  "Justice_Task_Force_Member": { name: "正義実現委員会 隊員", category: "mob_student", affiliation: "トリニティ" },
  "Justice_Task_Force_Member_(Sportswear)": { name: "正義実現委員会 隊員（体操服）", category: "mob_student", affiliation: "トリニティ" },
  "Prefect_Team_Member": { name: "風紀委員会 隊員", category: "mob_student", affiliation: "ゲヘナ" },
  "Sisterhood_Student": { name: "シスターフッド シスター", category: "mob_student", affiliation: "トリニティ" },
  "Tea_Party_Admin": { name: "ティーパーティー 運営委員", category: "mob_student", affiliation: "トリニティ" },
  "Tea_Party_Member": { name: "ティーパーティー 関係者", category: "mob_student", affiliation: "トリニティ" },
  "Trinity_Student": { name: "トリニティの生徒", category: "mob_student", affiliation: "トリニティ" },
  "Gehenna_Student": { name: "ゲヘナの生徒", category: "mob_student", affiliation: "ゲヘナ" },
  "Pandemonium_Society_Member": { name: "万魔殿 関係者", category: "mob_student", affiliation: "ゲヘナ" },
  "Hot_Springs_Department_Member_RL": { name: "温泉開発部 部員", category: "mob_student", affiliation: "ゲヘナ" },
  "Medical_Emergency_Club_Member": { name: "救急医学部 部員", category: "mob_student", affiliation: "ゲヘナ" },
  "Millennium_Student": { name: "ミレニアムの生徒", category: "mob_student", affiliation: "ミレニアム" },
  "Valkyrie_Student_SG": { name: "ヴァルキューレ 警備員", category: "mob_student", affiliation: "ヴァルキューレ" },
  "Valkyrie_Coast_Guard": { name: "ヴァルキューレ 海上警備隊", category: "mob_student", affiliation: "ヴァルキューレ" },
  "Genryumon_Student": { name: "玄龍門 構成員", category: "mob_student", affiliation: "山海経" },
  "Shanhaijing_Student_HG": { name: "山海経の生徒（HG）", category: "mob_student", affiliation: "山海経" },
  "Black_Tortoise_Promenade_Member_SG": { name: "玄武商会 構成員", category: "mob_student", affiliation: "山海経" },
  "Peking_Opera_Club_Member_A": { name: "京劇部員A", category: "mob_student", affiliation: "山海経" },
  "Peking_Opera_Club_Member_B": { name: "京劇部員B", category: "mob_student", affiliation: "山海経" },
  "Red_Winter_State_Guard": { name: "レッドウィンター 親衛隊", category: "mob_student", affiliation: "レッドウィンター" },
  "Highlander_Attendant_HG": { name: "ハイランダー鉄道職員（HG）", category: "mob_student", affiliation: "ハイランダー" },
  "Highlander_Attendant_MG": { name: "ハイランダー鉄道職員（MG）", category: "mob_student", affiliation: "ハイランダー" },
  "Highlander_Attendant_SG": { name: "ハイランダー鉄道職員（SG）", category: "mob_student", affiliation: "ハイランダー" },
  "Highlander_Rider": { name: "ハイランダー乗客生徒", category: "mob_student", affiliation: "ハイランダー" },
  "Highlander_Rider_Chief": { name: "ハイランダー乗客生徒長", category: "mob_student", affiliation: "ハイランダー" },
  "Hyakkiyako_Mouryo_MG": { name: "百鬼夜行 魍魎ズ（MG）", category: "enemy_boss", affiliation: "百鬼夜行" },
  "Hyakkiyako_Mouryo_RL": { name: "百鬼夜行 魍魎ズ（RL）", category: "enemy_boss", affiliation: "百鬼夜行" },
  "Hyakkiyako_Battle_Karuta_Club_Member": { name: "百鬼夜行 競技かるた部員", category: "mob_student", affiliation: "百鬼夜行" },
  "Hyakkiyako_Rakugo_Fitness_Club_Member": { name: "百鬼夜行 落語体操部員", category: "mob_student", affiliation: "百鬼夜行" },
  "Hyakkiyako_Rickshaw_Student": { name: "百鬼夜行 人力車生徒", category: "mob_student", affiliation: "百鬼夜行" },
  "Wildhunt_Student_AR": { name: "ワイルドハント生徒（AR）", category: "mob_student", affiliation: "ワイルドハント" },
  "Wildhunt_Student_SMG": { name: "ワイルドハント生徒（SMG）", category: "mob_student", affiliation: "ワイルドハント" },
  "Saint_Justina_Member_AR_(Swimsuit)": { name: "聖ユスティナ信徒会（水着・AR）", category: "enemy_boss", affiliation: "トリニティ" },
  "Saint_Justina_Member_SR": { name: "聖ユスティナ信徒会（SR）", category: "enemy_boss", affiliation: "トリニティ" },
  "General_Student_Council_Staffer_A": { name: "連邦生徒会 職員A", category: "mob_student", affiliation: "連邦生徒会" },
  "General_Student_Council_Staffer_B": { name: "連邦生徒会 職員B", category: "mob_student", affiliation: "連邦生徒会" },
  "Material_Development_Club_Member": { name: "素材開発部 部員", category: "mob_student", affiliation: "部員・モブ生徒" },
  "Black_Market_Organization_Member": { name: "ブラックマーケット 関係者", category: "enemy_boss", affiliation: "ブラックマーケット" },
  "Bunny_Girl_SR": { name: "バニーガール（SR）", category: "mob_student", affiliation: "モブ生徒" },
  "Part-Timer_Student": { name: "アルバイト生徒", category: "mob_student", affiliation: "モブ生徒" },
  "Citizen_Borot_1": { name: "市民ロボット（銀行員・ネクタイ）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Borot_2": { name: "市民ロボット（紳士・詐欺師等）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_1": { name: "キヴォトス動物市民（柴犬A）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_2": { name: "キヴォトス動物市民（柴犬B）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_3": { name: "キヴォトス動物市民（猫A）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_5": { name: "キヴォトス動物市民（猫B）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_5_(Eyepatch)": { name: "キヴォトス動物市民（眼帯）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_6": { name: "キヴォトス動物市民（犬C）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_6_(Bandaged)": { name: "キヴォトス動物市民（包帯）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_6_(Batter)": { name: "キヴォトス動物市民（打者）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Citizen_Animal_7": { name: "キヴォトス動物市民（猫C）", category: "mob_student", affiliation: "キヴォトス住民" },
  "Shiba_Seki_Ramen_Master": { name: "柴関ラーメン 大将", category: "mob_student", affiliation: "柴関ラーメン" },
  "Sparrow_Restaurateur_(Apron)": { name: "雀亭の店主（エプロン）", category: "mob_student", affiliation: "百鬼夜行" },
  "Sparrow_Restaurateur_(Kimono)": { name: "雀亭の店主（着物）", category: "mob_student", affiliation: "百鬼夜行" },
  "Fisherman": { name: "漁師", category: "mob_student", affiliation: "キヴォトス住民" },
  "Old_Fisherman": { name: "老漁師", category: "mob_student", affiliation: "キヴォトス住民" },
  "Child_(Kindergarten)": { name: "幼稚園児", category: "mob_student", affiliation: "キヴォトス住民" },
  "Peroro": { name: "ペロロ着ぐるみ", category: "mob_student", affiliation: "着ぐるみ" },
  "DJ_BoB": { name: "DJ B.o.B", category: "mob_student", affiliation: "キヴォトス住民" },
  "Descartes": { name: "デカルト", category: "enemy_boss", affiliation: "カイザー・敵対" },
  "Don_Arancino": { name: "ドン・アランチーノ", category: "enemy_boss", affiliation: "ブラックマーケット" },
  "Haunted_Lantern": { name: "提灯お化け", category: "enemy_boss", affiliation: "百物語・怪異" },
  "Haunted_Umbrella": { name: "唐傘お化け", category: "enemy_boss", affiliation: "百物語・怪異" },
  "Kunekune": { name: "くねくね", category: "enemy_boss", affiliation: "百物語・怪異" },
  "Rai-chan": { name: "雷ちゃん", category: "enemy_boss", affiliation: "百物語・怪異" },
};

function isMobOrEnemy(uid, charName) {
  const s = `${uid} ${charName}`.toLowerCase();
  return MOB_OR_ENEMY_KEYWORDS.some((kw) => s.includes(kw));
}

function getSpriteNaming(sp) {
  const sampleFile = (sp.Sample || "").replace(/^File:/, "").replace(/\.png$/i, "");
  const exprList = (sp.SpriteNames || "00")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let prefix = (sp.Uid || sp.CharacterName || "").replace(/\s+/g, "_");
  let sep = "_";

  if (sampleFile.includes("--")) {
    prefix = sampleFile.split("--")[0].replace(/\s+/g, "_");
    sep = "--";
  } else {
    const firstExpr = exprList[0] || "00";
    const firstExprSpaced = firstExpr.replace(/_/g, " ");
    if (sampleFile.endsWith(" " + firstExprSpaced)) {
      prefix = sampleFile
        .slice(0, sampleFile.length - firstExprSpaced.length - 1)
        .replace(/\s+/g, "_");
      sep = "_";
    }
  }

  let bgFile = null;
  if (sp.Background) {
    bgFile = sp.Background.replace(/^File:/, "").replace(/\s+/g, "_");
  }

  return { prefix, sep, expressions: exprList, bgFile };
}

function translateVariant(variantStr) {
  if (!variantStr) return "";
  if (VARIANT_JP_MAP[variantStr]) return VARIANT_JP_MAP[variantStr];
  // Split by comma if compound
  return variantStr
    .split(",")
    .map((part) => {
      const p = part.trim();
      return VARIANT_JP_MAP[p] || p;
    })
    .join("・");
}

function classifyStillMeta(id, fileName, isPopupFlag = false) {
  if (isPopupFlag || /^(Popup\d+|Event0[134]_)/i.test(fileName) || /^(popup\d+|Event0[134]_)/i.test(id)) {
    return { kind: "popup" };
  }
  const m45 = id.match(/^BG_CS_PV4_5_(\d+)(?:_(\d+))?/i);
  if (m45) {
    const n1 = parseInt(m45[1], 10) || 0;
    const n2 = m45[2] ? parseInt(m45[2], 10) : 0;
    return { kind: "pv", pvGroup: "PV4.5", pvOrder: 450000 + n1 * 100 + n2 };
  }
  const mPv = id.match(/^BG_CS_PV(\d+)_(\d+)(?:_(\d+))?/i);
  if (mPv) {
    const pvNum = parseInt(mPv[1], 10) || 0;
    const n1 = parseInt(mPv[2], 10) || 0;
    const n2 = mPv[3] ? parseInt(mPv[3], 10) : 0;
    return {
      kind: "pv",
      pvGroup: `PV${pvNum}`,
      pvOrder: pvNum * 100000 + n1 * 100 + n2,
    };
  }
  if (/^BG_CS_PV/i.test(id) || /_PV\d/i.test(id)) {
    return { kind: "pv", pvGroup: "その他PV", pvOrder: 900000 };
  }
  return { kind: "still" };
}

function getStillVariantBaseKey(stillId) {
  const m = String(stillId || "").match(/^(BG_CS_.*?_\d+|BG_CS_Event_\d+_OG)(?:_\d+|[a-z])$/i);
  return m ? m[1] : String(stillId || "");
}

function inferImageGroup(fileName, appearances, meta = { kind: "still" }) {
  if (meta.kind === "pv") {
    return `公式PVカット：${meta.pvGroup || "PV"}`;
  }
  if (meta.kind === "popup") {
    if (/^Event0[134]_/i.test(fileName)) return "ミニスチル：バレンタイン・記念品";
    if (appearances.length > 0 && appearances[0].volume) {
      return `ミニスチル：${appearances[0].volume}`;
    }
    return "ミニスチル・ポップアップ";
  }
  const f = fileName.toLowerCase();
  if (f.includes("bg_cs_pr")) return "プロローグ / 共通イベントCG";
  if (f.includes("bg_cs_abydos") || f.includes("vol1") || f.includes("v1")) return "メイン Vol.1 対策委員会編";
  if (f.includes("bg_cs_millennium") || f.includes("pavane")) return "メイン Vol.2 パヴァーヌ編";
  if (f.includes("bg_cs_trinity") || f.includes("gehenna") || f.includes("arius") || f.includes("eden"))
    return "メイン Vol.3 エデン条約編";
  if (f.includes("srt") || f.includes("rabbit")) return "メイン Vol.4 カルバノグの兎編";
  if (f.includes("final") || f.includes("pv") || f.includes("phrenapates")) return "メイン 最終編・PV";
  if (f.includes("hyakkiyako") || f.includes("hyakki")) return "メイン Vol.5 百花繚乱編";
  if (f.includes("highlander")) return "ハイランダー鉄道学園関連";
  if (f.includes("event") || f.includes("bg_cs_ev")) return "イベントストーリーCG";

  if (appearances.length > 0) {
    const first = appearances[0];
    if (first.category === "main") return `メイン：${first.volume || "その他"}`;
    if (first.category === "event") return "イベントストーリー";
    if (first.category === "bond") return "絆ストーリー";
    if (first.category === "mini") return "ミニストーリー";
    if (first.category === "group") return "グループストーリー";
  }
  return "その他";
}

async function checkHeadStatus(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        method: "HEAD",
        signal: AbortSignal.timeout(8000),
      });
      return res.status;
    } catch {
      // retry once on timeout/network hiccup
    }
  }
  return -1;
}

/**
 * Verify image URLs against WikiTide, switch to alt extensions on WikiTide when needed,
 * and point missing images to verified local static assets in public/images/gallery/.
 */
async function resolveMissingImageUrls(items, label) {
  let idx = 0;
  let switchedWikiAlt = 0;
  let switchedLocal = 0;
  const concurrency = 25;

  const findLocalGalleryFile = (id) => {
    for (const ext of ["jpg", "png", "webp", "jpeg"]) {
      const rel = `/images/gallery/${id}.${ext}`;
      const abs = path.join(process.cwd(), "public", "images", "gallery", `${id}.${ext}`);
      if (fs.existsSync(abs)) {
        return { url: rel, fileName: `${id}.${ext}` };
      }
    }
    return null;
  };

  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      const item = items[i];
      if (item.url.startsWith("/")) continue;

      const localHit = findLocalGalleryFile(item.id);
      if (localHit) {
        item.url = localHit.url;
        item.fileName = localHit.fileName;
        switchedLocal++;
        continue;
      }

      const wikiStatus = await checkHeadStatus(item.url);
      if (wikiStatus === 200) continue;

      for (const ext of ["png", "JPG", "PNG", "webp", "jpeg"]) {
        const altName = `${item.id}.${ext}`;
        if (altName === item.fileName) continue;
        const altUrl = getWikiFileUrlNode(altName);
        const st = await checkHeadStatus(altUrl);
        if (st === 200) {
          item.url = altUrl;
          item.fileName = altName;
          switchedWikiAlt++;
          break;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  console.log(
    `  Resolved ${label}: ${switchedLocal} local (/images/gallery), ${switchedWikiAlt} WikiTide alt-ext`
  );
}

async function main() {
  const SKIP_NETWORK = process.argv.includes("--skip-network");
  const wikiSpritesRaw = JSON.parse(fs.readFileSync("tools_work/jp_tables/wiki_sprites.json", "utf8"));
  const studentsCatalog = JSON.parse(fs.readFileSync("public/data/studentsCatalog.json", "utf8"));
  const enStudents = JSON.parse(fs.readFileSync("tools_work/jp_tables/students_en.min.json", "utf8"));
  const jpStudents = JSON.parse(fs.readFileSync("tools_work/jp_tables/students.min.json", "utf8"));
  const storiesDb = JSON.parse(fs.readFileSync("data/stories.json", "utf8"));

  // Base EN name -> JP name map from playable students
  const baseEnToJp = new Map([["Arisu", "アリス"]]);
  const baseNameToSchool = new Map();
  const playableJpNames = new Set();
  for (const id of Object.keys(jpStudents)) {
    const jp = jpStudents[id];
    const en = enStudents[id];
    if (jp && en) {
      const baseEn = en.Name.replace(/\s*\(.*?\)/g, "").trim();
      const baseJp = jp.Name.replace(/（.*?）|\(.*?\)/g, "").trim();
      if (!baseEnToJp.has(baseEn)) baseEnToJp.set(baseEn, baseJp);
    }
  }
  for (const st of studentsCatalog) {
    playableJpNames.add(st.name);
    playableJpNames.add(st.baseName);
    if (!baseNameToSchool.has(st.baseName)) {
      baseNameToSchool.set(st.baseName, st.school);
    }
  }

  // Valid base student & NPC names for appearing-student tagging on stills/popups
  const validStudentBaseNames = new Set(Object.values(NPC_JP_FALLBACK));
  for (const st of studentsCatalog) {
    if (st.baseName) validStudentBaseNames.add(st.baseName);
    if (st.name) validStudentBaseNames.add(st.name.replace(/[（(].*?[）)]/g, "").trim());
  }
  try {
    const csvLines = fs.readFileSync("data/students.csv", "utf8").split(/\r?\n/).slice(1);
    for (const l of csvLines) {
      const nm = (l.split(",")[0] || "").trim().replace(/[（(].*?[）)]/g, "").trim();
      if (nm) validStudentBaseNames.add(nm);
    }
  } catch {
    // ignore
  }
  for (const bad of ["先生", "地の文", "???", "？？？", "全員", "連邦生徒会", "生徒", "A", "B", "C"]) {
    validStudentBaseNames.delete(bad);
  }

  const normalizeTaggedStudentName = (rawName) => {
    const clean = String(rawName || "").trim();
    if (!clean) return "";
    if (clean.includes("シロコ＊テラー") || clean.includes("シロコ*テラー")) return "シロコ＊テラー";
    const base = clean.replace(/[（(].*?[）)]/g, "").trim();
    if (validStudentBaseNames.has(base)) return base;
    // Handle variants like "ホシノ HWS" or "ホシノ（臨戦）" or prefix matches
    for (const candidate of validStudentBaseNames) {
      if (candidate.length >= 2 && (base === candidate || base.startsWith(candidate + " "))) {
        return candidate;
      }
    }
    return "";
  };

  const stillCharMap = new Map();
  const addStillChar = (stillId, rawName) => {
    const norm = normalizeTaggedStudentName(rawName);
    if (!stillId || !norm) return;
    if (!stillCharMap.has(stillId)) stillCharMap.set(stillId, new Set());
    stillCharMap.get(stillId).add(norm);
  };

  // Pass A: Context scan over ScenarioScriptExcel_0..2 for BG_CS_* & popup_file_name rows
  try {
    const bgNameList = JSON.parse(fs.readFileSync("tools_work/jp_tables/ScenarioBGNameExcel.json", "utf8")).data_list;
    const bgNameMap = new Map(bgNameList.map((b) => [b.name, b]));
    const charNamesList = JSON.parse(
      fs.readFileSync("tools_work/jp_tables/ScenarioCharacterNameExcel.json", "utf8")
    ).data_list;
    const charNameLookup = buildCharacterNameLookup(charNamesList);

    const rowsByGroup = new Map();
    for (const idx of [0, 1, 2]) {
      const file = `tools_work/jp_tables/ScenarioScriptExcel_${idx}.json`;
      if (!fs.existsSync(file)) continue;
      for (const r of JSON.parse(fs.readFileSync(file, "utf8")).data_list) {
        if (!rowsByGroup.has(r.group_id)) rowsByGroup.set(r.group_id, []);
        rowsByGroup.get(r.group_id).push(r);
      }
    }

    const extractRowNames = (row) => {
      const names = [];
      for (const line of String(row.script_kr || "").split(/\r?\n/)) {
        const t = line.trim();
        let sp = "";
        if (t.startsWith("#na;")) sp = t.split(";")[1]?.trim() || "";
        else if (/^[1-5];/.test(t)) sp = t.split(";")[1]?.trim() || "";
        if (sp) {
          const resolved = charNameLookup.resolve(sp);
          if (resolved?.name_jp) names.push(resolved.name_jp);
        }
      }
      const lm = String(row.text_jp || "").match(/\[log=([^\]]+)\]/i);
      if (lm?.[1]) {
        const resolved = charNameLookup.resolve(lm[1].trim());
        if (resolved?.name_jp) names.push(resolved.name_jp);
      }
      return names;
    };

    for (const rows of rowsByGroup.values()) {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const targets = [];
        if (row.bg_name && bgNameMap.has(row.bg_name)) {
          const bgInfo = bgNameMap.get(row.bg_name);
          const base = bgInfo?.bg_file_name ? String(bgInfo.bg_file_name).split("/").pop() || "" : "";
          if (base && /_CS_/i.test(base)) targets.push(base);
        }
        if (row.popup_file_name && row.popup_file_name.trim()) {
          targets.push(row.popup_file_name.trim());
        }
        if (targets.length === 0) continue;

        const lo = Math.max(0, i - 8);
        const hi = Math.min(rows.length - 1, i + 18);
        for (let k = lo; k <= hi; k++) {
          if (k > i + 4 && rows[k].bg_name && bgNameMap.has(rows[k].bg_name)) {
            const nextBg = bgNameMap.get(rows[k].bg_name);
            const nextBase = nextBg?.bg_file_name ? String(nextBg.bg_file_name).split("/").pop() || "" : "";
            if (nextBase && nextBase !== targets[0] && !/^BG_(Black|White|Null|Transparent|Dummy)$/i.test(nextBase)) {
              break;
            }
          }
          for (const spName of extractRowNames(rows[k])) {
            for (const tId of targets) addStillChar(tId, spName);
          }
        }
      }
    }
  } catch (err) {
    console.warn("ScenarioScript still-character pass skipped:", err.message);
  }

  // Playable prefixes set
  const playablePrefixes = new Set(studentsCatalog.map((s) => s.spritePrefix.toLowerCase()));

  // Build spineId -> { speakers, affiliations, exprs, appearances } and imageSrc -> appearances from stories.json
  const spineUsageMap = new Map();
  const stillMap = new Map();
  const bgMap = new Map();

  for (const ep of storiesDb.episodes || []) {
    const epRef = {
      id: ep.id,
      category: ep.category,
      volume: ep.volume || "",
      chapter: ep.chapter || "",
      episodeNumber: ep.episodeNumber || "",
      title: ep.title || "",
    };

    const addAppearance = (map, key, extra) => {
      if (!map.has(key)) {
        map.set(key, { ...extra, appearances: [], seenEpIds: new Set() });
      }
      const rec = map.get(key);
      if (!rec.seenEpIds.has(ep.id)) {
        rec.seenEpIds.add(ep.id);
        rec.appearances.push(epRef);
      }
      return rec;
    };

    const epBlocks = ep.blocks || [];
    for (let bi = 0; bi < epBlocks.length; bi++) {
      const block = epBlocks[bi];
      if (block.type === "dialogue" && block.spineId) {
        const key = block.spineId.replace(/\s+/g, "_").toLowerCase();
        const rec = addAppearance(spineUsageMap, key, {
          speakers: new Map(),
          affiliations: new Map(),
          exprs: new Set(),
        });
        if (block.expr !== undefined && block.expr !== null && String(block.expr).trim() !== "") {
          const ex = String(block.expr).trim();
          rec.exprs.add(/^\d+$/.test(ex) ? ex.padStart(2, "0") : ex);
        }
        if (block.speaker) {
          rec.speakers.set(block.speaker, (rec.speakers.get(block.speaker) || 0) + 1);
        }
        if (block.affiliation) {
          rec.affiliations.set(block.affiliation, (rec.affiliations.get(block.affiliation) || 0) + 1);
        }
      } else if (block.type === "image" && block.src) {
        const src = block.src;
        const fileName = decodeURIComponent(src.split("/").pop() || src);
        const idNoExt = fileName.replace(/\.(jpg|jpeg|png|webp)$/i, "");
        const isStill = Boolean(block.isPopup) || src.includes("_CS_") || !fileName.startsWith("BG_");
        const targetMap = isStill ? stillMap : bgMap;
        const rec = addAppearance(targetMap, idNoExt, {
          id: idNoExt,
          fileName,
          url: src,
          alt: block.alt || "",
          isPopupFlag: Boolean(block.isPopup),
        });
        if (block.isPopup) rec.isPopupFlag = true;

        // Pass B: stories.json episode & bond character context tagging
        if (isStill) {
          if (ep.category === "bond" && ep.volume) {
            addStillChar(idNoExt, ep.volume);
          }
          const lo = Math.max(0, bi - 6);
          const hi = Math.min(epBlocks.length - 1, bi + 15);
          for (let k = lo; k <= hi; k++) {
            const nb = epBlocks[k];
            if (nb?.type === "dialogue" && nb.speaker) {
              addStillChar(idNoExt, nb.speaker);
            }
          }
        }
      }
    }
  }

  // Merge WikiTide BG_CS_PV* cuts, verified popups, and custom extracted PV cuts into stillMap
  const mergeExtraStill = (entry) => {
    if (!entry?.id || !entry?.url) return;
    if (!stillMap.has(entry.id)) {
      stillMap.set(entry.id, {
        id: entry.id,
        fileName: entry.fileName || `${entry.id}.png`,
        url: entry.url,
        alt: entry.id,
        isPopupFlag: entry.kind === "popup",
        customGroupLabel: entry.groupLabel || "",
        customCharacters: entry.characters || [],
        customMeta: entry.kind === "pv" ? { kind: "pv", pvGroup: entry.pvGroup, pvOrder: entry.pvOrder } : null,
        appearances: [],
        seenEpIds: new Set(),
      });
    } else if (entry.characters?.length) {
      const ex = stillMap.get(entry.id);
      ex.customCharacters = [...(ex.customCharacters || []), ...entry.characters];
    }
  };

  try {
    const wikiPv = JSON.parse(fs.readFileSync("src/lib/wikiPvStills.json", "utf8"));
    for (const p of wikiPv) mergeExtraStill(p);
  } catch {
    // ignore
  }
  try {
    const popMap = JSON.parse(fs.readFileSync("src/lib/popupImageMap.json", "utf8"));
    for (const [k, val] of Object.entries(popMap)) {
      const id = val.fileName.replace(/\.(jpg|jpeg|png|webp)$/i, "");
      const mEv = id.match(/^Event0[134]_([A-Za-z0-9_]+)$/i);
      const evChar =
        mEv &&
        (baseEnToJp.get(mEv[1].replace(/Hihumi/i, "Hifumi").replace(/Aris/i, "Arisu")) ||
          NPC_JP_FALLBACK[mEv[1]]);
      mergeExtraStill({
        id,
        fileName: val.fileName,
        url: val.url,
        kind: "popup",
        characters: evChar ? [evChar] : [],
      });
    }
  } catch {
    // ignore
  }
  try {
    const customPv = JSON.parse(fs.readFileSync("src/lib/customPvCuts.json", "utf8"));
    for (const p of customPv) mergeExtraStill(p);
  } catch {
    // ignore
  }

  // 1. Build galleryCharacters.json AND galleryMobs.json
  const galleryCharacters = [];
  const galleryMobs = [];
  const seenPrefixes = new Set();

  for (const sp of wikiSpritesRaw.sprites || []) {
    if (sp.Type === "PC") continue; // Skip already-playable PC variants
    const { prefix, sep, expressions, bgFile } = getSpriteNaming(sp);
    const prefixLower = prefix.toLowerCase();
    if (playablePrefixes.has(prefixLower)) continue;
    if (seenPrefixes.has(prefixLower)) continue;
    seenPrefixes.add(prefixLower);

    const usage =
      spineUsageMap.get(prefixLower) ||
      spineUsageMap.get((sp.Uid || "").replace(/\s+/g, "_").toLowerCase()) ||
      null;

    // Determine best Japanese speaker name & affiliation from stories.json
    let topSpeaker = "";
    if (usage && usage.speakers.size > 0) {
      topSpeaker = Array.from(usage.speakers.entries()).sort((a, b) => b[1] - a[1])[0][0];
    }
    let topAffiliation = "";
    if (usage && usage.affiliations.size > 0) {
      topAffiliation = Array.from(usage.affiliations.entries()).sort((a, b) => b[1] - a[1])[0][0];
    }
    const cleanTopAff = (topAffiliation || "").replace(/[\s\u00a0]+/g, " ").trim();
    const usableTopAff =
      cleanTopAff && cleanTopAff !== "???" && cleanTopAff !== "？？？" ? cleanTopAff : "";

    // Mobs / Enemies / Vehicles from wiki_sprites.json go into galleryMobs
    if (isMobOrEnemy(sp.Uid || "", sp.CharacterName || "")) {
      const mobMeta = MOB_JP_MAP[prefix] || MOB_JP_MAP[sp.Uid || ""] || MOB_JP_MAP[sp.CharacterName || ""];
      const baseJp = mobMeta?.name || topSpeaker || sp.CharacterName || sp.Uid;
      const variantJp = translateVariant(sp.CharacterVariant || "");
      const displayName = variantJp && !baseJp.includes(variantJp) ? `${baseJp}（${variantJp}）` : baseJp;

      galleryMobs.push({
        id: prefix,
        uid: sp.Uid || prefix,
        name: displayName,
        baseName: baseJp,
        variant: variantJp || "",
        rawCharName: sp.CharacterName || "",
        rawVariant: sp.CharacterVariant || "",
        category: mobMeta?.category || "enemy_boss",
        affiliation: mobMeta?.affiliation || usableTopAff || "敵・その他",
        spritePrefix: prefix,
        spriteSep: sep,
        expressions,
        bgFile,
        appearances: usage ? usage.appearances : [],
      });
      continue;
    }

    const baseJp =
      baseEnToJp.get(sp.CharacterName) ||
      NPC_JP_FALLBACK[sp.CharacterName] ||
      topSpeaker ||
      sp.CharacterName ||
      sp.Uid;
    const isExistingPlayableVariant =
      baseEnToJp.has(sp.CharacterName) || playableJpNames.has(baseJp);

    const variantJp = translateVariant(sp.CharacterVariant || "");
    const displayName = variantJp ? `${baseJp}（${variantJp}）` : baseJp;
    const schoolHint =
      baseNameToSchool.get(baseJp) ||
      usableTopAff ||
      NPC_AFFILIATION_FALLBACK[displayName] ||
      NPC_AFFILIATION_FALLBACK[baseJp] ||
      "NPC・所属不明";

    galleryCharacters.push({
      id: prefix,
      uid: sp.Uid || prefix,
      name: displayName,
      baseName: baseJp,
      variant: variantJp || "",
      rawCharName: sp.CharacterName || "",
      rawVariant: sp.CharacterVariant || "",
      category: isExistingPlayableVariant ? "unimpl_outfit" : "unimpl_student",
      affiliation: schoolHint,
      spritePrefix: prefix,
      spriteSep: sep,
      expressions,
      bgFile,
      appearances: usage ? usage.appearances : [],
    });
  }

  // Merge extra Mobs / Enemies / Bosses / Citizens from spritePortraitsData.json + verify primary URL 200
  const portraitsData = JSON.parse(fs.readFileSync("src/lib/spritePortraitsData.json", "utf8"));
  const portraitByPrefix = new Map();
  for (const val of Object.values(portraitsData)) {
    if (!val?.prefix) continue;
    const pl = val.prefix.toLowerCase();
    if (!portraitByPrefix.has(pl)) portraitByPrefix.set(pl, val);
  }

  const pendingMobCandidates = [];
  for (const [key, mobMeta] of Object.entries(MOB_JP_MAP)) {
    if (!key.includes("_") && !MOB_JP_MAP[key.replace(/\s+/g, "_")]) {
      // ok, handle normalized lookup
    }
    const prefixNorm = key.replace(/\s+/g, "_");
    const pl = prefixNorm.toLowerCase();
    if (seenPrefixes.has(pl) || playablePrefixes.has(pl)) continue;
    const pCfg = portraitByPrefix.get(pl);
    if (!pCfg) continue;
    seenPrefixes.add(pl);

    const sep = pCfg.sep || "_";
    const usage = spineUsageMap.get(pl) || null;
    const exprSet = new Set();
    if (pCfg.d) exprSet.add(String(pCfg.d));
    exprSet.add("00");
    if (usage && usage.exprs) {
      for (const ex of usage.exprs) exprSet.add(ex);
    }

    pendingMobCandidates.push({
      id: pCfg.prefix,
      uid: pCfg.prefix,
      name: mobMeta.name,
      baseName: mobMeta.name,
      variant: "",
      rawCharName: pCfg.prefix,
      rawVariant: "",
      category: mobMeta.category || "mob_student",
      affiliation: mobMeta.affiliation || "モブ・敵",
      spritePrefix: pCfg.prefix,
      spriteSep: sep,
      expressions: Array.from(exprSet).sort(),
      bgFile: null,
      appearances: usage ? usage.appearances : [],
    });
  }

  // Verify primary image exists on WikiTide (fallback to "01" or skip if 404), or reuse existing in --skip-network mode
  if (SKIP_NETWORK) {
    const existingMobsMap = new Map();
    try {
      const prevMobs = JSON.parse(fs.readFileSync("public/data/galleryMobs.json", "utf8"));
      for (const m of prevMobs) existingMobsMap.set(m.id, m);
    } catch {
      // ignore
    }
    for (const item of pendingMobCandidates) {
      const prev = existingMobsMap.get(item.id);
      if (prev) {
        if (Array.isArray(prev.expressions) && prev.expressions.length > 0) {
          item.expressions = prev.expressions;
        }
        galleryMobs.push(item);
      }
    }
  } else {
    for (let i = 0; i < pendingMobCandidates.length; i += 15) {
      const chunk = pendingMobCandidates.slice(i, i + 15);
      await Promise.all(
        chunk.map(async (item) => {
          const firstEx = item.expressions[0] || "00";
          const url0 = getWikiFileUrlNode(`${item.spritePrefix}${item.spriteSep}${firstEx}.png`);
          try {
            let res = await fetch(url0, { method: "HEAD", signal: AbortSignal.timeout(6000) });
            if (res.status === 200) {
              galleryMobs.push(item);
              return;
            }
            const url01 = getWikiFileUrlNode(`${item.spritePrefix}${item.spriteSep}01.png`);
            res = await fetch(url01, { method: "HEAD", signal: AbortSignal.timeout(6000) });
            if (res.status === 200) {
              item.expressions = ["01", ...item.expressions.filter((e) => e !== "00" && e !== "01")];
              galleryMobs.push(item);
            }
          } catch {
            // skip unreachable
          }
        })
      );
    }
  }

  // Guarantee strictly unique uid values across each sprite list (fixes React duplicate key errors e.g. 'Nao')
  const ensureUniqueUids = (arr) => {
    const used = new Set();
    for (const item of arr) {
      let cand = item.uid || item.spritePrefix;
      if (used.has(cand)) cand = item.spritePrefix || item.id;
      if (used.has(cand)) {
        let n = 2;
        while (used.has(`${cand}_${n}`)) n++;
        cand = `${cand}_${n}`;
      }
      item.uid = cand;
      used.add(cand);
    }
  };
  ensureUniqueUids(galleryCharacters);
  ensureUniqueUids(galleryMobs);

  // Default 50-on (Japanese name order)
  galleryCharacters.sort((a, b) => a.name.localeCompare(b.name, "ja"));
  galleryMobs.sort((a, b) => a.name.localeCompare(b.name, "ja"));

  // Pass C: Share characters across expression variants of the same still base + apply manual overrides
  const overrideCharMap = (() => {
    try {
      return JSON.parse(fs.readFileSync("src/lib/stillCharactersOverride.json", "utf8"));
    } catch {
      return {};
    }
  })();

  const charsByBaseGroup = new Map();
  for (const item of stillMap.values()) {
    const keys = [item.id, item.alt].filter(Boolean);
    const merged = new Set(item.customCharacters || []);
    for (const k of keys) {
      const s = stillCharMap.get(k) || stillCharMap.get(k.toLowerCase());
      if (s) for (const c of s) merged.add(c);
    }
    const baseKey = getStillVariantBaseKey(item.id);
    if (!charsByBaseGroup.has(baseKey)) charsByBaseGroup.set(baseKey, new Set());
    for (const c of merged) charsByBaseGroup.get(baseKey).add(c);
  }

  // Temporary toggle: set true to re-enable still character tagging/search in galleryStills.json
  const ENABLE_STILL_CHARACTER_TAGS = false;

  // 2. Build galleryStills.json
  const galleryStills = Array.from(stillMap.values()).map((item) => {
    const meta = item.customMeta || classifyStillMeta(item.id, item.fileName, item.isPopupFlag);
    const baseKey = getStillVariantBaseKey(item.id);
    const charSet = new Set(charsByBaseGroup.get(baseKey) || []);
    for (const ov of overrideCharMap[item.id] || overrideCharMap[baseKey] || []) {
      if (ov) charSet.add(ov);
    }
    const characters = Array.from(charSet).slice(0, 8);
    return {
      id: item.id,
      fileName: item.fileName,
      url: item.url,
      kind: meta.kind,
      ...(meta.pvGroup ? { pvGroup: meta.pvGroup } : {}),
      ...(typeof meta.pvOrder === "number" ? { pvOrder: meta.pvOrder } : {}),
      ...(ENABLE_STILL_CHARACTER_TAGS && characters.length > 0 ? { characters } : {}),
      groupLabel: item.customGroupLabel || inferImageGroup(item.fileName, item.appearances, meta),
      appearances: item.appearances,
    };
  });
  galleryStills.sort((a, b) => b.appearances.length - a.appearances.length || a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));

  // 3. Build galleryBackgrounds.json
  const galleryBackgrounds = Array.from(bgMap.values()).map((item) => ({
    id: item.id,
    fileName: item.fileName,
    url: item.url,
    groupLabel: inferImageGroup(item.fileName, item.appearances),
    appearances: item.appearances,
  }));
  galleryBackgrounds.sort((a, b) => b.appearances.length - a.appearances.length || a.fileName.localeCompare(b.fileName));

  if (SKIP_NETWORK) {
    console.log("Reusing previously verified stills & backgrounds URLs (--skip-network)...");
    const applyExistingUrls = (items, filePath) => {
      try {
        const prev = JSON.parse(fs.readFileSync(filePath, "utf8"));
        const byId = new Map(prev.map((x) => [x.id, x]));
        for (const item of items) {
          const hit = byId.get(item.id);
          if (hit?.url && hit?.fileName) {
            item.url = hit.url;
            item.fileName = hit.fileName;
          }
        }
      } catch {
        // ignore
      }
    };
    applyExistingUrls(galleryStills, "public/data/galleryStills.json");
    applyExistingUrls(galleryBackgrounds, "public/data/galleryBackgrounds.json");
  } else {
    console.log("Verifying stills & backgrounds CDN URLs...");
    await resolveMissingImageUrls(galleryStills, "stills");
    await resolveMissingImageUrls(galleryBackgrounds, "backgrounds");
  }

  const epTable = [];
  const epIdx = new Map();
  const compactItems = (arr) =>
    arr.map((it) => {
      const ids = (it.appearances || []).map((ep) => {
        if (!epIdx.has(ep.id)) {
          epIdx.set(ep.id, epTable.length);
          epTable.push(ep);
        }
        return epIdx.get(ep.id);
      });
      const { appearances, ...rest } = it;
      void appearances;
      return { ...rest, a: ids };
    });

  fs.mkdirSync("public/data", { recursive: true });
  fs.writeFileSync("public/data/galleryCharacters.json", JSON.stringify(compactItems(galleryCharacters)));
  fs.writeFileSync("public/data/galleryMobs.json", JSON.stringify(compactItems(galleryMobs)));
  fs.writeFileSync("public/data/galleryStills.json", JSON.stringify(compactItems(galleryStills)));
  fs.writeFileSync("public/data/galleryBackgrounds.json", JSON.stringify(compactItems(galleryBackgrounds)));
  fs.writeFileSync("public/data/galleryEpisodes.json", JSON.stringify(epTable));

  const s1 = (fs.statSync("public/data/galleryCharacters.json").size / 1024).toFixed(1);
  const sM = (fs.statSync("public/data/galleryMobs.json").size / 1024).toFixed(1);
  const s2 = (fs.statSync("public/data/galleryStills.json").size / 1024).toFixed(1);
  const s3 = (fs.statSync("public/data/galleryBackgrounds.json").size / 1024).toFixed(1);
  const sEp = (fs.statSync("public/data/galleryEpisodes.json").size / 1024).toFixed(1);

  console.log(`Generated galleryCharacters.json (${galleryCharacters.length} items, ${s1} KB)`);
  console.log(`  - unimpl_outfit: ${galleryCharacters.filter((c) => c.category === "unimpl_outfit").length}`);
  console.log(`  - unimpl_student: ${galleryCharacters.filter((c) => c.category === "unimpl_student").length}`);
  console.log(`Generated galleryMobs.json (${galleryMobs.length} items, ${sM} KB)`);
  console.log(`  - mob_student: ${galleryMobs.filter((c) => c.category === "mob_student").length}`);
  console.log(`  - enemy_boss: ${galleryMobs.filter((c) => c.category === "enemy_boss").length}`);
  console.log(`Generated galleryStills.json (${galleryStills.length} items, ${s2} KB)`);
  console.log(`Generated galleryBackgrounds.json (${galleryBackgrounds.length} items, ${s3} KB)`);
  console.log(`Generated galleryEpisodes.json (${epTable.length} shared episodes, ${sEp} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
