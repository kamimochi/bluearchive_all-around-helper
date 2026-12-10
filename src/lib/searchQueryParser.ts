/**
 * 汎用検索演算子パーサー＆マッチャー（ひらがな⇔カタカナ＆生徒名ルビ検索対応）
 *
 * サポートする構文：
 * - スペース区切り (AND): `水着 アビドス` または `水着 AND アビドス`
 * - OR 検索: `ホシノ OR シロコ` または `ホシノ | シロコ`
 * - NOT (除外) 検索: `-トリニティ` または `!トリニティ`
 * - 完全一致フレーズ: `"対策委員会"`
 * - フィールド・比較演算子: `year:2024`, `year>=2023`, `school:ゲヘナ`, `話者:シロコ`, `bgm:Aoharu` 等
 */

import studentRubyMap from "@/lib/studentRubyMap.json";

export function katakanaToHiragana(str: string): string {
  return String(str || "")
    .normalize("NFKC")
    .replace(/[\u30A1-\u30F6]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0x60)
    )
    .toLowerCase();
}

const RUBY_ENTRIES: { keyHira: string; tokens: string[] }[] = Object.entries(
  studentRubyMap as Record<string, string>
).map(([k, v]) => ({
  keyHira: katakanaToHiragana(k),
  tokens: katakanaToHiragana(v).split(/\s+/).filter(Boolean),
}));

const SPEAKER_FIELD_KEYS = [
  "speaker",
  "話者",
  "name",
  "名前",
  "生徒",
  "student",
  "char",
];

function findRubyAliases(normalizedValue: string): string[] {
  if (!normalizedValue) return [];
  const hasKanji = /[\u4e00-\u9faf]/.test(normalizedValue);
  if (!hasKanji && normalizedValue.length < 3) return [];
  if (hasKanji && normalizedValue.length < 2) return [];

  const matches = new Set<string>();
  for (const entry of RUBY_ENTRIES) {
    if (entry.tokens.some((tok) => tok.startsWith(normalizedValue))) {
      matches.add(entry.keyHira);
    }
  }
  return Array.from(matches);
}

export function includesHiragana(
  haystack: string | null | undefined,
  query: string,
  expandStudentRuby = true
): boolean {
  const q = katakanaToHiragana(query).trim();
  if (!q) return true;
  const h = katakanaToHiragana(haystack || "");
  if (h.includes(q)) return true;
  if (expandStudentRuby) {
    const aliases = findRubyAliases(q);
    if (aliases.some((alias) => h.includes(alias))) return true;
  }
  return false;
}

export interface ParsedTerm {
  negated: boolean;
  field?: string;
  op?: ":" | "=" | ">=" | "<=" | ">" | "<";
  value: string;
  rubyAliases?: string[];
}

export type ParsedQuery = ParsedTerm[][]; // OR groups of AND terms

interface QueryToken {
  text: string;
  quoted: boolean;
  fullQuoted: boolean;
}

function tokenizeQuery(raw: string): QueryToken[] {
  const tokens: QueryToken[] = [];
  let i = 0;
  const s = raw.trim();
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) break;

    if (s[i] === "|") {
      tokens.push({ text: "OR", quoted: false, fullQuoted: false });
      i++;
      continue;
    }

    let token = "";
    let inQuote = false;
    let sawQuote = false;
    const startsWithQuote = s[i] === '"';
    let unquotedCharAdded = false;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '"') {
        inQuote = !inQuote;
        sawQuote = true;
        i++;
        continue;
      }
      if (!inQuote && /\s/.test(ch)) break;
      if (!inQuote && ch === "|") break;
      if (!inQuote) unquotedCharAdded = true;
      token += ch;
      i++;
    }
    if (token) {
      tokens.push({
        text: token,
        quoted: sawQuote,
        fullQuoted: startsWithQuote && !unquotedCharAdded,
      });
    }
  }
  return tokens;
}

function parseSingleTerm(token: QueryToken): ParsedTerm {
  if (token.fullQuoted) {
    const value = katakanaToHiragana(token.text);
    return {
      negated: false,
      value,
      rubyAliases: findRubyAliases(value),
    };
  }

  let negated = false;
  let body = token.text;
  if ((body.startsWith("-") || body.startsWith("!")) && body.length > 1) {
    negated = true;
    body = body.slice(1);
  }

  const m = body.match(/^([a-zA-Z0-9_\u3040-\u9faf]+)(>=|<=|>|<|:|=)(.+)$/);
  if (m) {
    const op = m[2] as ParsedTerm["op"];
    const value = katakanaToHiragana(m[3]);
    return {
      negated,
      field: m[1].toLowerCase(),
      op,
      value,
      rubyAliases: op === ":" || op === "=" ? findRubyAliases(value) : undefined,
    };
  }

  const value = katakanaToHiragana(body);
  return {
    negated,
    value,
    rubyAliases: findRubyAliases(value),
  };
}

export function parseSearchQuery(raw: string): ParsedQuery {
  if (!raw || !raw.trim()) return [];
  const tokens = tokenizeQuery(raw);
  const orGroups: ParsedTerm[][] = [[]];

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const upper = t.text.toUpperCase();
    if (!t.quoted && (upper === "OR" || t.text === "|")) {
      if (orGroups[orGroups.length - 1].length > 0) {
        orGroups.push([]);
      }
      continue;
    }
    if (!t.quoted && (upper === "AND" || t.text === "&")) {
      continue;
    }
    orGroups[orGroups.length - 1].push(parseSingleTerm(t));
  }

  return orGroups.filter((g) => g.length > 0);
}

export interface SearchableItemContext {
  /** デフォルトの全文検索対象テキスト（小文字変換不要、内部で小文字化） */
  text: string;
  /** フィールド指定検索用（例: { year: 2024, school: "ゲヘナ", speaker: "シロコ" }） */
  fields?: Record<string, string | number | boolean | (string | number)[] | null | undefined>;
}

function matchSingleTerm(term: ParsedTerm, ctx: SearchableItemContext): boolean {
  if (!term.value) return true;

  if (term.field && ctx.fields) {
    const rawVal = ctx.fields[term.field];
    if (rawVal === undefined || rawVal === null) {
      return false;
    }

    const op = term.op || ":";
    if (op === ">=" || op === "<=" || op === ">" || op === "<") {
      const targetNum = Number(term.value);
      const itemNum = Array.isArray(rawVal) ? Number(rawVal[0]) : Number(rawVal);
      if (Number.isNaN(targetNum) || Number.isNaN(itemNum)) return false;
      if (op === ">=") return itemNum >= targetNum;
      if (op === "<=") return itemNum <= targetNum;
      if (op === ">") return itemNum > targetNum;
      if (op === "<") return itemNum < targetNum;
    }

    const strTarget = Array.isArray(rawVal)
      ? rawVal.map((v) => katakanaToHiragana(String(v))).join(" ")
      : katakanaToHiragana(String(rawVal));

    if (op === "=") {
      return (
        strTarget === term.value ||
        strTarget.includes(term.value) ||
        Boolean(term.rubyAliases?.some((a) => strTarget.includes(a)))
      );
    }
    return (
      strTarget.includes(term.value) ||
      Boolean(term.rubyAliases?.some((a) => strTarget.includes(a)))
    );
  }

  const hay = katakanaToHiragana(ctx.text);
  if (hay.includes(term.value)) return true;

  if (term.rubyAliases && term.rubyAliases.length > 0) {
    if (ctx.fields) {
      for (const fk of SPEAKER_FIELD_KEYS) {
        const rawF = ctx.fields[fk];
        if (rawF !== undefined && rawF !== null) {
          const fv = Array.isArray(rawF)
            ? rawF.map((v) => katakanaToHiragana(String(v))).join(" ")
            : katakanaToHiragana(String(rawF));
          if (term.rubyAliases.some((a) => fv.includes(a))) return true;
        }
      }
    }
    if (term.rubyAliases.some((a) => a.length >= 3 && hay.includes(a))) {
      return true;
    }
  }

  return false;
}

export function matchesParsedQuery(
  parsed: ParsedQuery,
  ctx: SearchableItemContext
): boolean {
  if (parsed.length === 0) return true;

  return parsed.some((andGroup) =>
    andGroup.every((term) => {
      const hit = matchSingleTerm(term, ctx);
      return term.negated ? !hit : hit;
    })
  );
}
