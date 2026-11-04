/** クライアント側で JSON を gzip 圧縮して送信するためのヘルパー */
export async function buildGzipJsonRequest(value: unknown): Promise<{
  body: Blob | string;
  headers: Record<string, string>;
}> {
  const json = JSON.stringify(value);

  // CompressionStream 非対応ブラウザでは非圧縮でフォールバック
  if (typeof CompressionStream === "undefined") {
    return {
      body: json,
      headers: { "Content-Type": "application/json" },
    };
  }

  const stream = new Blob([json], { type: "application/json" })
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  const blob = await new Response(stream).blob();

  return {
    body: blob,
    headers: {
      "Content-Type": "application/json",
      "Content-Encoding": "gzip",
    },
  };
}

/** オブジェクトを gzip 圧縮した Blob に変換する（Supabase Signed Upload URL 用） */
export async function compressJsonToGzipBlob(value: unknown): Promise<Blob> {
  const json = JSON.stringify(value);
  if (typeof CompressionStream === "undefined") {
    return new Blob([json], { type: "application/json" });
  }
  const stream = new Blob([json], { type: "application/json" })
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

/**
 * 署名付きURL等からデータを取得し、gzip 圧縮されていればブラウザ側で展開して JSON パースする
 * （Vercel の 4.5MB 制限を完全にバイパスして大容量データを高速取得できる）
 */
export async function fetchAndParseGzipJson<T = unknown>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to fetch cloud data (${res.status})`);
  }
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);

  // Gzip magic number (0x1f 0x8b) チェック
  if (
    bytes.length >= 2 &&
    bytes[0] === 0x1f &&
    bytes[1] === 0x8b &&
    typeof DecompressionStream !== "undefined"
  ) {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    const text = await new Response(stream).text();
    return JSON.parse(text) as T;
  }

  const text = new TextDecoder("utf-8").decode(bytes);
  return JSON.parse(text) as T;
}
