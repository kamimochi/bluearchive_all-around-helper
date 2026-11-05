/**
 * 汎用検索演算子パーサー＆マッチャー
 *
 * サポートする構文：
 * - スペース区切り (AND): `水着 アビドス` または `水着 AND アビドス`
 * - OR 検索: `ホシノ OR シロコ` または `ホシノ | シロコ`
 * - NOT (除外) 検索: `-トリニティ` または `!トリニティ`
 * - 完全一致フレーズ: `"対策委員会"`
 * - フィールド・比較演算子: `year:2024`, `year>=2023`, `school:ゲヘナ`, `話者:シロコ`, `bgm:Aoharu` 等
 */

export interface ParsedTerm {
  negated: boolean;
  field?: string;
  op?: ":" | "=" | ">=" | "<=" | ">" | "<";
  value: string;
}

export type ParsedQuery = ParsedTerm[][]; // OR groups of AND terms

function tokenizeQuery(raw: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const s = raw.trim();
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) break;

    if (s[i] === "|") {
      tokens.push("OR");
      i++;
      continue;
    }

    let token = "";
    let inQuote = false;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '"') {
        inQuote = !inQuote;
        i++;
        continue;
      }
      if (!inQuote && /\s/.test(ch)) break;
      if (!inQuote && ch === "|") break;
      token += ch;
      i++;
    }
    if (token) tokens.push(token);
  }
  return tokens;
}

function parseSingleTerm(token: string): ParsedTerm {
  let negated = false;
  let body = token;
  if ((body.startsWith("-") || body.startsWith("!")) && body.length > 1) {
    negated = true;
    body = body.slice(1);
  }

  const m = body.match(/^([a-zA-Z0-9_\u3040-\u9faf]+)(>=|<=|>|<|:|=)(.+)$/);
  if (m) {
    return {
      negated,
      field: m[1].toLowerCase(),
      op: m[2] as ParsedTerm["op"],
      value: m[3].toLowerCase(),
    };
  }

  return {
    negated,
    value: body.toLowerCase(),
  };
}

export function parseSearchQuery(raw: string): ParsedQuery {
  if (!raw || !raw.trim()) return [];
  const tokens = tokenizeQuery(raw);
  const orGroups: ParsedTerm[][] = [[]];

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const upper = t.toUpperCase();
    if (upper === "OR" || t === "|") {
      if (orGroups[orGroups.length - 1].length > 0) {
        orGroups.push([]);
      }
      continue;
    }
    if (upper === "AND" || t === "&") {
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
      ? rawVal.map((v) => String(v).toLowerCase()).join(" ")
      : String(rawVal).toLowerCase();

    if (op === "=") {
      return strTarget === term.value || strTarget.includes(term.value);
    }
    return strTarget.includes(term.value);
  }

  const hay = ctx.text.toLowerCase();
  return hay.includes(term.value);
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
