export interface SequenceClipSource {
  index: number;
  rawName: string;
  label: string;
  duration: number;
  isFurnitureClip?: boolean;
}

export interface MotionSequenceStep {
  id: string;
  clipIndex: number;
  rawName: string;
  label: string;
  repeat: number;
  duration: number;
}

export interface MotionSequencePreset {
  id: "move" | "attack" | "move_to_attack" | "stand_attack" | "victory";
  label: string;
  shortDesc: string;
  hasMove?: boolean;
  hasAttack?: boolean;
  hasDelayClip?: boolean;
  steps: MotionSequenceStep[];
}

export interface MotionSequenceOptions {
  moveLoops: number;
  shootLoops: number;
  includeAttackDelay: boolean;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripNumericPrefix(rawName: string): string {
  return String(rawName || "").replace(/^\d+_/, "");
}

/**
 * Resolves a base combat/victory clip matching any candidate clip name,
 * ignoring dynamically appended Cafe furniture interaction clips.
 */
export function findCombatClip(
  clips: SequenceClipSource[],
  candidates: string[]
): SequenceClipSource | null {
  const baseClips = clips.filter((c) => !c.isFurnitureClip);
  if (baseClips.length === 0) return null;

  // Pass 1: exact case-insensitive match
  for (const cand of candidates) {
    const lower = cand.toLowerCase();
    const hit = baseClips.find(
      (c) => stripNumericPrefix(c.rawName).toLowerCase() === lower
    );
    if (hit) return hit;
  }

  // Pass 2: variant suffix match (e.g. Move_Ing_01, Normal_Attack_Ing_A)
  for (const cand of candidates) {
    const re = new RegExp(`^${escapeRegex(cand)}(?:_\\d+|_[A-Z])?$`, "i");
    const hit = baseClips.find((c) => re.test(stripNumericPrefix(c.rawName)));
    if (hit) return hit;
  }

  return null;
}

interface DraftStep {
  clip: SequenceClipSource;
  repeat: number;
}

function toSequenceSteps(
  presetId: string,
  drafts: DraftStep[]
): MotionSequenceStep[] {
  return drafts.map((d, pos) => ({
    id: `${presetId}_${pos}_${d.clip.index}`,
    clipIndex: d.clip.index,
    rawName: d.clip.rawName,
    label: d.clip.label,
    repeat: Math.max(1, d.repeat),
    duration: Math.max(0.01, d.clip.duration || 0.01),
  }));
}

function buildAttackDraftSteps(
  callsign: SequenceClipSource | null,
  start: SequenceClipSource | null,
  ing: SequenceClipSource | null,
  delay: SequenceClipSource | null,
  end: SequenceClipSource | null,
  reload: SequenceClipSource | null,
  opts: MotionSequenceOptions
): DraftStep[] {
  const steps: DraftStep[] = [];
  if (callsign) steps.push({ clip: callsign, repeat: 1 });
  if (start) steps.push({ clip: start, repeat: 1 });

  if (ing) {
    const loops = Math.max(1, opts.shootLoops);
    if (opts.includeAttackDelay && delay) {
      for (let i = 0; i < loops; i++) {
        steps.push({ clip: ing, repeat: 1 });
        // Skip trailing delay after the final shot so it transitions cleanly into Attack_End
        if (i < loops - 1) {
          steps.push({ clip: delay, repeat: 1 });
        }
      }
    } else {
      steps.push({ clip: ing, repeat: loops });
    }
  }

  if (end) steps.push({ clip: end, repeat: 1 });
  if (reload) steps.push({ clip: reload, repeat: 1 });
  return steps;
}

/**
 * Builds preset connected motion sequences (Move, Attack, Move->Attack, Stand Attack, Victory)
 * available for the currently loaded student GLB.
 */
export function buildMotionSequencePresets(
  clips: SequenceClipSource[],
  opts: MotionSequenceOptions
): MotionSequencePreset[] {
  const presets: MotionSequencePreset[] = [];
  const moveLoops = Math.max(1, opts.moveLoops);

  // Move clips
  const moveCallsign = findCombatClip(clips, ["Move_Callsign", "Move_Callsign_Random"]);
  const moveIng = findCombatClip(clips, ["Move_Ing"]);
  const moveEndNormal = findCombatClip(clips, ["Move_End_Normal", "Move_End_Stand"]);

  const moveDrafts: DraftStep[] = [];
  if (moveCallsign) moveDrafts.push({ clip: moveCallsign, repeat: 1 });
  if (moveIng) moveDrafts.push({ clip: moveIng, repeat: moveLoops });
  if (moveEndNormal) moveDrafts.push({ clip: moveEndNormal, repeat: 1 });

  if (moveDrafts.length >= 2) {
    presets.push({
      id: "move",
      label: "移動一連",
      shortDesc: `号令→走り×${moveLoops}→停止`,
      hasMove: true,
      steps: toSequenceSteps("move", moveDrafts),
    });
  }

  // Normal attack clips
  const normalCallsign = findCombatClip(clips, ["Normal_Callsign", "Normal_Callsign_Random"]);
  const normalStart = findCombatClip(clips, ["Normal_Attack_Start"]);
  const normalIng = findCombatClip(clips, ["Normal_Attack_Ing"]);
  const normalDelay = findCombatClip(clips, ["Normal_Attack_Delay"]);
  const normalEnd = findCombatClip(clips, ["Normal_Attack_End"]);
  const normalReload = findCombatClip(clips, ["Normal_Reload", "Normal_Reload_Random"]);

  const attackDrafts = buildAttackDraftSteps(
    normalCallsign,
    normalStart,
    normalIng,
    normalDelay,
    normalEnd,
    normalReload,
    opts
  );

  if (attackDrafts.length >= 2) {
    presets.push({
      id: "attack",
      label: "攻撃一連",
      shortDesc:
        opts.includeAttackDelay && normalDelay
          ? "号令→開始→射撃↔待機→終了→リロード"
          : "号令→開始→射撃連射→終了→リロード",
      hasAttack: true,
      hasDelayClip: Boolean(normalDelay),
      steps: toSequenceSteps("attack", attackDrafts),
    });
  }

  // Move -> Attack combined preset
  if (moveDrafts.length >= 2 && attackDrafts.length >= 2) {
    presets.push({
      id: "move_to_attack",
      label: "移動→攻撃",
      shortDesc: "移動一連からそのまま攻撃一連へ接続",
      hasMove: true,
      hasAttack: true,
      hasDelayClip: Boolean(normalDelay),
      steps: toSequenceSteps("move_to_attack", [...moveDrafts, ...attackDrafts]),
    });
  }

  // Stand / Cover attack preset (when character has Stand_Attack_* clips)
  const standMoveEnd = findCombatClip(clips, ["Move_End_Stand"]);
  const standCallsign = findCombatClip(clips, ["Stand_Callsign", "Stand_Callsign_Random"]);
  const standStart = findCombatClip(clips, ["Stand_Attack_Start"]);
  const standIng = findCombatClip(clips, ["Stand_Attack_Ing"]);
  const standDelay = findCombatClip(clips, ["Stand_Attack_Delay"]);
  const standEnd = findCombatClip(clips, ["Stand_Attack_End"]);
  const standReload = findCombatClip(clips, ["Stand_Reload", "Stand_Reload_Random"]);

  if (standStart || standIng) {
    const standDrafts: DraftStep[] = [];
    if (standMoveEnd) standDrafts.push({ clip: standMoveEnd, repeat: 1 });
    standDrafts.push(
      ...buildAttackDraftSteps(
        standCallsign,
        standStart,
        standIng,
        standDelay,
        standEnd,
        standReload,
        opts
      )
    );
    if (standDrafts.length >= 2) {
      presets.push({
        id: "stand_attack",
        label: "遮蔽・立攻撃",
        shortDesc: "遮蔽到着〜立射撃〜立リロード",
        hasAttack: true,
        hasDelayClip: Boolean(standDelay),
        steps: toSequenceSteps("stand_attack", standDrafts),
      });
    }
  }

  // Victory preset
  const victoryStart = findCombatClip(clips, ["Victory_Start", "Victory_Start_Random"]);
  const victoryEnd = findCombatClip(clips, ["Victory_End", "Victory_End_Random"]);
  if (victoryStart && victoryEnd) {
    presets.push({
      id: "victory",
      label: "勝利一連",
      shortDesc: "勝利(開始)→勝利ポーズ×2",
      steps: toSequenceSteps("victory", [
        { clip: victoryStart, repeat: 1 },
        { clip: victoryEnd, repeat: 2 },
      ]),
    });
  }

  return presets;
}

export function getStepDuration(step: MotionSequenceStep): number {
  return Math.max(0.01, step.duration) * Math.max(1, step.repeat);
}

export function getSequenceTotalDuration(steps: MotionSequenceStep[]): number {
  let total = 0;
  for (const s of steps) {
    total += getStepDuration(s);
  }
  return total;
}

export function getSequenceStepStartOffset(
  steps: MotionSequenceStep[],
  stepIndex: number
): number {
  let offset = 0;
  const limit = Math.min(Math.max(0, stepIndex), steps.length);
  for (let i = 0; i < limit; i++) {
    offset += getStepDuration(steps[i]);
  }
  return offset;
}

export function resolveSequenceGlobalTime(
  steps: MotionSequenceStep[],
  globalSec: number
): { stepIndex: number; stepElapsed: number; clipLocalTime: number } {
  if (steps.length === 0) {
    return { stepIndex: 0, stepElapsed: 0, clipLocalTime: 0 };
  }
  const totalDur = Math.max(0.01, getSequenceTotalDuration(steps));
  const clamped = Math.min(Math.max(globalSec, 0), totalDur);

  // Snap to end of final step instead of wrapping modulo 0
  if (clamped >= totalDur - 0.0005) {
    const lastIdx = steps.length - 1;
    const lastStep = steps[lastIdx];
    const lastStepDur = getStepDuration(lastStep);
    const clipDur = Math.max(0.01, lastStep.duration);
    return {
      stepIndex: lastIdx,
      stepElapsed: lastStepDur,
      clipLocalTime: Math.max(0, clipDur - 0.001),
    };
  }

  let acc = 0;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const stepDur = getStepDuration(step);
    if (clamped < acc + stepDur || i === steps.length - 1) {
      const stepElapsed = Math.max(0, clamped - acc);
      const clipDur = Math.max(0.01, step.duration);
      const clipLocalTime = stepElapsed % clipDur;
      return { stepIndex: i, stepElapsed, clipLocalTime };
    }
    acc += stepDur;
  }

  return { stepIndex: 0, stepElapsed: 0, clipLocalTime: 0 };
}

/**
 * Returns true if keyboard Spacebar play/pause should be ignored because
 * the user is typing in an input, textarea, select dropdown, or editable element.
 * Allows `<input type="range">` (timeline scrubber) and `<button>`.
 */
export function shouldIgnoreSpaceShortcut(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === "undefined") return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.closest("[role='textbox']")) return true;
  if (tag === "INPUT") {
    const input = target as HTMLInputElement;
    if ((input.type || "").toLowerCase() !== "range") return true;
  }
  return false;
}
