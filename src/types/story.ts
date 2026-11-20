export type StoryCategory = "main" | "event" | "bond" | "mini" | "group";

export interface DialogueBlock {
  id: string;
  type: "dialogue";
  speaker: string;
  affiliation?: string;
  text: string;
  /** 立ち絵・表情差分アイコン用のWikiスプライト識別子（例: "Erika", "Shiroko"） */
  spineId?: string;
  /** 表情番号（例: "01", "02", "08", "99"） */
  expr?: string;
}

export interface BGMBlock {
  id: string;
  type: "bgm";
  title: string;
  src?: string;
  duration?: string;
}

export interface SEBlock {
  id: string;
  type: "se";
  title: string;
  src?: string;
}

export interface ImageBlock {
  id: string;
  type: "image";
  src: string;
  alt?: string;
  caption?: string;
  /** シナリオの背景画像（BG_...）である場合 true */
  isBackground?: boolean;
  /** シナリオ内のミニスチル・ポップアップ画像（popup_file_name）である場合 true */
  isPopup?: boolean;
}

export interface CutsceneParticipant {
  name: string;
  charId?: number;
  avatarUrl?: string;
}

export interface CutsceneBlock {
  id: string;
  type: "cutscene";
  cutsceneKind: "timeline" | "video";
  cutsceneId: string;
  subKind?: "battle_sd" | "sc" | "mv" | "ed" | "pv";
  title: string;
  description?: string;
  videoPath?: string;
  videoUrl?: string;
  seList?: string[];
  keyframes?: string[];
  participants?: CutsceneParticipant[];
}

export interface DividerBlock {
  id: string;
  type: "divider";
  label?: string;
}

export interface ChoiceOption {
  id: string;
  label: string;
  blocks: StoryBlock[];
}

export interface ChoiceBlock {
  id: string;
  type: "choice";
  prompt?: string; // Default "Reply"
  options: ChoiceOption[];
}

/** MomoTalk内の個別メッセージまたは先生の返信分岐 */
export interface MomoTalkStudentMessage {
  id: string;
  role: "student";
  speaker: string;
  avatarUrl?: string;
  /** 1回の発言で連続して送られてくる吹き出し（1つ目にアイコンと名前がつき、2つ目以降は吹き出しのみ連なる） */
  bubbles: string[];
}

export interface MomoTalkSenseiOption {
  id: string;
  /** 先生の青い吹き出しに表示されるテキスト */
  text: string;
  /** この返信を選んだ直後に生徒から返ってくるメッセージ群（任意） */
  replies?: MomoTalkStudentMessage[];
}

export interface MomoTalkSenseiReply {
  id: string;
  role: "sensei";
  /** 選択肢が1つの場合は固定の青吹き出し、2つ以上の場合はクリックで切り替え可能 */
  options: MomoTalkSenseiOption[];
}

export type MomoTalkItem = MomoTalkStudentMessage | MomoTalkSenseiReply;

export interface MomoTalkBlock {
  id: string;
  type: "momotalk";
  /** 生徒のキャラクターID（CSVのID列と一致） */
  charId?: number;
  /** トーク相手の生徒名（例: "エリカ"） */
  studentName: string;
  /** トーク相手の丸アイコンURL（未指定時はキャラクタープリセットから自動取得） */
  avatarUrl?: string;
  /** MomoTalk一覧の左ペインに表示される一言ステータス（例: "また一緒に行こうね"） */
  statusMessage?: string;
  /** メッセージのやり取り一覧 */
  messages: MomoTalkItem[];
  /** トーク末尾にピンク色の「絆ストーリーへ」枠を表示するか（デフォルトtrue） */
  showBondButton?: boolean;
  /** 絆ストーリー枠のカスタムテキスト（未指定時は「[studentName]の絆ストーリーへ」） */
  bondButtonLabel?: string;
}

export type StoryBlock =
  | DialogueBlock
  | BGMBlock
  | SEBlock
  | ImageBlock
  | CutsceneBlock
  | DividerBlock
  | ChoiceBlock
  | MomoTalkBlock;

export interface StoryEpisode {
  id: string;
  category: StoryCategory;
  part?: string;         // 例: "第1部" / "最終編" / "第2部"（メインストーリー階層用）
  charId?: number;       // 例: 20058（絆ストーリーの対象生徒ID）
  eventId?: number;      // 例: 10000（イベントストーリーの識別ID）
  volume: string;        // 例: "Vol.1 対策委員会編" / イベント名 / 生徒名
  chapter: string;       // 例: "1章 対策委員会の奇妙な一日" / "絆ストーリー"
  episodeNumber: string; // 例: "プロローグ" / "第1話"
  title: string;         // 例: "対策委員会へようこそ！"
  summary?: string;
  updatedAt: string;
  blocks: StoryBlock[];
}

export interface CharacterPreset {
  id: string;
  charId?: number;
  speaker: string;
  affiliation: string;
  avatarUrl?: string;
  statusMessage?: string;
}

export interface AssetItem {
  id: string;
  kind: "bgm" | "se" | "image" | "avatar";
  title: string;
  src: string;
  duration?: string;
}

export interface StoryDatabase {
  passcode: string;
  characters: CharacterPreset[];
  assets: AssetItem[];
  episodes: StoryEpisode[];
}
