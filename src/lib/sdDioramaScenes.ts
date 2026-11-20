export interface DioramaActorPreset {
  id: string;
  name: string;
  studentId?: number;
  modelFile: string;
  animation: string;
  time: number;
  x: number;
  y?: number;
  z: number;
  rotationY: number; // radians; 0 faces +Z, PI/2 faces +X, -PI/2 faces -X
  scale?: number;
  autoSequence?: string[];
}

export interface DioramaCutPreset {
  id: string;
  label: string;
  caption: string;
  stageTheme: "tactical" | "studio" | "cafe";
  bgImageUrl?: string;
  clashFx?: boolean;
  cameraPos?: [number, number, number];
  cameraTarget?: [number, number, number];
  actors: DioramaActorPreset[];
}

export interface DioramaScenePreset {
  id: string;
  title: string;
  chapterTag: string;
  description: string;
  cutsceneIds: string[];
  cuts: DioramaCutPreset[];
}

export const SD_DIORAMA_SCENES: DioramaScenePreset[] = [
  {
    id: "hoshino-vs-hina",
    title: "ホシノ vs ヒナ 激戦",
    chapterTag: "Vol.1 対策委員会編 第3章",
    description:
      "列車制御室および廃墟での小鳥遊ホシノと空崎ヒナの直接対決を、ポーズ停止した 360° 立体ジオラマとして切り出しています。",
    cutsceneIds: [
      "ScCutScene/ScCutScene_13000_01",
      "ScCutScene/ScCutScene_13000_02",
      "ScCutScene/ScCutScene_13000_03",
    ],
    cuts: [
      {
        id: "cut-confrontation",
        label: "カット①：制御室での対峙",
        caption: "号令とともに距離を取り合い対峙する二人の緊張の瞬間",
        stageTheme: "tactical",
        bgImageUrl:
          "https://static.wikitide.net/bluearchivewiki/2/28/BG_TrainControlRoomBack.jpg",
        clashFx: false,
        cameraPos: [0.4, 1.35, 3.6],
        cameraTarget: [0, 0.55, 0],
        actors: [
          {
            id: "hoshino",
            name: "ホシノ（臨戦）",
            studentId: 10098,
            modelFile: "Hoshino (Battle).glb",
            animation: "01_Normal_Callsign",
            time: 0.6,
            x: -0.95,
            z: 0.12,
            rotationY: Math.PI / 2,
            autoSequence: [
              "01_Normal_Callsign",
              "01_Normal_Idle",
              "01_Normal_Attack_Start",
              "01_Normal_Attack_Ing",
              "01_Exs",
            ],
          },
          {
            id: "hina",
            name: "ヒナ",
            studentId: 10004,
            modelFile: "Hina.glb",
            animation: "Normal_Callsign",
            time: 0.65,
            x: 0.95,
            z: -0.12,
            rotationY: -Math.PI / 2,
            autoSequence: [
              "Normal_Callsign",
              "Normal_Idle",
              "Normal_Attack_Start",
              "Normal_Attack_Ing",
              "Exs",
            ],
          },
        ],
      },
      {
        id: "cut-clash",
        label: "カット②：盾突撃 vs 圧倒的火力",
        caption: "盾を構えて迫るホシノと、重機関銃で迎撃するヒナの激しい攻防",
        stageTheme: "tactical",
        bgImageUrl:
          "https://static.wikitide.net/bluearchivewiki/9/99/BG_TrainControlRoomFront_Ruin.jpg",
        clashFx: true,
        cameraPos: [0.0, 1.25, 3.3],
        cameraTarget: [0, 0.52, 0],
        actors: [
          {
            id: "hoshino",
            name: "ホシノ（臨戦）",
            studentId: 10098,
            modelFile: "Hoshino (Battle).glb",
            animation: "01_Exs",
            time: 0.95,
            x: -0.78,
            z: 0.05,
            rotationY: Math.PI / 2,
            autoSequence: [
              "01_Exs",
              "01_Normal_Attack_Start",
              "01_Normal_Attack_Ing",
              "01_Normal_Reload",
            ],
          },
          {
            id: "hina",
            name: "ヒナ",
            studentId: 10004,
            modelFile: "Hina.glb",
            animation: "Normal_Attack_Ing",
            time: 0.25,
            x: 0.85,
            z: -0.05,
            rotationY: -Math.PI / 2,
            autoSequence: [
              "Normal_Attack_Ing",
              "Normal_Attack_End",
              "Normal_Reload",
              "Exs",
            ],
          },
        ],
      },
      {
        id: "cut-climax",
        label: "カット③：至近距離の決着",
        caption: "全力のEXスキルと砲撃が真正面からぶつかり合うクライマックス",
        stageTheme: "tactical",
        bgImageUrl:
          "https://static.wikitide.net/bluearchivewiki/9/9a/BG_TrainCabin_Night.jpg",
        clashFx: true,
        cameraPos: [-0.9, 1.15, 2.95],
        cameraTarget: [0, 0.52, 0],
        actors: [
          {
            id: "hoshino-orig",
            name: "ホシノ",
            studentId: 10005,
            modelFile: "Hoshino.glb",
            animation: "Exs",
            time: 1.05,
            x: -0.68,
            z: 0.08,
            rotationY: Math.PI / 2,
            autoSequence: [
              "Exs",
              "Stand_Callsign",
              "Normal_Attack_Start",
              "Normal_Attack_Ing",
            ],
          },
          {
            id: "hina-exs",
            name: "ヒナ",
            studentId: 10004,
            modelFile: "Hina.glb",
            animation: "Exs",
            time: 1.1,
            x: 0.72,
            z: -0.08,
            rotationY: -Math.PI / 2,
            autoSequence: [
              "Exs",
              "Normal_Attack_Ing",
              "Normal_Reload",
              "Victory_End",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "decagrammaton-gdd",
    title: "ゲーム開発部 ＆ リオ 共闘戦線",
    chapterTag: "特殊作戦・デカグラマトン編",
    description:
      "廃墟都市の前線で陣形を組むゲーム開発部（ユズ・モモイ・ミドリ）とリオの 4 名同時配置ジオラマです。",
    cutsceneIds: ["ScCutScene/ScCutScene_90002000_01"],
    cuts: [
      {
        id: "cut-formation",
        label: "カット①：臨戦フォーメーション展開",
        caption: "号令のもと一斉に射撃態勢に入るゲーム開発部とリオ",
        stageTheme: "tactical",
        bgImageUrl:
          "https://static.wikitide.net/bluearchivewiki/1/15/BG_DemolitionCity.jpg",
        clashFx: false,
        cameraPos: [0.3, 1.45, 4.1],
        cameraTarget: [0, 0.55, 0],
        actors: [
          {
            id: "rio",
            name: "リオ（臨戦）",
            studentId: 20041,
            modelFile: "Rio (Battle).glb",
            animation: "Normal_Callsign",
            time: 0.55,
            x: -1.15,
            z: -0.25,
            rotationY: Math.PI * 0.15,
            autoSequence: [
              "Normal_Callsign",
              "Normal_Attack_Start",
              "Normal_Attack_Ing",
              "Normal_Reload",
              "Exs",
            ],
          },
          {
            id: "yuzu",
            name: "ユズ",
            studentId: 10018,
            modelFile: "Yuzu.glb",
            animation: "Normal_Attack_Start",
            time: 0.35,
            x: -0.35,
            z: 0.25,
            rotationY: Math.PI * 0.05,
            autoSequence: [
              "Normal_Attack_Start",
              "Normal_Attack_Ing",
              "Normal_Reload",
              "Exs",
              "Normal_Callsign",
            ],
          },
          {
            id: "momoi",
            name: "モモイ",
            studentId: 13011,
            modelFile: "Momoi.glb",
            animation: "Normal_Attack_Ing",
            time: 0.2,
            x: 0.42,
            z: 0.15,
            rotationY: -Math.PI * 0.05,
            autoSequence: [
              "Normal_Attack_Ing",
              "Normal_Reload",
              "Exs",
              "Normal_Callsign",
              "Normal_Attack_Start",
            ],
          },
          {
            id: "midori",
            name: "ミドリ",
            studentId: 10016,
            modelFile: "Midori.glb",
            animation: "Normal_Attack_Ing",
            time: 0.2,
            x: 1.15,
            z: -0.15,
            rotationY: -Math.PI * 0.12,
            autoSequence: [
              "Normal_Attack_Ing",
              "Normal_Reload",
              "Exs",
              "Normal_Callsign",
              "Normal_Attack_Start",
            ],
          },
        ],
      },
      {
        id: "cut-exs-burst",
        label: "カット②：EXスキル一斉発動",
        caption: "各自のEXモーションを決める決めポーズ",
        stageTheme: "tactical",
        bgImageUrl:
          "https://static.wikitide.net/bluearchivewiki/1/15/BG_DemolitionCity.jpg",
        clashFx: true,
        cameraPos: [-0.4, 1.35, 4.0],
        cameraTarget: [0, 0.55, 0],
        actors: [
          {
            id: "rio",
            name: "リオ（臨戦）",
            studentId: 20041,
            modelFile: "Rio (Battle).glb",
            animation: "Exs",
            time: 1.0,
            x: -1.1,
            z: -0.15,
            rotationY: Math.PI * 0.12,
            autoSequence: ["Exs", "Normal_Attack_Ing", "Victory_Start", "Victory_End"],
          },
          {
            id: "yuzu",
            name: "ユズ",
            studentId: 10018,
            modelFile: "Yuzu.glb",
            animation: "Exs",
            time: 0.9,
            x: -0.35,
            z: 0.25,
            rotationY: 0,
            autoSequence: ["Exs", "Normal_Attack_Ing", "Victory_Start", "Victory_End"],
          },
          {
            id: "momoi",
            name: "モモイ",
            studentId: 13011,
            modelFile: "Momoi.glb",
            animation: "Exs",
            time: 0.85,
            x: 0.4,
            z: 0.2,
            rotationY: 0,
            autoSequence: ["Exs", "Normal_Attack_Ing", "Victory_Start", "Victory_End"],
          },
          {
            id: "midori",
            name: "ミドリ",
            studentId: 10016,
            modelFile: "Midori.glb",
            animation: "Exs",
            time: 0.85,
            x: 1.1,
            z: -0.1,
            rotationY: -Math.PI * 0.12,
            autoSequence: ["Exs", "Normal_Attack_Ing", "Victory_Start", "Victory_End"],
          },
        ],
      },
    ],
  },
  {
    id: "hyakkaryouran-battle",
    title: "百花繚乱 共闘",
    chapterTag: "Vol.5 百花繚乱編",
    description:
      "夜の百鬼夜行を駆けるナグサ・レンゲ・ユカリの 3 名共闘ジオラマです（対峙相手のボスモデルは未収録のため味方共闘カットで構成）。",
    cutsceneIds: ["ScCutScene/ScCutScene_52000_01"],
    cuts: [
      {
        id: "cut-combat",
        label: "カット①：抜刀と狙撃",
        caption: "それぞれの得物を構えて前線へ踏み出す百花繚乱メンバー",
        stageTheme: "tactical",
        bgImageUrl:
          "https://static.wikitide.net/bluearchivewiki/4/42/BG_HyakkiyakoFestivalRoad_Night.jpg",
        clashFx: false,
        cameraPos: [0.3, 1.35, 3.65],
        cameraTarget: [0, 0.55, 0],
        actors: [
          {
            id: "nagusa",
            name: "ナグサ",
            studentId: 10119,
            modelFile: "Nagusa.glb",
            animation: "Normal_Attack_Ing",
            time: 0.25,
            x: -0.95,
            z: 0.05,
            rotationY: Math.PI * 0.14,
            autoSequence: [
              "Normal_Attack_Ing",
              "Normal_Reload",
              "Exs",
              "Normal_Attack_Start",
            ],
          },
          {
            id: "renge",
            name: "レンゲ",
            studentId: 10082,
            modelFile: "Renge.glb",
            animation: "Exs",
            time: 0.9,
            x: 0,
            z: 0.25,
            rotationY: 0,
            autoSequence: [
              "Exs",
              "Normal_Attack_Start",
              "Normal_Attack_Ing",
              "Normal_Reload",
            ],
          },
          {
            id: "yukari",
            name: "ユカリ",
            studentId: 10081,
            modelFile: "Yukari.glb",
            animation: "Normal_Attack_Start",
            time: 0.45,
            x: 0.95,
            z: -0.05,
            rotationY: -Math.PI * 0.14,
            autoSequence: [
              "Normal_Attack_Start",
              "Normal_Attack_Ing",
              "Normal_Reload",
              "Exs",
            ],
          },
        ],
      },
      {
        id: "cut-victory",
        label: "カット②：勝利・並び立ち",
        caption: "戦いを終えて息を整える勝利ポーズ",
        stageTheme: "studio",
        bgImageUrl:
          "https://static.wikitide.net/bluearchivewiki/4/42/BG_HyakkiyakoFestivalRoad_Night.jpg",
        clashFx: false,
        cameraPos: [0, 1.25, 3.5],
        cameraTarget: [0, 0.55, 0],
        actors: [
          {
            id: "nagusa",
            name: "ナグサ",
            studentId: 10119,
            modelFile: "Nagusa.glb",
            animation: "Victory_End",
            time: 0.5,
            x: -0.95,
            z: 0,
            rotationY: Math.PI * 0.08,
            autoSequence: ["Victory_Start", "Victory_End", "Formation_Idle", "Cafe_Idle"],
          },
          {
            id: "renge",
            name: "レンゲ",
            studentId: 10082,
            modelFile: "Renge.glb",
            animation: "Victory_End",
            time: 0.5,
            x: 0,
            z: 0.2,
            rotationY: 0,
            autoSequence: ["Victory_Start", "Victory_End", "Formation_Idle", "Cafe_Idle"],
          },
          {
            id: "yukari",
            name: "ユカリ",
            studentId: 10081,
            modelFile: "Yukari.glb",
            animation: "Victory_End",
            time: 0.5,
            x: 0.95,
            z: 0,
            rotationY: -Math.PI * 0.08,
            autoSequence: ["Victory_Start", "Victory_End", "Formation_Idle", "Cafe_Idle"],
          },
        ],
      },
    ],
  },
  {
    id: "cafe-moment",
    title: "カフェ特別ジオラマ：ホシノ ＆ ヒナ（ドレス）",
    chapterTag: "特別ピックアップ",
    description:
      "温かいカフェ空間でくつろぐホシノとドレス姿のヒナを 360° 眺められる特別ジオラマです。",
    cutsceneIds: [],
    cuts: [
      {
        id: "cut-cafe",
        label: "カット①：カフェのひととき",
        caption: "なでなで反応のホシノと穏やかに佇むヒナ（ドレス）",
        stageTheme: "cafe",
        bgImageUrl:
          "https://static.wikitide.net/bluearchivewiki/f/f6/BG_DessertCafe.jpg",
        clashFx: false,
        cameraPos: [0.35, 1.15, 2.9],
        cameraTarget: [0, 0.5, 0],
        actors: [
          {
            id: "hoshino",
            name: "ホシノ",
            studentId: 10005,
            modelFile: "Hoshino.glb",
            animation: "Cafe_Reaction",
            time: 0.65,
            x: -0.62,
            z: 0.08,
            rotationY: Math.PI * 0.14,
            autoSequence: ["Cafe_Reaction", "Cafe_Idle", "Cafe_Walk"],
          },
          {
            id: "hina-dress",
            name: "ヒナ（ドレス）",
            studentId: 10086,
            modelFile: "Hina (Dress).glb",
            animation: "Cafe_Idle",
            time: 0.5,
            x: 0.62,
            z: -0.05,
            rotationY: -Math.PI * 0.14,
            autoSequence: ["Cafe_Idle", "Cafe_Walk", "Cafe_Reaction"],
          },
        ],
      },
    ],
  },
];

export function findDioramaSceneByCutsceneId(
  cutsceneId?: string
): DioramaScenePreset | null {
  if (!cutsceneId) return null;
  const normalized = cutsceneId.trim();
  const baseName = normalized.split("/").pop() || normalized;
  return (
    SD_DIORAMA_SCENES.find((sc) =>
      sc.cutsceneIds.some(
        (cid) => cid === normalized || cid.split("/").pop() === baseName
      )
    ) || null
  );
}
