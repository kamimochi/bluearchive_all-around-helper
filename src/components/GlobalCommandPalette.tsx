"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  Compass,
  CornerDownLeft,
  Search,
  Users,
  X,
} from "lucide-react";
import { includesHiragana } from "@/lib/searchQueryParser";

interface MiniStudentEntry {
  id: number;
  name: string;
  school: string;
  availability?: string;
}

interface EventCatalogMini {
  schaleId: number;
  name: string;
  fullTitle?: string;
  kind?: string;
  releaseYear?: number;
}

interface CommandItem {
  id: string;
  group: "ページ・ツール" | "生徒名簿" | "イベント" | "ストーリー検索";
  title: string;
  subtitle?: string;
  href: string;
}

let cachedStudentsMini: MiniStudentEntry[] | null = null;
let cachedEventsMini: EventCatalogMini[] | null = null;
let catalogsPromise: Promise<void> | null = null;

function ensureCatalogsLoaded(): Promise<void> {
  if (cachedStudentsMini && cachedEventsMini) return Promise.resolve();
  if (!catalogsPromise) {
    catalogsPromise = Promise.all([
      import("@/lib/studentsMiniCatalog.json"),
      import("@/lib/eventsCatalog.json"),
    ])
      .then(([stMod, evMod]) => {
        cachedStudentsMini = (stMod.default ?? stMod) as MiniStudentEntry[];
        cachedEventsMini = (evMod.default ?? evMod) as EventCatalogMini[];
      })
      .catch(() => {
        catalogsPromise = null;
      });
  }
  return catalogsPromise;
}

const STATIC_ROUTES: {
  id: string;
  title: string;
  subtitle: string;
  keywords: string;
  href: string;
}[] = [
  {
    id: "nav-home",
    title: "シャーレ統合ロビー",
    subtitle: "トップページ・開催中イベント",
    keywords: "ロビー トップ ホーム lobby home",
    href: "/",
  },
  {
    id: "nav-story",
    title: "ストーリーアーカイブ",
    subtitle: "メイン・イベント・絆ストーリー閲覧",
    keywords: "ストーリー 物語 メイン 絆 story",
    href: "/story",
  },
  {
    id: "nav-students",
    title: "生徒名簿 (DB)",
    subtitle: "性能・装備・スキル・ボイス・公式資料",
    keywords: "生徒 キャラ データベース 一覧 students db",
    href: "/students",
  },
  {
    id: "nav-events",
    title: "イベントアーカイブ",
    subtitle: "開催履歴・ストーリー一覧",
    keywords: "イベント アーカイブ event",
    href: "/events",
  },
  {
    id: "nav-calendar",
    title: "開催予定カレンダー",
    subtitle: "イベント・ガチャ・総力戦スケジュール",
    keywords: "カレンダー スケジュール 予定 総力戦 大決戦 calendar",
    href: "/events?view=calendar",
  },
  {
    id: "nav-gacha",
    title: "ガチャ履歴・復刻予測",
    subtitle: "ピックアップ募集履歴",
    keywords: "ガチャ 募集 復刻 ピックアップ gacha",
    href: "/events?view=gacha",
  },
  {
    id: "nav-sd",
    title: "3Dビューア",
    subtitle: "生徒SD・激戦ジオラマ・ボス・家具",
    keywords: "3d sd ビューア ジオラマ 家具 ボス viewer",
    href: "/sd-viewer",
  },
  {
    id: "nav-gallery",
    title: "イラストギャラリー",
    subtitle: "立ち絵・未実装・スチル・背景・4コマ漫画",
    keywords: "ギャラリー スチル 背景 立ち絵 未実装 4コマ ぶるーあーかいぶっ gallery",
    href: "/gallery",
  },
  {
    id: "nav-gallery-yonkoma",
    title: "4コマ漫画ギャラリー",
    subtitle: "ぶるーあーかいぶっ！・海外4コマ検索",
    keywords: "4コマ 四コマ 漫画 マンガ yonkoma ぶるーあーかいぶっ ギャラリー",
    href: "/gallery?tab=yonkoma",
  },
  {
    id: "nav-momotalk",
    title: "MomoTalk 制作スタジオ",
    subtitle: "オリジナル会話の作成・画像書き出し",
    keywords: "momotalk モモトーク 制作 チャット",
    href: "/momotalk",
  },
  {
    id: "nav-lab-damage",
    title: "ダメージ計算機",
    subtitle: "開発ラボ / 総力戦・大決戦ダメージ試算",
    keywords: "ダメージ 計算 火力 模擬 damage",
    href: "/lab?tab=damage",
  },
  {
    id: "nav-lab-bond",
    title: "絆ランク計算機",
    subtitle: "開発ラボ / 贈り物必要数シミュレーション",
    keywords: "絆 ランク 贈り物 計算 bond",
    href: "/lab?tab=bond",
  },
  {
    id: "nav-lab-tier",
    title: "Tier表メーカー",
    subtitle: "開発ラボ / 生徒ランキング作成",
    keywords: "tier ティア ランキング 表",
    href: "/lab?tab=tier",
  },
  {
    id: "nav-analytics",
    title: "実装データ分析",
    subtitle: "実装ペース・未実装予測・属性分布",
    keywords: "分析 統計 実装ペース analytics",
    href: "/analytics",
  },
];

export function GlobalCommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [students, setStudents] = useState<MiniStudentEntry[]>(
    () => cachedStudentsMini || []
  );
  const [events, setEvents] = useState<EventCatalogMini[]>(
    () => cachedEventsMini || []
  );
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIdx(0);
    let active = true;
    void ensureCatalogsLoaded().then(() => {
      if (!active) return;
      if (cachedStudentsMini) setStudents(cachedStudentsMini);
      if (cachedEventsMini) setEvents(cachedEventsMini);
    });
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open]);

  const results = useMemo<CommandItem[]>(() => {
    const q = query.trim();
    const list: CommandItem[] = [];

    if (!q) {
      for (const p of STATIC_ROUTES.slice(0, 10)) {
        list.push({
          id: p.id,
          group: "ページ・ツール",
          title: p.title,
          subtitle: p.subtitle,
          href: p.href,
        });
      }
      return list;
    }

    for (const p of STATIC_ROUTES) {
      if (includesHiragana(`${p.title} ${p.subtitle} ${p.keywords}`, q)) {
        list.push({
          id: p.id,
          group: "ページ・ツール",
          title: p.title,
          subtitle: p.subtitle,
          href: p.href,
        });
      }
    }

    let studentHits = 0;
    for (const st of students) {
      if (studentHits >= 8) break;
      if (includesHiragana(`${st.name} ${st.school}`, q)) {
        list.push({
          id: `st-${st.id}`,
          group: "生徒名簿",
          title: st.name,
          subtitle: `${st.school}${st.availability ? ` ・ ${st.availability}` : ""}`,
          href: `/students?id=${st.id}`,
        });
        studentHits++;
      }
    }

    let eventHits = 0;
    for (const ev of events) {
      if (eventHits >= 6) break;
      if (includesHiragana(`${ev.name} ${ev.fullTitle || ""}`, q, false)) {
        list.push({
          id: `ev-${ev.schaleId}`,
          group: "イベント",
          title: ev.name,
          subtitle: ev.releaseYear ? `${ev.releaseYear}年` : "イベントアーカイブ",
          href: `/events?eventId=${ev.schaleId}`,
        });
        eventHits++;
      }
    }

    list.push({
      id: "story-search",
      group: "ストーリー検索",
      title: `ストーリー・セリフで「${q}」を検索`,
      subtitle: "ストーリーアーカイブへ遷移して横断検索を実行",
      href: `/story?q=${encodeURIComponent(q)}`,
    });

    return list;
  }, [query, students, events]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[selectedIdx]?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx, open]);

  const navigateTo = (href: string) => {
    onClose();
    router.push(href);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((idx) => (idx + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((idx) => (idx - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = results[selectedIdx] || results[0];
      if (target) navigateTo(target.href);
    }
  };

  if (!open || !mounted) return null;

  const groupIcon = (g: CommandItem["group"]) => {
    if (g === "生徒名簿") return <Users className="w-3.5 h-3.5 text-[#00aeef]" />;
    if (g === "イベント")
      return <CalendarDays className="w-3.5 h-3.5 text-amber-500" />;
    if (g === "ストーリー検索")
      return <BookOpen className="w-3.5 h-3.5 text-emerald-600" />;
    return <Compass className="w-3.5 h-3.5 text-sky-600" />;
  };

  return createPortal(
    <div
      onClick={onClose}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-3 sm:px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="グローバル検索"
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-sky-200/90 overflow-hidden flex flex-col max-h-[75vh]"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-sky-100 bg-sky-50/40">
          <Search className="w-4 h-4 text-[#00aeef] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="生徒名・イベント名・ツール・セリフ検索語を入力... (ひらがな対応)"
            className="flex-1 bg-transparent text-sm font-bold text-slate-800 placeholder:text-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title="閉じる (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-2 space-y-1">
          {results.map((item, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => navigateTo(item.href)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition cursor-pointer ${
                  active
                    ? "bg-sky-50 border border-[#00aeef]/60 text-[#163a63]"
                    : "border border-transparent hover:bg-slate-50 text-slate-700"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-white border border-sky-100 flex items-center justify-center shrink-0">
                    {groupIcon(item.group)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black truncate">{item.title}</div>
                    {item.subtitle && (
                      <div className="text-[10.5px] text-slate-500 truncate">
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[9.5px] font-bold text-slate-500">
                    {item.group}
                  </span>
                  {active && (
                    <CornerDownLeft className="w-3.5 h-3.5 text-[#00aeef]" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] font-bold text-slate-400">
          <span>↑↓ 移動 ・ Enter 決定 ・ Esc 閉じる</span>
          <span>Ctrl/Cmd + K</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
