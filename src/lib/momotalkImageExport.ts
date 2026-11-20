import {
  isR2AssetUrl,
  toR2AssetUrl,
  toR2MirrorApiUrl,
} from "@/lib/r2Assets";
import {
  BUBBLE_THEME_META,
  type MomoBubbleTheme,
  type MomoCastMember,
  type MomoMessageItem,
  type MomoThread,
} from "@/lib/momotalkStudio";

const CANVAS_LOGICAL_WIDTH = 460;
const CANVAS_SCALE = 2;
const FONT_FAMILY =
  '"Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", "Noto Sans JP", sans-serif';

function loadImageWithCors(
  src: string,
  useCors: boolean
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (useCors) img.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => resolve(null), 6000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

async function loadCanvasSafeImage(
  url?: string
): Promise<HTMLImageElement | null> {
  if (!url) return null;
  if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("/")) {
    return loadImageWithCors(url, false);
  }
  const r2Url = toR2AssetUrl(url);
  if (isR2AssetUrl(r2Url)) {
    const directR2 = await loadImageWithCors(r2Url, true);
    if (directR2) return directR2;
    return loadImageWithCors(toR2MirrorApiUrl(r2Url), false);
  }
  // External hosts: go through CORS-friendly wsrv.nl proxy so canvas isn't tainted
  const proxied = url.startsWith("https://wsrv.nl/")
    ? `${url}${url.includes("?") ? "&" : "?"}output=png`
    : `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=560&output=png`;
  const viaProxy = await loadImageWithCors(proxied, true);
  if (viaProxy) return viaProxy;
  return loadImageWithCors(url, true);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = (text || " ").split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const ch of Array.from(para)) {
      const candidate = current + ch;
      if (current && ctx.measureText(candidate).width > maxWidth) {
        lines.push(current);
        current = ch;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [""];
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawAvatarCircle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  member: MomoCastMember | undefined,
  x: number,
  y: number,
  size: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (img && img.width > 0 && img.height > 0) {
    const aspect = img.width / img.height;
    let dw = size;
    let dh = size;
    let dx = x;
    let dy = y;
    if (aspect > 1) {
      dw = size * aspect;
      dx = x - (dw - size) / 2;
    } else {
      dh = size / aspect;
      // Align towards top (object-top) for portraits
      dy = y;
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, size, size);
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + size, y + size);
    if (member?.isSensei) {
      grad.addColorStop(0, "#00aeef");
      grad.addColorStop(1, "#3b82f6");
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = "#cbd5e1";
    }
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = member?.isSensei ? "#ffffff" : "#334155";
    ctx.font = `800 11px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = member?.isSensei ? "先生" : (member?.name || "?").slice(0, 2);
    ctx.fillText(label, x + size / 2, y + size / 2);
  }
  ctx.restore();

  // Circle border
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.strokeStyle = member?.isSensei ? "#7dd3fc" : "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function resolveHexColor(
  msg: MomoMessageItem,
  speaker: MomoCastMember | undefined,
  thread: MomoThread
): string {
  if (msg.bubbleThemeOverride && msg.bubbleThemeOverride !== "auto") {
    return BUBBLE_THEME_META[msg.bubbleThemeOverride].tailStyleHex;
  }
  if (msg.side === "right") {
    const theme: MomoBubbleTheme =
      speaker?.bubbleTheme || thread.rightBubbleTheme || "sensei_blue";
    return BUBBLE_THEME_META[theme].tailStyleHex;
  }
  if (speaker?.bubbleTheme) {
    return BUBBLE_THEME_META[speaker.bubbleTheme].tailStyleHex;
  }
  return BUBBLE_THEME_META.slate.tailStyleHex;
}

export async function renderMomoThreadToPngDataUrl(
  thread: MomoThread
): Promise<string> {
  // 1. Preload all referenced cast avatars & message images concurrently
  const castMap = new Map<string, MomoCastMember>();
  for (const c of thread.cast) castMap.set(c.id, c);

  const uniqueUrls = new Set<string>();
  for (const c of thread.cast) {
    if (c.avatarUrl) uniqueUrls.add(c.avatarUrl);
  }
  for (const m of thread.messages) {
    if (m.kind === "image" && m.imageUrl) uniqueUrls.add(m.imageUrl);
  }

  const imageMap = new Map<string, HTMLImageElement | null>();
  await Promise.all(
    Array.from(uniqueUrls).map(async (u) => {
      const loaded = await loadCanvasSafeImage(u);
      imageMap.set(u, loaded);
    })
  );

  // Temporary measurement canvas
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d")!;

  const headerH = thread.subTitle ? 64 : 52;
  const paddingX = 16;
  const avatarSize = 40;
  const avatarGap = 10;
  const msgFont = `500 12.5px ${FONT_FAMILY}`;
  const lineH = 18;
  const bubblePadX = 12;
  const bubblePadY = 8;

  type DrawTask = (ctx: CanvasRenderingContext2D) => void;
  const drawTasks: DrawTask[] = [];
  let cursorY = headerH + 16;

  const messages = thread.messages;

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const prev = i > 0 ? messages[i - 1] : null;
    const speaker = castMap.get(msg.speakerId);

    if (msg.kind === "system") {
      const text = msg.systemText || "システム表示";
      mctx.font = `700 10.5px ${FONT_FAMILY}`;
      const tw = Math.min(CANVAS_LOGICAL_WIDTH - 48, mctx.measureText(text).width + 24);
      const pillH = 22;
      const y = cursorY;
      drawTasks.push((ctx) => {
        const px = (CANVAS_LOGICAL_WIDTH - tw) / 2;
        ctx.fillStyle = "#e2e8f0";
        drawRoundedRectPath(ctx, px, y, tw, pillH, 11);
        ctx.fill();
        ctx.fillStyle = "#475569";
        ctx.font = `700 10.5px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, CANVAS_LOGICAL_WIDTH / 2, y + pillH / 2 + 0.5);
      });
      cursorY += pillH + 12;
      continue;
    }

    if (msg.kind === "choice") {
      const choices =
        msg.choices && msg.choices.length > 0 ? msg.choices : ["（選択肢）"];
      const boxW = Math.min(330, Math.round(CANVAS_LOGICAL_WIDTH * 0.84));
      const innerW = boxW - 24;
      mctx.font = `700 12px ${FONT_FAMILY}`;

      const choiceLayouts = choices.map((opt) => {
        const lines = wrapTextLines(mctx, opt || "選択肢", innerW - 24);
        const h = lines.length * 16 + 14;
        return { opt, lines, h };
      });
      const totalBoxH =
        34 +
        choiceLayouts.reduce((sum, item) => sum + item.h + 6, 0) +
        6;
      const isRight = msg.side === "right";
      const boxX = isRight
        ? CANVAS_LOGICAL_WIDTH - paddingX - boxW
        : paddingX;
      const y = cursorY;

      drawTasks.push((ctx) => {
        ctx.save();
        ctx.fillStyle = "#eef2f7";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        drawRoundedRectPath(ctx, boxX, y, boxW, totalBoxH, 12);
        ctx.fill();
        ctx.stroke();

        // Pink left accent bar
        ctx.save();
        drawRoundedRectPath(ctx, boxX, y, boxW, totalBoxH, 12);
        ctx.clip();
        ctx.fillStyle = "#f58a9b";
        ctx.fillRect(boxX, y, 4, totalBoxH);
        ctx.restore();

        // Card header
        ctx.fillStyle = "#f58a9b";
        drawRoundedRectPath(ctx, boxX + 12, y + 11, 5, 11, 2.5);
        ctx.fill();
        ctx.fillStyle = "#334155";
        ctx.font = `800 11px ${FONT_FAMILY}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("返信する", boxX + 22, y + 17);

        if (speaker?.name) {
          ctx.fillStyle = "#94a3b8";
          ctx.font = `600 10px ${FONT_FAMILY}`;
          ctx.textAlign = "right";
          ctx.fillText(speaker.name, boxX + boxW - 12, y + 17);
        }

        // Divider
        ctx.fillStyle = "#dce3ec";
        ctx.fillRect(boxX + 12, y + 29, boxW - 24, 1);

        // Choices
        let cy = y + 36;
        choiceLayouts.forEach((cl, idx) => {
          const selected = msg.selectedChoiceIndex === idx;
          ctx.fillStyle = selected ? "#e6f6fe" : "#ffffff";
          ctx.strokeStyle = selected ? "#00aeef" : "#e2e8f0";
          ctx.lineWidth = selected ? 1.5 : 1;
          drawRoundedRectPath(ctx, boxX + 12, cy, innerW, cl.h, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = selected ? "#0c4a6e" : "#334155";
          ctx.font = `700 12px ${FONT_FAMILY}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          cl.lines.forEach((line, lIdx) => {
            ctx.fillText(line, boxX + 20, cy + 7 + lIdx * 16);
          });
          if (selected) {
            ctx.fillStyle = "#00aeef";
            ctx.font = `900 12px ${FONT_FAMILY}`;
            ctx.textAlign = "right";
            ctx.textBaseline = "middle";
            ctx.fillText("✓", boxX + boxW - 20, cy + cl.h / 2);
          }
          cy += cl.h + 6;
        });
        ctx.restore();
      });

      cursorY += totalBoxH + 12;
      continue;
    }

    // Text or Image message
    const isRight = msg.side === "right";
    const sameSpeakerTurn =
      Boolean(prev) &&
      (prev!.kind === "text" || prev!.kind === "image") &&
      prev!.speakerId === msg.speakerId &&
      prev!.side === msg.side;

    const reserveAvatarSpace = isRight
      ? thread.showRightAvatar
      : thread.showLeftAvatar;
    const showAvatar = isRight
      ? thread.showRightAvatar && !sameSpeakerTurn
      : thread.showLeftAvatar && !sameSpeakerTurn;
    const showName = isRight
      ? thread.showRightAvatar && !sameSpeakerTurn
      : !sameSpeakerTurn;

    const colStartX = isRight
      ? CANVAS_LOGICAL_WIDTH - paddingX - (reserveAvatarSpace ? avatarSize + avatarGap : 0)
      : paddingX + (reserveAvatarSpace ? avatarSize + avatarGap : 0);

    const maxContentW = reserveAvatarSpace ? 286 : 330;
    let turnTopY = cursorY;
    const avatarX = isRight
      ? CANVAS_LOGICAL_WIDTH - paddingX - avatarSize
      : paddingX;

    if (showAvatar) {
      const avImg = speaker?.avatarUrl ? imageMap.get(speaker.avatarUrl) || null : null;
      const ay = turnTopY;
      drawTasks.push((ctx) => {
        drawAvatarCircle(ctx, avImg, speaker, avatarX, ay, avatarSize);
      });
    }

    if (showName) {
      const ny = turnTopY;
      const spName = speaker?.name || "キャラクター";
      drawTasks.push((ctx) => {
        ctx.fillStyle = "#334155";
        ctx.font = `700 11px ${FONT_FAMILY}`;
        ctx.textAlign = isRight ? "right" : "left";
        ctx.textBaseline = "top";
        ctx.fillText(spName, colStartX, ny);
      });
      turnTopY += 16;
    }

    if (msg.kind === "image") {
      const photoImg = msg.imageUrl ? imageMap.get(msg.imageUrl) || null : null;
      const cardW = 220;
      let imgH = 124;
      if (photoImg && photoImg.width > 0 && photoImg.height > 0) {
        imgH = Math.min(220, Math.max(80, Math.round((cardW * photoImg.height) / photoImg.width)));
      }
      mctx.font = `500 11px ${FONT_FAMILY}`;
      const capLines = msg.imageCaption
        ? wrapTextLines(mctx, msg.imageCaption, cardW - 20)
        : [];
      const capH = capLines.length > 0 ? capLines.length * 15 + 12 : 0;
      const cardH = imgH + capH;
      const cardX = isRight ? colStartX - cardW : colStartX;
      const y = turnTopY;

      drawTasks.push((ctx) => {
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        drawRoundedRectPath(ctx, cardX, y, cardW, cardH, 12);
        ctx.fill();
        ctx.stroke();

        ctx.save();
        drawRoundedRectPath(ctx, cardX, y, cardW, cardH, 12);
        ctx.clip();
        if (photoImg) {
          ctx.drawImage(photoImg, cardX, y, cardW, imgH);
        } else {
          ctx.fillStyle = "#e2e8f0";
          ctx.fillRect(cardX, y, cardW, imgH);
          ctx.fillStyle = "#64748b";
          ctx.font = `700 11px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(msg.imageUrl ? "外部画像（読込不可）" : "画像未設定", cardX + cardW / 2, y + imgH / 2);
        }
        ctx.restore();

        if (capLines.length > 0) {
          ctx.fillStyle = "#f1f5f9";
          ctx.fillRect(cardX, y + imgH, cardW, 1);
          ctx.fillStyle = "#334155";
          ctx.font = `500 11px ${FONT_FAMILY}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          capLines.forEach((ln, li) => {
            ctx.fillText(ln, cardX + 10, y + imgH + 6 + li * 15);
          });
        }
        ctx.restore();

        if (msg.timestamp) {
          ctx.fillStyle = "#94a3b8";
          ctx.font = `500 9.5px ${FONT_FAMILY}`;
          ctx.textBaseline = "bottom";
          if (isRight) {
            ctx.textAlign = "right";
            ctx.fillText(msg.timestamp, cardX - 6, y + cardH - 2);
          } else {
            ctx.textAlign = "left";
            ctx.fillText(msg.timestamp, cardX + cardW + 6, y + cardH - 2);
          }
        }
      });

      const minAvatarBottom = showAvatar ? cursorY + avatarSize : 0;
      cursorY = Math.max(turnTopY + cardH, minAvatarBottom) + 12;
      continue;
    }

    // Standard multi-bubble text message
    const bubbleTexts =
      msg.bubbles && msg.bubbles.length > 0 ? msg.bubbles : ["..."];
    const hexColor = resolveHexColor(msg, speaker, thread);
    mctx.font = msgFont;

    let innerY = turnTopY;
    for (let bIdx = 0; bIdx < bubbleTexts.length; bIdx++) {
      const text = bubbleTexts[bIdx] || "（空メッセージ）";
      const lines = wrapTextLines(mctx, text, maxContentW - bubblePadX * 2);
      const maxLineW = Math.max(
        24,
        ...lines.map((l) => mctx.measureText(l).width)
      );
      const bw = Math.min(maxContentW, Math.ceil(maxLineW) + bubblePadX * 2);
      const bh = lines.length * lineH + bubblePadY * 2;
      const bx = isRight ? colStartX - bw : colStartX;
      const by = innerY;
      const drawTail = bIdx === 0 && !sameSpeakerTurn;
      const isLast = bIdx === bubbleTexts.length - 1;
      const ts = isLast ? msg.timestamp : undefined;

      drawTasks.push((ctx) => {
        ctx.save();
        ctx.fillStyle = hexColor;
        drawRoundedRectPath(ctx, bx, by, bw, bh, 11);
        ctx.fill();

        if (drawTail) {
          ctx.beginPath();
          if (isRight) {
            ctx.moveTo(bx + bw - 1, by + 10);
            ctx.lineTo(bx + bw + 6, by + 15);
            ctx.lineTo(bx + bw - 1, by + 20);
          } else {
            ctx.moveTo(bx + 1, by + 10);
            ctx.lineTo(bx - 6, by + 15);
            ctx.lineTo(bx + 1, by + 20);
          }
          ctx.closePath();
          ctx.fill();
        }

        ctx.fillStyle = "#ffffff";
        ctx.font = msgFont;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        lines.forEach((ln, li) => {
          ctx.fillText(ln, bx + bubblePadX, by + bubblePadY + li * lineH);
        });

        if (ts) {
          ctx.fillStyle = "#94a3b8";
          ctx.font = `500 9.5px ${FONT_FAMILY}`;
          ctx.textBaseline = "bottom";
          if (isRight) {
            ctx.textAlign = "right";
            ctx.fillText(ts, bx - 6, by + bh - 2);
          } else {
            ctx.textAlign = "left";
            ctx.fillText(ts, bx + bw + 6, by + bh - 2);
          }
        }
        ctx.restore();
      });

      innerY += bh + 6;
    }

    const minAvatarBottom = showAvatar ? cursorY + avatarSize : 0;
    cursorY = Math.max(innerY - 6, minAvatarBottom) + 12;
  }

  const footerH = 26;
  const totalHeight = Math.max(200, cursorY + footerH + 6);

  // 2. Render onto scaled final canvas
  const outCanvas = document.createElement("canvas");
  outCanvas.width = CANVAS_LOGICAL_WIDTH * CANVAS_SCALE;
  outCanvas.height = totalHeight * CANVAS_SCALE;
  const ctx = outCanvas.getContext("2d")!;
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);

  // Canvas background
  ctx.fillStyle = "#f9fafc";
  ctx.fillRect(0, 0, CANVAS_LOGICAL_WIDTH, totalHeight);

  // Header bar gradient
  const headerGrad = ctx.createLinearGradient(0, 0, CANVAS_LOGICAL_WIDTH, 0);
  headerGrad.addColorStop(0, "#f58a9b");
  headerGrad.addColorStop(1, "#f4728c");
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, CANVAS_LOGICAL_WIDTH, headerH);

  // Header badge + titles
  ctx.fillStyle = "rgba(255,255,255,0.24)";
  drawRoundedRectPath(ctx, 14, 11, 30, 30, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 15px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("♥", 29, 27);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `900 14px ${FONT_FAMILY}`;
  ctx.fillText("MomoTalk", 52, 12);

  if (thread.title) {
    const titleX = 128;
    const availW = CANVAS_LOGICAL_WIDTH - titleX - 16;
    ctx.font = `800 11px ${FONT_FAMILY}`;
    const titleText = thread.title;
    const tw = Math.min(availW, ctx.measureText(titleText).width + 14);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    drawRoundedRectPath(ctx, titleX, 11, tw, 20, 6);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(titleText, titleX + 7, 15, availW - 14);
  }

  if (thread.subTitle) {
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = `600 10.5px ${FONT_FAMILY}`;
    ctx.fillText(thread.subTitle, 52, 38, CANVAS_LOGICAL_WIDTH - 68);
  }

  // Draw all messages
  for (const task of drawTasks) {
    task(ctx);
  }

  // Subtle footer watermark
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(16, totalHeight - footerH, CANVAS_LOGICAL_WIDTH - 32, 1);
  ctx.fillStyle = "#94a3b8";
  ctx.font = `700 9.5px ${FONT_FAMILY}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "MomoTalk Studio",
    CANVAS_LOGICAL_WIDTH - 16,
    totalHeight - footerH / 2 + 1
  );

  return outCanvas.toDataURL("image/png");
}
