import { getStudentIconUrl } from "@/lib/scheduleHelpers";

export type MomoSide = "left" | "right";
export type MomoMessageKind = "text" | "choice" | "image" | "system";
export type MomoBubbleTheme = "sensei_blue" | "momo_pink" | "slate" | "sky";

export interface MomoCastMember {
  id: string;
  name: string;
  subtitle?: string;
  avatarUrl?: string;
  defaultSide: MomoSide;
  bubbleTheme?: MomoBubbleTheme;
  studentId?: number;
  isSensei?: boolean;
}

export interface MomoMessageItem {
  id: string;
  kind: MomoMessageKind;
  speakerId: string;
  side: MomoSide;
  bubbles: string[];
  choices?: string[];
  selectedChoiceIndex?: number;
  imageUrl?: string;
  imageCaption?: string;
  systemText?: string;
  timestamp?: string;
  bubbleThemeOverride?: "auto" | MomoBubbleTheme;
  typingSeconds?: number;
}

export interface MomoThread {
  id: string;
  title: string;
  subTitle?: string;
  rightBubbleTheme: MomoBubbleTheme;
  showRightAvatar: boolean;
  showLeftAvatar: boolean;
  defaultRightSpeakerId: string;
  advancedMode?: boolean;
  defaultTypingSeconds?: number;
  autoAdvanceRightSide?: boolean;
  cast: MomoCastMember[];
  messages: MomoMessageItem[];
  updatedAt: number;
}

export const MOMO_STORAGE_KEY = "ba_custom_momotalk_threads_v1";
export const MOMO_ADVANCED_NOTICE_KEY = "ba_momotalk_advanced_notice_ack_v1";

export const BUBBLE_THEME_META: Record<
  MomoBubbleTheme,
  {
    label: string;
    bgClass: string;
    tailStyleHex: string;
    previewDotClass: string;
  }
> = {
  sensei_blue: {
    label: "先生ブルー",
    bgClass: "bg-[#4a90d9] text-white",
    tailStyleHex: "#4a90d9",
    previewDotClass: "bg-[#4a90d9]",
  },
  momo_pink: {
    label: "Momoピンク",
    bgClass: "bg-[#f58a9b] text-white",
    tailStyleHex: "#f58a9b",
    previewDotClass: "bg-[#f58a9b]",
  },
  slate: {
    label: "スレート（標準相手色）",
    bgClass: "bg-[#4c5b6f] text-white",
    tailStyleHex: "#4c5b6f",
    previewDotClass: "bg-[#4c5b6f]",
  },
  sky: {
    label: "キヴォトススカイ",
    bgClass: "bg-[#00aeef] text-white",
    tailStyleHex: "#00aeef",
    previewDotClass: "bg-[#00aeef]",
  },
};

export function createUid(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function createSenseiCastMember(
  defaultSide: MomoSide = "right"
): MomoCastMember {
  return {
    id: "sensei",
    name: "先生",
    subtitle: "連邦捜査部〈シャーレ〉",
    defaultSide,
    bubbleTheme: "sensei_blue",
    isSensei: true,
  };
}

export function createStudentCastMember(
  student: { id: number; name: string; school: string },
  defaultSide: MomoSide = "left"
): MomoCastMember {
  return {
    id: `student-${student.id}`,
    name: student.name,
    subtitle: student.school,
    avatarUrl: getStudentIconUrl(student.id),
    defaultSide,
    studentId: student.id,
  };
}

export function createSampleMomoThread(): MomoThread {
  const yuuka: MomoCastMember = {
    id: "student-13010",
    name: "ユウカ",
    subtitle: "ミレニアム / セミナー",
    avatarUrl: getStudentIconUrl(13010),
    defaultSide: "left",
    studentId: 13010,
  };
  const noa: MomoCastMember = {
    id: "student-10052",
    name: "ノア",
    subtitle: "ミレニアム / セミナー",
    avatarUrl: getStudentIconUrl(10052),
    defaultSide: "left",
    studentId: 10052,
  };
  const sensei = createSenseiCastMember("right");

  return {
    id: "sample-thread-1",
    title: "今月のシャーレ経費精算について",
    subTitle: "右側の発信者や発言順を自由に設計できます",
    rightBubbleTheme: "sensei_blue",
    showRightAvatar: false,
    showLeftAvatar: true,
    defaultRightSpeakerId: sensei.id,
    advancedMode: false,
    defaultTypingSeconds: 1.5,
    autoAdvanceRightSide: true,
    cast: [yuuka, noa, sensei],
    messages: [
      {
        id: "m-1",
        kind: "system",
        speakerId: sensei.id,
        side: "left",
        bubbles: [],
        systemText: "今日のMomoTalk（サンプル）",
      },
      {
        id: "m-2",
        kind: "text",
        speakerId: yuuka.id,
        side: "left",
        bubbles: [
          "先生、先日のモモフレンズ限定グッズの領収書なんですけど…",
          "これ、明らかにシャーレの備品ではありませんよね？",
        ],
        timestamp: "10:14",
      },
      {
        id: "m-3",
        kind: "choice",
        speakerId: sensei.id,
        side: "right",
        bubbles: [],
        choices: [
          "生徒との交流を深めるための調査研究費です",
          "（ノアに助けを求める視線を送る）",
        ],
        selectedChoiceIndex: 0,
      },
      {
        id: "m-4",
        kind: "text",
        speakerId: sensei.id,
        side: "right",
        bubbles: ["生徒との交流を深めるための大事な調査研究費だよ、ユウカ！"],
        timestamp: "既読 10:15",
      },
      {
        id: "m-5",
        kind: "text",
        speakerId: noa.id,
        side: "left",
        bubbles: ["ふふっ、先月の領収書もきちんと記録に残っていますよ、先生♪"],
        timestamp: "10:16",
      },
    ],
    updatedAt: Date.now(),
  };
}

export function createBlankMomoThread(index = 1): MomoThread {
  const hoshino: MomoCastMember = {
    id: "student-10005",
    name: "ホシノ",
    subtitle: "アビドス / 対策委員会",
    avatarUrl: getStudentIconUrl(10005),
    defaultSide: "left",
    studentId: 10005,
  };
  const sensei = createSenseiCastMember("right");
  return {
    id: createUid("thread"),
    title: `オリジナルMomoTalk #${index}`,
    subTitle: "",
    rightBubbleTheme: "sensei_blue",
    showRightAvatar: false,
    showLeftAvatar: true,
    defaultRightSpeakerId: sensei.id,
    advancedMode: false,
    defaultTypingSeconds: 1.5,
    autoAdvanceRightSide: true,
    cast: [hoshino, sensei],
    messages: [
      {
        id: createUid("msg"),
        kind: "text",
        speakerId: hoshino.id,
        side: "left",
        bubbles: ["うへ〜、先生、今日もいい天気だね〜"],
      },
      {
        id: createUid("msg"),
        kind: "text",
        speakerId: sensei.id,
        side: "right",
        bubbles: ["午後の屋上も風が気持ちよさそうだね。"],
      },
    ],
    updatedAt: Date.now(),
  };
}

export function loadStoredMomoThreads(): MomoThread[] {
  if (typeof window === "undefined") return [createSampleMomoThread()];
  try {
    const raw = window.localStorage.getItem(MOMO_STORAGE_KEY);
    if (!raw) return [createSampleMomoThread()];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createSampleMomoThread()];
    }
    return (parsed as MomoThread[]).map((th) => ({
      ...th,
      messages: Array.isArray(th.messages)
        ? th.messages.filter((m) => (m.kind as string) !== "bond")
        : [],
    }));
  } catch {
    return [createSampleMomoThread()];
  }
}

export function saveStoredMomoThreads(threads: MomoThread[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MOMO_STORAGE_KEY, JSON.stringify(threads));
  } catch {
    // ignore storage quota errors gracefully
  }
}

/**
 * Downscales an uploaded image file to a lightweight Data URL so localStorage stays compact.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxEdgePx = 420
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("ファイルの読み込みに失敗しました"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("画像のデコードに失敗しました"));
      img.onload = () => {
        const scale = Math.min(1, maxEdgePx / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL("image/webp", 0.84));
        } catch {
          resolve(canvas.toDataURL("image/png"));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
