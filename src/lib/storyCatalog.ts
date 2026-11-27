export interface MainChapterDef {
  id: string;
  chapterTitle: string; // 例: "1章 対策委員会の奇妙な一日"
  modeType: number;
  subType: number;
  volumeId: number;
  chapterId: number;
}

export interface MainVolumeDef {
  id: string;
  volumeTitle: string; // 例: "Vol.1 対策委員会編"
  description?: string;
  chapters: MainChapterDef[];
}

export interface MainPartDef {
  partTitle: "第1部" | "最終編" | "第2部";
  volumes: MainVolumeDef[];
}

/**
 * ゲーム内のメインストーリー選択画面（第1部 / 最終編 / 第2部 ➔ 編 ➔ 章）に完全準拠した階層定義
 */
export const MAIN_STORY_HIERARCHY: MainPartDef[] = [
  {
    partTitle: "第1部",
    volumes: [
      {
        id: "p1-prologue",
        volumeTitle: "プロローグ",
        description: "先生が赴任した初日の記録です。",
        chapters: [
          {
            id: "p1-prologue-ch1",
            chapterTitle: "プロローグ",
            modeType: 6,
            subType: 2,
            volumeId: 1,
            chapterId: 1,
          },
        ],
      },
      {
        id: "p1-vol1",
        volumeTitle: "Vol.1 対策委員会編",
        description:
          "廃校の危機が迫っているアビドス高等学校。対策委員会と一緒に、学校を守りましょう！",
        chapters: [
          {
            id: "p1-v1-c1",
            chapterTitle: "1章 対策委員会の奇妙な一日",
            modeType: 1,
            subType: 2,
            volumeId: 1,
            chapterId: 1,
          },
          {
            id: "p1-v1-c2",
            chapterTitle: "2章 失ったもの、手放さなかったもの",
            modeType: 1,
            subType: 2,
            volumeId: 1,
            chapterId: 2,
          },
          {
            id: "p1-v1-c3",
            chapterTitle: "3章 夢が残した足跡",
            modeType: 1,
            subType: 2,
            volumeId: 1,
            chapterId: 3,
          },
        ],
      },
      {
        id: "p1-vol2",
        volumeTitle: "Vol.2 時計じかけの花のパヴァーヌ編",
        description:
          "ゲーム開発部が助けを求めています。約束の期限までに素晴らしいゲームを作らなければいけません。",
        chapters: [
          {
            id: "p1-v2-c1",
            chapterTitle: "1章 レトロチック・ロマン",
            modeType: 1,
            subType: 2,
            volumeId: 2,
            chapterId: 1,
          },
          {
            id: "p1-v2-c2",
            chapterTitle: "2章 友情と勇気と光のロマン",
            modeType: 1,
            subType: 2,
            volumeId: 2,
            chapterId: 2,
          },
        ],
      },
      {
        id: "p1-vol3",
        volumeTitle: "Vol.3 エデン条約編",
        description:
          "ゲヘナとトリニティ。憎み合っている両校は果たして和解できるのか……？",
        chapters: [
          {
            id: "p1-v3-c1",
            chapterTitle: "1章 補習授業、スタート！",
            modeType: 1,
            subType: 2,
            volumeId: 3,
            chapterId: 1,
          },
          {
            id: "p1-v3-c2",
            chapterTitle: "2章 不可能な証明",
            modeType: 1,
            subType: 2,
            volumeId: 3,
            chapterId: 2,
          },
          {
            id: "p1-v3-c3",
            chapterTitle: "3章 私たちの物語",
            modeType: 1,
            subType: 2,
            volumeId: 3,
            chapterId: 3,
          },
          {
            id: "p1-v3-c4",
            chapterTitle: "4章 忘れられた神々のためのキリエ",
            modeType: 1,
            subType: 2,
            volumeId: 3,
            chapterId: 4,
          },
        ],
      },
      {
        id: "p1-vol4",
        volumeTitle: "Vol.4 カルバノグの兎編",
        description:
          "一夜にして突然閉鎖してしまったSRT特殊学園。その新入生たちの運命は、この先どう転がっていくのか……？",
        chapters: [
          {
            id: "p1-v4-c1",
            chapterTitle: "1章 RABBIT小隊始動！",
            modeType: 1,
            subType: 2,
            volumeId: 4,
            chapterId: 1,
          },
          {
            id: "p1-v4-c2",
            chapterTitle: "2章 We Were RABBITs!",
            modeType: 1,
            subType: 2,
            volumeId: 4,
            chapterId: 2,
          },
        ],
      },
      {
        id: "p1-vol5",
        volumeTitle: "Vol.5 百花繚乱編",
        description:
          "解散の危機に瀕している百花繚乱調停委員会。彼女たちは、再び立ち上がることができるのでしょうか？",
        chapters: [
          {
            id: "p1-v5-c1",
            chapterTitle: "1章 いつかの芽吹きを待ち侘びて",
            modeType: 1,
            subType: 2,
            volumeId: 5,
            chapterId: 1,
          },
          {
            id: "p1-v5-c2",
            chapterTitle: "2章 孤独に花を咲かせんとする君へ",
            modeType: 1,
            subType: 2,
            volumeId: 5,
            chapterId: 2,
          },
        ],
      },
      {
        id: "p1-vol6",
        volumeTitle: "Vol.6 過ぎ去りし刻のオラトリオ編",
        description:
          "様々な出来事がアリウスを襲い、それでも学園に残り続けた生徒がいました。そんな子供たちに、先生は何を伝えられるのでしょうか？",
        chapters: [
          {
            id: "p1-v6-c1",
            chapterTitle: "1章 見えない私たちの境界線",
            modeType: 1,
            subType: 2,
            volumeId: 6,
            chapterId: 1,
          },
          {
            id: "p1-v6-c2",
            chapterTitle: "2章 あの刻に告げし決別",
            modeType: 1,
            subType: 2,
            volumeId: 6,
            chapterId: 2,
          },
          {
            id: "p1-v6-c3",
            chapterTitle: "3章 遺された未来のためのエクレシア",
            modeType: 1,
            subType: 2,
            volumeId: 6,
            chapterId: 3,
          },
        ],
      },
      {
        id: "final-ex-deca",
        volumeTitle: "Ex. デカグラマトン編",
        description:
          "未曾有の脅威、AI・デカグラマトンがキヴォトスに姿を現しました。その正体と目的は果たして何でしょうか？",
        chapters: [
          {
            id: "ex-deca-c1",
            chapterTitle: "1章 知恵の樹の預言者たち",
            modeType: 5,
            subType: 2,
            volumeId: 1,
            chapterId: 1,
          },
          {
            id: "ex-deca-c2",
            chapterTitle: "2章 炎の剣",
            modeType: 5,
            subType: 2,
            volumeId: 1,
            chapterId: 2,
          },
          {
            id: "ex-deca-c3",
            chapterTitle: "3章 不退転の意志",
            modeType: 5,
            subType: 2,
            volumeId: 1,
            chapterId: 3,
          },
        ],
      },
    ],
  },
  {
    partTitle: "最終編",
    volumes: [
      {
        id: "final-vol",
        volumeTitle: "Final. あまねく奇跡の始発点編",
        description:
          "日常に入った小さな亀裂 平穏な日々が崩れるのはあっという間で――",
        chapters: [
          {
            id: "final-c1",
            chapterTitle: "1章 シャーレ奪還作戦",
            modeType: 1,
            subType: 2,
            volumeId: 100,
            chapterId: 1,
          },
          {
            id: "final-c2",
            chapterTitle: "2章 虚妄のサンクトゥム攻略戦",
            modeType: 1,
            subType: 2,
            volumeId: 100,
            chapterId: 2,
          },
          {
            id: "final-c3",
            chapterTitle: "3章 アトラ・ハシースの箱舟占領戦",
            modeType: 1,
            subType: 2,
            volumeId: 100,
            chapterId: 3,
          },
          {
            id: "final-c4",
            chapterTitle: "4章 プレナパテス決戦",
            modeType: 1,
            subType: 2,
            volumeId: 100,
            chapterId: 4,
          },
        ],
      },
    ],
  },
  {
    partTitle: "第2部",
    volumes: [
      {
        id: "p2-prologue",
        volumeTitle: "プロローグ",
        description: "ある日を境に起こった、とある異変の記録です。",
        chapters: [
          {
            id: "p2-prologue-ch1",
            chapterTitle: "プロローグ",
            modeType: 6,
            subType: 3,
            volumeId: 1,
            chapterId: 1,
          },
        ],
      },
      {
        id: "p2-vol0",
        volumeTitle: "Vol.0 連邦生徒会編",
        description:
          "連邦生徒会の首席行政官であるリンは、今日も激務に追われています。",
        chapters: [
          {
            id: "p2-v0-c1",
            chapterTitle: "1章 アーモンドの花咲く春の日に",
            modeType: 1,
            subType: 3,
            volumeId: 1,
            chapterId: 1,
          },
        ],
      },
      {
        id: "p2-vol1",
        volumeTitle: "Vol.1 炎と影編",
        description:
          "自由と混沌のゲヘナ学園に、秩序をもたらす変革の風が吹き始める。",
        chapters: [
          {
            id: "p2-v1-c1",
            chapterTitle: "1章 ゲヘナを再び偉大に！",
            modeType: 1,
            subType: 3,
            volumeId: 2,
            chapterId: 1,
          },
          {
            id: "p2-v1-c2",
            chapterTitle: "2章 炎となる私たち",
            modeType: 1,
            subType: 3,
            volumeId: 2,
            chapterId: 2,
          },
        ],
      },
      {
        id: "p2-vol2",
        volumeTitle: "Vol.2 オデュッセイア編",
        description:
          "オデュッセイア海洋高等学校の船団がD.U.に帰港しました！オデュッセイアの生徒が海から持ち帰った知らせとは、いったい何なのでしょうか？",
        chapters: [
          {
            id: "p2-v2-c1",
            chapterTitle: "1章 瞳に映る水平線",
            modeType: 1,
            subType: 3,
            volumeId: 3,
            chapterId: 1,
          },
        ],
      },
      {
        id: "p2-ex-fulllink",
        volumeTitle: "Ex. ロア追跡編",
        description:
          "キヴォトス各地で発生している、正体不明の特異現象「ロア」。",
        chapters: [
          {
            id: "p2-ex-c1",
            chapterTitle: "1章 第1章",
            modeType: 5,
            subType: 3,
            volumeId: 1,
            chapterId: 1,
          },
          {
            id: "p2-ex-c2",
            chapterTitle: "2章 第2章",
            modeType: 5,
            subType: 3,
            volumeId: 1,
            chapterId: 2,
          },
          {
            id: "p2-ex-c3",
            chapterTitle: "3章 第3章",
            modeType: 5,
            subType: 3,
            volumeId: 1,
            chapterId: 3,
          },
        ],
      },
    ],
  },
];

/** グループストーリー（mode_type=2, sub_type=1）の公式タイトル辞書（volume_id -> 部活名） */
export const GROUP_STORY_NAMES: Record<number, string> = {
  1: "美食研究会",
  2: "C&C (Cleaning&Clearing)",
  3: "便利屋68",
  4: "エンジニア部",
  5: "ヴェリタス",
  6: "給食部",
  7: "救護騎士団",
  8: "正義実現委員会",
  9: "風紀委員会",
  10: "放課後スイーツ部",
  11: "対策委員会",
  12: "レッドウィンター事務局",
  13: "お祭り運営委員会",
  14: "修行部",
  15: "ゲーム開発部",
  16: "梅花園",
  17: "生活安全局",
  18: "227号特別クラス",
  19: "忍術研究部",
  20: "RABBIT小隊",
  21: "セミナー",
  22: "陰陽部",
  23: "トレーニング部",
  24: "玄龍門・山海経",
  25: "温泉開発部",
  26: "ティーパーティー",
  27: "オカルト研究会",
};

/** ミニストーリー（mode_type=4, sub_type=1）の公式タイトル辞書（volume_id -> タイトル） */
export const MINI_STORY_NAMES: Record<number, string> = {
  1: "万魔殿のレッドウィンター巡回録",
  2: "テルマエ・アカエ",
  3: "キララとエリカのキラキラな日",
  4: "ハイランダー鉄道学園の運行日誌",
  5: "主なきプレゼント",
  6: "とある2月の記録",
  7: "美食とクッキー、そして救護",
  8: "出会いは突然に",
  9: "何にも縛られぬ者たち",
  10: "されど寮監隊は走り続ける",
  11: "手動期の終り",
  12: "監原ミスズの憂鬱",
  13: "ON AIR：ゲヘナ",
  14: "一人では咲かない雑草",
  15: "薬屋の彷徨い",
  16: "イブキ家出事件",
  17: "竜宮への道",
  18: "183 vs 227",
};

export interface EventStoryDef {
  eventId: number;
  title: string;
  prefixes: number[];
  /** group_id フィルタ（10009のバレンタイン/ワカモ分割用など） */
  includeGroupIds?: number[];
  excludeGroupIds?: number[];
  /** ミニゲームストーリーとして「ミニゲームストーリー」タブ配下に格納する group_id 判定 */
  minigameMinGroupId?: number;
  extraMinigamePrefixes?: number[];
}

/**
 * イベントストーリー一覧（古い順 ➔ 新しい順、ゲーム内イベント一覧準拠）
 * ※メインストーリー側に統合されている特殊作戦（デカグラマトン・箱舟・ロア・鋼鉄大陸）は除外
 */
export const EVENT_STORY_CATALOG: EventStoryDef[] = [
  { eventId: 10000, title: "桜花爛漫お祭り騒ぎ！ ～空に徒花 地に忍び～", prefixes: [10000] },
  { eventId: 10001, title: "革命のイワン・クパーラ ～髭とプリンとレッドウィンター～", prefixes: [10001] },
  { eventId: 10002, title: "夏空のウィッシュリスト", prefixes: [10002] },
  { eventId: 10003, title: "ヒナ委員長のなつやすみっ！", prefixes: [10003], minigameMinGroupId: 10003110 },
  { eventId: 10004, title: "ネバーランドでつかまえて", prefixes: [10004] },
  { eventId: 10005, title: "船上のバニーチェイサー", prefixes: [10005] },
  { eventId: 10006, title: "初音ミクのスペシャルライブ in キヴォトス ～リハーサル編～", prefixes: [10006] },
  { eventId: 10007, title: "227号温泉郷の運営記録！ ～白い吐息は寄り添って～", prefixes: [10007] },
  { eventId: 10008, title: "新春狂想曲 第68番", prefixes: [10008] },
  {
    eventId: 100090,
    title: "シャーレのハッピー♡バレンタインパトロール",
    prefixes: [10009],
    excludeGroupIds: [
      10009010, 10009015, 10009020, 10009025, 10009030, 10009035,
      10009040, 10009045, 10009050, 10009055, 10009060, 10009065,
    ],
  },
  {
    eventId: 100091,
    title: "狐坂ワカモの沈黙と祝宴",
    prefixes: [10009],
    includeGroupIds: [
      10009010, 10009015, 10009020, 10009025, 10009030, 10009035,
      10009040, 10009045, 10009050, 10009055, 10009060, 10009065,
    ],
  },
  { eventId: 10010, title: "どたばたシスターと古書館の魔術師", prefixes: [10010] },
  { eventId: 10011, title: "不忍ノ心", prefixes: [10011] },
  { eventId: 10012, title: "アビドスリゾート復旧対策委員会", prefixes: [10012] },
  { eventId: 10013, title: "出張！百夜堂海の家FC計画", prefixes: [10013] },
  { eventId: 10014, title: "放課後スイーツ物語 ～甘い秘密と銃撃戦～", prefixes: [10014] },
  { eventId: 10015, title: "ON YOUR MARK @ MILLENNIUM ～キヴォトス晄輪大祭～", prefixes: [10015] },
  { eventId: 10016, title: "Get Set, Go! ～キヴォトス晄輪大祭～", prefixes: [10016] },
  { eventId: 10017, title: "聖堂のメリークリスマス ～救護騎士団の贈り物～", prefixes: [10017] },
  { eventId: 10018, title: "喰積の 前にいささか ～一番勝負～", prefixes: [10018] },
  { eventId: 10022, title: "復旧作業：D.U.シラトリ区", prefixes: [10022] },
  { eventId: 10023, title: "白亜の予告状 ～虚飾の館と美学の在り処～", prefixes: [10023] },
  { eventId: 10024, title: "龍武同舟 ～思い描くは、ひとつの未来～", prefixes: [10024] },
  { eventId: 10025, title: "夏の特殊作戦！RABBIT小隊と消えたエビの謎", prefixes: [10025] },
  { eventId: 10026, title: "隠されし遺産を求めて ～トリニティの課外活動～", prefixes: [10026] },
  { eventId: 10027, title: "学漫同人物語 ～2人が求める最終回～", prefixes: [10027] },
  { eventId: 10028, title: "Trip-Trap-Train", prefixes: [10028] },
  { eventId: 10029, title: "とある科学の青春記録", prefixes: [10029] },
  { eventId: 10030, title: "（電脳）新春行進曲", prefixes: [10030] },
  { eventId: 10031, title: "陽ひらく彼女たちの小夜曲", prefixes: [10031] },
  { eventId: 10032, title: "0068 オペラより愛をこめて！", prefixes: [10032] },
  { eventId: 10033, title: "にぎにぎと ゆきゆきて", prefixes: [10033] },
  {
    eventId: 10034,
    title: "-ive aLIVE!",
    prefixes: [10034],
    minigameMinGroupId: 10034110,
    extraMinigamePrefixes: [11034, 11134, 11234, 11334, 11434],
  },
  { eventId: 10035, title: "Say-Bing!", prefixes: [10035] },
  { eventId: 10036, title: "Sheside outside", prefixes: [10036], minigameMinGroupId: 10036120 },
  { eventId: 10037, title: "月華夢騒", prefixes: [10037] },
  { eventId: 10038, title: "五塵来降", prefixes: [10038] },
  { eventId: 10039, title: "Serenade Promenade", prefixes: [10039] },
  { eventId: 10040, title: "秘密のミッドナイトパーティー ～オニの手は鐘と共に～", prefixes: [10040] },
  { eventId: 10041, title: "Code: BOX ミレニアムに迫る影 ～一つの問いと二つの答え～", prefixes: [10041] },
  { eventId: 10042, title: "パンデミック・ハザード ～奇跡の一枚～", prefixes: [10042] },
  { eventId: 10043, title: "プレイボール！ ～目指せ！満塁ホームラン～", prefixes: [10043] },
  { eventId: 10044, title: "ハイランダー鉄道爆走事件 ～そして列車はなくなった～", prefixes: [10044] },
  { eventId: 10045, title: "百ヨリ出ズル一輪ノ ～いざ尋常に、水上勝負～", prefixes: [10045] },
  { eventId: 10046, title: "夏空のやくそく", prefixes: [10046], minigameMinGroupId: 10046100 },
  { eventId: 10047, title: "我らオカルト研究会！ ～学院の不思議と古の呪文～", prefixes: [10047] },
  { eventId: 10048, title: "誰が為の芸術 ～偽飾の絵画と美学の行方～", prefixes: [10048] },
  { eventId: 10049, title: "魔法少女ヘヴィキャリバー ～エラの野望と正義の資格～", prefixes: [10049] },
  { eventId: 10050, title: "冬空の文芸復興 ～健全なる文化の交流について～", prefixes: [10050] },
  { eventId: 10051, title: "不忍ノ道 ～ファッションショー警護任務！の巻～", prefixes: [10051] },
  { eventId: 10052, title: "鋼鉄大陸攻略戦", prefixes: [10052] },
  { eventId: 10053, title: "キヴォトス・未解決ミステリー ～春を待つツチノコ大調査～", prefixes: [10053] },
  { eventId: 10054, title: "嵐過天晴", prefixes: [10054] },
  { eventId: 10055, title: "出航！万魔殿 ～マコト総統の華麗なる日常～", prefixes: [10055], minigameMinGroupId: 10055140 },
  { eventId: 10056, title: "DIVE into OCEAN！", prefixes: [10056] },
  { eventId: 10057, title: "It's our Engine! ～183号を脱出せよ！～", prefixes: [10057] },
  { eventId: 10058, title: "Start Your Engines! ～183号よ永遠に！～", prefixes: [10058] },
  { eventId: 10059, title: "踊らされし芸術 ～象牙の塔と招かれざる客～", prefixes: [10059] },
];

