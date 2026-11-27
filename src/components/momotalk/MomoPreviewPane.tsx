"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Heart,
  Loader2,
  Maximize2,
  MessageCircle,
  Play,
  RotateCcw,
  StepForward,
  User,
  X,
} from "lucide-react";
import {
  BUBBLE_THEME_META,
  type MomoBubbleTheme,
  type MomoCastMember,
  type MomoMessageItem,
  type MomoThread,
} from "@/lib/momotalkStudio";

interface MomoPreviewPaneProps {
  thread: MomoThread;
  activeMessageId?: string | null;
  onSelectMessage?: (msgId: string) => void;
  onSelectChoicePreview?: (msgId: string, choiceIdx: number) => void;
  onExportImage?: () => void;
  exportingImage?: boolean;
}

function AvatarBadge({
  member,
  size = "md",
}: {
  member?: MomoCastMember;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "w-8 h-8" : "w-10 h-10";
  if (member?.avatarUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={member.avatarUrl}
        alt={member.name}
        referrerPolicy="no-referrer"
        className={`${dim} rounded-full object-cover object-top bg-white border border-slate-200 shadow-2xs shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dim} rounded-full flex items-center justify-center shrink-0 shadow-2xs border ${
        member?.isSensei
          ? "bg-gradient-to-br from-[#00aeef] to-[#3b82f6] text-white border-sky-300"
          : "bg-slate-200 text-slate-600 border-slate-300"
      }`}
    >
      {member?.isSensei ? (
        <span className="text-[11px] font-black tracking-tighter">先生</span>
      ) : (
        <User className="w-4 h-4" />
      )}
    </div>
  );
}

interface PlaybackStep {
  msgIndex: number;
  msg: MomoMessageItem;
  bubbleIndex: number;
  totalBubbles: number;
}

export function MomoPreviewPane({
  thread,
  activeMessageId,
  onSelectMessage,
  onSelectChoicePreview,
  onExportImage,
  exportingImage = false,
}: MomoPreviewPaneProps) {
  const [playbackMode, setPlaybackMode] = useState(false);
  const [visibleSteps, setVisibleSteps] = useState(0);
  const [isTypingNext, setIsTypingNext] = useState(false);
  const [resolvedChoiceIds, setResolvedChoiceIds] = useState<Set<string>>(
    () => new Set()
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  const inlineScrollRef = useRef<HTMLDivElement | null>(null);
  const fullScrollRef = useRef<HTMLDivElement | null>(null);

  const castMap = useMemo(() => {
    const map = new Map<string, MomoCastMember>();
    for (const c of thread.cast) {
      map.set(c.id, c);
    }
    return map;
  }, [thread.cast]);

  // Expand text messages with multiple lines/bubbles into individual sequential playback steps
  const playbackSteps = useMemo<PlaybackStep[]>(() => {
    const steps: PlaybackStep[] = [];
    thread.messages.forEach((msg, msgIndex) => {
      if (msg.kind === "text") {
        const lines =
          msg.bubbles && msg.bubbles.length > 0 ? msg.bubbles : ["..."];
        lines.forEach((_, bubbleIndex) => {
          steps.push({
            msgIndex,
            msg,
            bubbleIndex,
            totalBubbles: lines.length,
          });
        });
      } else {
        steps.push({
          msgIndex,
          msg,
          bubbleIndex: 0,
          totalBubbles: 1,
        });
      }
    });
    return steps;
  }, [thread.messages]);

  // Reset playback state when switching thread
  useEffect(() => {
    setPlaybackMode(false);
    setIsTypingNext(false);
    setResolvedChoiceIds(new Set());
    setVisibleSteps(playbackSteps.length);
  }, [thread.id, playbackSteps.length]);

  useEffect(() => {
    if (!playbackMode) {
      setVisibleSteps(playbackSteps.length);
      setIsTypingNext(false);
    } else if (visibleSteps > playbackSteps.length) {
      setVisibleSteps(playbackSteps.length);
      setIsTypingNext(false);
    }
  }, [playbackMode, playbackSteps.length, visibleSteps]);

  const effectiveStepLimit = playbackMode
    ? Math.min(visibleSteps, playbackSteps.length)
    : playbackSteps.length;

  const shownEntries = useMemo(() => {
    if (!playbackMode) {
      return thread.messages.map((msg) => ({
        msg,
        revealedBubbles:
          msg.kind === "text"
            ? Math.max(1, msg.bubbles?.length || 1)
            : 1,
      }));
    }
    const order: { msg: MomoMessageItem; revealedBubbles: number }[] = [];
    const indexByMsgId = new Map<string, number>();
    for (let i = 0; i < effectiveStepLimit; i++) {
      const step = playbackSteps[i];
      if (!step) break;
      const existingIdx = indexByMsgId.get(step.msg.id);
      if (existingIdx === undefined) {
        indexByMsgId.set(step.msg.id, order.length);
        order.push({ msg: step.msg, revealedBubbles: 1 });
      } else {
        order[existingIdx].revealedBubbles += 1;
      }
    }
    return order;
  }, [playbackMode, thread.messages, playbackSteps, effectiveStepLimit]);

  const lastRevealedStep =
    playbackMode && visibleSteps > 0
      ? playbackSteps[visibleSteps - 1]
      : null;

  const isWaitingForChoice =
    playbackMode &&
    lastRevealedStep?.msg.kind === "choice" &&
    !resolvedChoiceIds.has(lastRevealedStep.msg.id);

  const nextPendingStep =
    playbackMode && !isWaitingForChoice && visibleSteps < playbackSteps.length
      ? playbackSteps[visibleSteps]
      : null;
  const nextPendingMsg = nextPendingStep?.msg ?? null;

  const isConsecutiveSameSpeakerAt = (stepIdx: number): boolean => {
    if (stepIdx <= 0 || stepIdx >= playbackSteps.length) return false;
    const cur = playbackSteps[stepIdx];
    const prev = playbackSteps[stepIdx - 1];
    return (
      cur.msg.kind === "text" &&
      prev.msg.kind === "text" &&
      cur.msg.side === prev.msg.side &&
      cur.msg.speakerId === prev.msg.speakerId
    );
  };

  const shouldAutoTypeStep = (stepIdx: number): boolean => {
    if (!thread.advancedMode) return false;
    const step = playbackSteps[stepIdx];
    if (!step) return false;
    if (step.msg.kind === "choice" || step.msg.kind === "system") return false;
    if (step.msg.side === "left") return true;
    // Right side auto-advances when explicitly enabled OR when continuing a multi-utterance run
    return Boolean(thread.autoAdvanceRightSide) || isConsecutiveSameSpeakerAt(stepIdx);
  };

  // Handle choice auto-display, system dividers, and typing-indicator progression
  useEffect(() => {
    if (!playbackMode) {
      setIsTypingNext(false);
      return;
    }
    if (isWaitingForChoice) {
      setIsTypingNext(false);
      return;
    }
    const nextStep = playbackSteps[visibleSteps];
    if (!nextStep) {
      setIsTypingNext(false);
      return;
    }

    // Automatically reveal Choice ("返信する") card so Sensei can pick an option
    if (nextStep.msg.kind === "choice") {
      setIsTypingNext(false);
      const delay = visibleSteps === 0 ? 40 : 220;
      const choiceTimer = window.setTimeout(() => {
        setVisibleSteps((n) => Math.min(playbackSteps.length, n + 1));
      }, delay);
      return () => window.clearTimeout(choiceTimer);
    }

    if (nextStep.msg.kind === "system") {
      setIsTypingNext(false);
      const sysTimer = window.setTimeout(() => {
        setVisibleSteps((n) => Math.min(playbackSteps.length, n + 1));
      }, visibleSteps === 0 ? 40 : 260);
      return () => window.clearTimeout(sysTimer);
    }

    if (!shouldAutoTypeStep(visibleSteps)) {
      setIsTypingNext(false);
      return;
    }

    if (!isTypingNext) {
      const startDelay = visibleSteps === 0 ? 120 : 280;
      const t = window.setTimeout(() => {
        setIsTypingNext(true);
      }, startDelay);
      return () => window.clearTimeout(t);
    }

    const sec =
      typeof nextStep.msg.typingSeconds === "number"
        ? nextStep.msg.typingSeconds
        : thread.defaultTypingSeconds ?? 1.5;
    const durationMs = Math.max(200, Math.round(sec * 1000));
    const timer = window.setTimeout(() => {
      setIsTypingNext(false);
      setVisibleSteps((n) => Math.min(playbackSteps.length, n + 1));
    }, durationMs);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    playbackMode,
    isWaitingForChoice,
    thread.advancedMode,
    thread.defaultTypingSeconds,
    thread.autoAdvanceRightSide,
    playbackSteps,
    visibleSteps,
    isTypingNext,
  ]);

  // Smoothly scroll to bottom when advancing in playback mode
  useEffect(() => {
    if (!playbackMode) return;
    for (const el of [inlineScrollRef.current, fullScrollRef.current]) {
      if (el) {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      }
    }
  }, [playbackMode, effectiveStepLimit, isTypingNext]);

  const startPlayback = () => {
    setIsTypingNext(false);
    setResolvedChoiceIds(new Set());
    setPlaybackMode(true);
    if (playbackSteps.length === 0) {
      setVisibleSteps(0);
      return;
    }
    if (thread.advancedMode) {
      let leadIdx = 0;
      while (
        leadIdx < playbackSteps.length &&
        playbackSteps[leadIdx].msg.kind === "system"
      ) {
        leadIdx++;
      }
      if (leadIdx < playbackSteps.length) {
        const firstNonSys = playbackSteps[leadIdx];
        if (firstNonSys.msg.kind === "choice") {
          setVisibleSteps(leadIdx + 1);
          return;
        }
        if (shouldAutoTypeStep(leadIdx)) {
          setVisibleSteps(0);
          return;
        }
        setVisibleSteps(leadIdx + 1);
        return;
      }
      setVisibleSteps(playbackSteps.length);
      return;
    }

    // Standard tap-by-tap playback: reveal leading dividers + first step immediately
    let initial = 0;
    while (
      initial < playbackSteps.length &&
      playbackSteps[initial].msg.kind === "system"
    ) {
      initial++;
    }
    if (initial < playbackSteps.length) {
      initial++;
    }
    setVisibleSteps(initial);
  };

  const stepNext = () => {
    if (isWaitingForChoice) return;
    setIsTypingNext(false);
    setVisibleSteps((n) => Math.min(playbackSteps.length, n + 1));
  };

  const handleCanvasTap = () => {
    if (!playbackMode || visibleSteps >= playbackSteps.length) return;
    if (isWaitingForChoice) return;
    if (isTypingNext) {
      // Allow skipping remaining typing timer cleanly on tap
      stepNext();
      return;
    }
    stepNext();
  };

  const resolveBubbleMeta = (
    msg: MomoMessageItem,
    isRight: boolean
  ): { bgClass: string; tailHex: string } => {
    if (msg.bubbleThemeOverride && msg.bubbleThemeOverride !== "auto") {
      const m = BUBBLE_THEME_META[msg.bubbleThemeOverride];
      return { bgClass: m.bgClass, tailHex: m.tailStyleHex };
    }
    const speaker = castMap.get(msg.speakerId);
    if (isRight) {
      const theme: MomoBubbleTheme =
        speaker?.bubbleTheme || thread.rightBubbleTheme || "sensei_blue";
      const m = BUBBLE_THEME_META[theme];
      return { bgClass: m.bgClass, tailHex: m.tailStyleHex };
    }
    const leftTheme = speaker?.bubbleTheme;
    if (leftTheme) {
      const m = BUBBLE_THEME_META[leftTheme];
      return { bgClass: m.bgClass, tailHex: m.tailStyleHex };
    }
    const m = BUBBLE_THEME_META.slate;
    return { bgClass: m.bgClass, tailHex: m.tailStyleHex };
  };

  const typingSpeaker =
    isTypingNext && nextPendingMsg
      ? castMap.get(nextPendingMsg.speakerId)
      : undefined;
  const typingIsRight = nextPendingMsg?.side === "right";
  const lastShownMsg =
    shownEntries.length > 0 ? shownEntries[shownEntries.length - 1].msg : null;
  const typingSameSpeakerTurn =
    Boolean(lastShownMsg && nextPendingMsg) &&
    (lastShownMsg!.kind === "text" || lastShownMsg!.kind === "image") &&
    (nextPendingMsg!.kind === "text" || nextPendingMsg!.kind === "image") &&
    lastShownMsg!.speakerId === nextPendingMsg!.speakerId &&
    lastShownMsg!.side === nextPendingMsg!.side;
  const typingBubbleStyle = nextPendingMsg
    ? resolveBubbleMeta(nextPendingMsg, Boolean(typingIsRight))
    : { bgClass: BUBBLE_THEME_META.slate.bgClass, tailHex: "#4c5b6f" };

  const renderChatCanvas = (tall = false) => (
    <div
      className={`bg-white flex flex-col overflow-hidden ${
        tall
          ? "w-full max-w-[460px] h-[100dvh] sm:h-[90vh] rounded-none sm:rounded-2xl shadow-2xl border-0 sm:border-2 sm:border-pink-300"
          : "rounded-2xl border-2 border-slate-300/90 shadow-lg ring-1 ring-pink-200/70"
      }`}
    >
      {/* Classic MomoTalk Pink Header */}
      <div className="bg-gradient-to-r from-[#f58a9b] to-[#f4728c] text-white px-2.5 sm:px-3.5 py-2 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-white/25 flex items-center justify-center shrink-0">
            <Heart className="w-4 h-4 fill-white text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-black text-sm tracking-tight shrink-0">MomoTalk</span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-white/20 truncate max-w-[90px] sm:max-w-[130px]">
                {thread.title || "無題のトーク"}
              </span>
            </div>
            {thread.subTitle && (
              <div className="text-[10px] text-white/90 truncate">
                {thread.subTitle}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onExportImage && (
            <button
              type="button"
              onClick={onExportImage}
              disabled={exportingImage}
              title="会話全体を1枚のPNG画像にまとめる"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[10.5px] font-bold transition cursor-pointer disabled:opacity-60"
            >
              {exportingImage ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Camera className="w-3 h-3" />
              )}
              <span>画像化</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (playbackMode) {
                setPlaybackMode(false);
                setIsTypingNext(false);
              } else {
                startPlayback();
              }
            }}
            title={playbackMode ? "全表示に戻す" : "1通ずつ再生する"}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold transition cursor-pointer ${
              playbackMode
                ? "bg-white text-[#e25772]"
                : "bg-white/20 hover:bg-white/30 text-white"
            }`}
          >
            {playbackMode ? (
              <>
                <RotateCcw className="w-3 h-3" />
                全表示
              </>
            ) : (
              <>
                <Play className="w-3 h-3 fill-white" />
                再生
              </>
            )}
          </button>

          {!tall ? (
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              title="拡大プレビュー"
              className="p-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              title="閉じる"
              className="p-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Chat Thread Body */}
      <div
        ref={tall ? fullScrollRef : inlineScrollRef}
        onClick={handleCanvasTap}
        className={`flex-1 overflow-y-auto px-3 sm:px-3.5 py-3.5 sm:py-4 space-y-3 bg-[#f9fafc] ${
          tall ? "" : "max-h-[65dvh] min-h-[340px] lg:max-h-[580px] lg:min-h-[420px]"
        } ${playbackMode ? "cursor-pointer select-none" : ""}`}
      >
        {shownEntries.length === 0 && !isTypingNext ? (
          <div className="h-48 flex flex-col items-center justify-center text-center text-slate-400 text-xs gap-2">
            <MessageCircle className="w-7 h-7 text-pink-300" />
            <span>
              {playbackMode
                ? "タッチしてトークを開始します"
                : "中央のタイムラインからメッセージを追加してください"}
            </span>
          </div>
        ) : (
          shownEntries.map(({ msg, revealedBubbles }, idx) => {
            const speaker = castMap.get(msg.speakerId);
            const prev = idx > 0 ? shownEntries[idx - 1].msg : null;
            const isActive = activeMessageId === msg.id;

            // System Divider / Read Receipt
            if (msg.kind === "system") {
              return (
                <div
                  key={msg.id}
                  onClick={(e) => {
                    if (playbackMode) return;
                    e.stopPropagation();
                    onSelectMessage?.(msg.id);
                  }}
                  className={`flex justify-center py-1 transition ${
                    isActive ? "ring-2 ring-[#00aeef] rounded-full" : ""
                  }`}
                >
                  <span className="px-3 py-0.5 rounded-full bg-slate-200/80 text-slate-600 text-[10.5px] font-bold">
                    {msg.systemText || "システム表示"}
                  </span>
                </div>
              );
            }

            // Choice Box
            if (msg.kind === "choice") {
              const isRightChoice = msg.side === "right";
              return (
                <div
                  key={msg.id}
                  onClick={(e) => {
                    if (playbackMode) {
                      e.stopPropagation();
                      return;
                    }
                    e.stopPropagation();
                    onSelectMessage?.(msg.id);
                  }}
                  className={`flex ${isRightChoice ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`w-[86%] max-w-[330px] rounded-xl border border-slate-200/90 border-l-4 border-l-[#f58a9b] bg-[#eef2f7] p-3 shadow-2xs space-y-2 transition ${
                      isActive ? "ring-2 ring-[#00aeef]" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-black text-slate-700 pb-1 border-b border-slate-200">
                      <span className="flex items-center gap-1.5">
                        <span className="w-1.5 h-3 bg-[#f58a9b] rounded-full" />
                        返信する
                      </span>
                      {speaker && (
                        <span className="text-[10px] font-semibold text-slate-400">
                          {speaker.name}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {(msg.choices && msg.choices.length > 0
                        ? msg.choices
                        : ["（選択肢テキスト）"]
                      ).map((opt, cIdx) => {
                        const selected = msg.selectedChoiceIndex === cIdx;
                        return (
                          <button
                            key={cIdx}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectChoicePreview?.(msg.id, cIdx);
                              if (
                                playbackMode &&
                                lastRevealedStep?.msg.id === msg.id &&
                                !resolvedChoiceIds.has(msg.id)
                              ) {
                                setResolvedChoiceIds((prevSet) => {
                                  const nextSet = new Set(prevSet);
                                  nextSet.add(msg.id);
                                  return nextSet;
                                });
                                const upcoming = playbackSteps[visibleSteps];
                                if (
                                  upcoming &&
                                  (!thread.advancedMode ||
                                    (upcoming.msg.kind === "text" &&
                                      upcoming.msg.side === "right" &&
                                      castMap.get(upcoming.msg.speakerId)
                                        ?.isSensei &&
                                      upcoming.bubbleIndex === 0))
                                ) {
                                  setVisibleSteps((n) =>
                                    Math.min(playbackSteps.length, n + 1)
                                  );
                                }
                              }
                            }}
                            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold border transition flex items-center justify-between gap-2 cursor-pointer ${
                              selected
                                ? "bg-[#e6f6fe] border-[#00aeef] text-sky-900 shadow-2xs"
                                : "bg-white border-slate-200 text-slate-700 hover:border-sky-300"
                            }`}
                          >
                            <span>{opt || `選択肢 ${cIdx + 1}`}</span>
                            {selected && (
                              <Check className="w-3.5 h-3.5 text-[#00aeef] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            }

            // Standard Text / Image Messages (Left or Right)
            const isRight = msg.side === "right";
            const sameSpeakerTurn =
              prev &&
              (prev.kind === "text" || prev.kind === "image") &&
              prev.speakerId === msg.speakerId &&
              prev.side === msg.side;

            const showAvatar = isRight
              ? thread.showRightAvatar && !sameSpeakerTurn
              : thread.showLeftAvatar && !sameSpeakerTurn;
            const showName = isRight
              ? thread.showRightAvatar && !sameSpeakerTurn
              : !sameSpeakerTurn;
            const reserveAvatarSpace = isRight
              ? thread.showRightAvatar
              : thread.showLeftAvatar;

            const bubbleStyle = resolveBubbleMeta(msg, isRight);

            if (msg.kind === "image") {
              return (
                <div
                  key={msg.id}
                  onClick={(e) => {
                    if (playbackMode) return;
                    e.stopPropagation();
                    onSelectMessage?.(msg.id);
                  }}
                  className={`flex items-start gap-2.5 ${
                    isRight ? "flex-row-reverse" : "flex-row"
                  } ${
                    isActive
                      ? "bg-sky-50/70 -mx-2 px-2 py-1 rounded-xl ring-1 ring-sky-300"
                      : ""
                  }`}
                >
                  {reserveAvatarSpace && (
                    <div className="w-10 shrink-0 flex justify-center">
                      {showAvatar ? <AvatarBadge member={speaker} /> : null}
                    </div>
                  )}

                  <div
                    className={`flex flex-col max-w-[74%] ${
                      isRight ? "items-end" : "items-start"
                    }`}
                  >
                    {showName && (
                      <span className="text-[11px] font-bold text-slate-700 mb-1 px-0.5">
                        {speaker?.name || "キャラクター"}
                      </span>
                    )}
                    <div
                      className={`flex items-end gap-1.5 ${
                        isRight ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      <div className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs max-w-[230px]">
                        {msg.imageUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={msg.imageUrl}
                            alt={msg.imageCaption || ""}
                            referrerPolicy="no-referrer"
                            className="w-full max-h-56 object-cover bg-slate-100"
                          />
                        ) : (
                          <div className="w-48 h-28 bg-slate-100 flex items-center justify-center text-[11px] text-slate-400">
                            画像未設定
                          </div>
                        )}
                        {msg.imageCaption && (
                          <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border-t border-slate-100">
                            {msg.imageCaption}
                          </div>
                        )}
                      </div>
                      {msg.timestamp && (
                        <span className="text-[9.5px] text-slate-400 shrink-0 pb-0.5">
                          {msg.timestamp}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            // Text turn (supports multiple stacked bubbles revealed step by step in playback)
            const allLines =
              msg.bubbles && msg.bubbles.length > 0 ? msg.bubbles : ["..."];
            const lines = playbackMode
              ? allLines.slice(0, revealedBubbles)
              : allLines;

            return (
              <div
                key={msg.id}
                onClick={(e) => {
                  if (playbackMode) return;
                  e.stopPropagation();
                  onSelectMessage?.(msg.id);
                }}
                className={`flex items-start gap-2.5 ${
                  isRight ? "flex-row-reverse" : "flex-row"
                } ${
                  isActive
                    ? "bg-sky-50/70 -mx-2 px-2 py-1 rounded-xl ring-1 ring-sky-300"
                    : ""
                }`}
              >
                {reserveAvatarSpace && (
                  <div className="w-10 shrink-0 flex justify-center">
                    {showAvatar ? <AvatarBadge member={speaker} /> : null}
                  </div>
                )}

                <div
                  className={`flex flex-col min-w-0 max-w-[82%] sm:max-w-[78%] ${
                    isRight ? "items-end" : "items-start"
                  }`}
                >
                  {showName && (
                    <span className="text-[11px] font-bold text-slate-700 mb-1 px-0.5">
                      {speaker?.name || "キャラクター"}
                    </span>
                  )}

                  <div
                    className={`flex flex-col gap-1.5 ${
                      isRight ? "items-end" : "items-start"
                    }`}
                  >
                    {lines.map((bubbleText, bIdx) => {
                      const isFirstBubble = bIdx === 0 && !sameSpeakerTurn;
                      const isActualLastBubble = bIdx === allLines.length - 1;
                      return (
                        <div
                          key={bIdx}
                          className={`flex items-end gap-1.5 ${
                            isRight ? "flex-row-reverse" : "flex-row"
                          }`}
                        >
                          <div className="relative">
                            {isFirstBubble &&
                              (isRight ? (
                                <span
                                  aria-hidden="true"
                                  style={{
                                    borderColor: `transparent transparent transparent ${bubbleStyle.tailHex}`,
                                  }}
                                  className="absolute -right-1.5 top-2.5 w-0 h-0 border-y-[5px] border-l-[7px] border-r-0"
                                />
                              ) : (
                                <span
                                  aria-hidden="true"
                                  style={{
                                    borderColor: `transparent ${bubbleStyle.tailHex} transparent transparent`,
                                  }}
                                  className="absolute -left-1.5 top-2.5 w-0 h-0 border-y-[5px] border-r-[7px] border-l-0"
                                />
                              ))}
                            <div
                              className={`px-3 py-2 rounded-xl text-[12.5px] leading-relaxed font-medium whitespace-pre-wrap break-words shadow-2xs ${bubbleStyle.bgClass}`}
                            >
                              {bubbleText || "（空メッセージ）"}
                            </div>
                          </div>

                          {isActualLastBubble && msg.timestamp && (
                            <span className="text-[9.5px] text-slate-400 shrink-0 pb-0.5 whitespace-nowrap">
                              {msg.timestamp}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Typing Indicator ("・・・" only, no student name inside bubble) during Advanced Playback */}
        {playbackMode && isTypingNext && nextPendingMsg && (
          <div
            className={`flex items-start gap-2.5 ${
              typingIsRight ? "flex-row-reverse" : "flex-row"
            }`}
          >
            {(typingIsRight
              ? thread.showRightAvatar
              : thread.showLeftAvatar) && (
              <div className="w-10 shrink-0 flex justify-center">
                {!typingSameSpeakerTurn ? (
                  <AvatarBadge member={typingSpeaker} />
                ) : null}
              </div>
            )}
            <div
              className={`flex flex-col max-w-[78%] ${
                typingIsRight ? "items-end" : "items-start"
              }`}
            >
              {!typingSameSpeakerTurn &&
                (!typingIsRight || thread.showRightAvatar) && (
                  <span className="text-[11px] font-bold text-slate-600 mb-1 px-0.5">
                    {typingSpeaker?.name || "キャラクター"}
                  </span>
                )}
              <div className="relative">
                {!typingSameSpeakerTurn &&
                  (typingIsRight ? (
                    <span
                      aria-hidden="true"
                      style={{
                        borderColor: `transparent transparent transparent ${typingBubbleStyle.tailHex}`,
                      }}
                      className="absolute -right-1.5 top-2.5 w-0 h-0 border-y-[5px] border-l-[7px] border-r-0"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      style={{
                        borderColor: `transparent ${typingBubbleStyle.tailHex} transparent transparent`,
                      }}
                      className="absolute -left-1.5 top-2.5 w-0 h-0 border-y-[5px] border-r-[7px] border-l-0"
                    />
                  ))}
                <div
                  aria-label="入力中"
                  className={`px-3.5 py-2.5 rounded-xl inline-flex items-center gap-1 shadow-2xs ${typingBubbleStyle.bgClass}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white/95 animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-white/95 animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-white/95 animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Interactive Playback Footer */}
      {playbackMode && (
        <div className="bg-white border-t border-slate-200 px-3 py-2 flex items-center justify-between gap-2 shrink-0">
          {isWaitingForChoice ? (
            <div className="w-full py-1.5 px-3 rounded-xl bg-pink-50 border border-pink-200 text-[#d94d6a] text-[11px] font-bold text-center">
              上の「返信する」選択肢をクリックして進めてください ({visibleSteps}/
              {playbackSteps.length})
            </div>
          ) : visibleSteps < playbackSteps.length ? (
            isTypingNext ? (
              <button
                type="button"
                onClick={stepNext}
                className="w-full py-1.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f58a9b]" />
                <span>入力中…（タップでスキップ）</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stepNext}
                className="w-full py-1.5 px-3 rounded-xl bg-[#f58a9b] hover:bg-[#eb7689] text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
              >
                <StepForward className="w-3.5 h-3.5" />
                <span>
                  {thread.advancedMode
                    ? "画面をタッチして送信 / 次へ進む"
                    : "クリックして次のメッセージ"}{" "}
                  ({visibleSteps}/{playbackSteps.length})
                </span>
              </button>
            )
          ) : (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-emerald-700">
                最後まで再生しました ({playbackSteps.length}/{playbackSteps.length})
              </span>
              <button
                type="button"
                onClick={startPlayback}
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
              >
                もう一度再生
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {renderChatCanvas(false)}

      {isFullscreen && (
        <div
          onClick={() => setIsFullscreen(false)}
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-0 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] flex justify-center"
          >
            {renderChatCanvas(true)}
          </div>
        </div>
      )}
    </>
  );
}
