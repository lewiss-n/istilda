import "server-only";

/**
 * Reads a request body as text, but gives up (returns null) once it passes `maxBytes`.
 * Public endpoints use this so one huge request can't use up the server's memory.
 */
export async function readLimitedText(req: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Like readLimitedText, then parses JSON. Returns undefined for oversized or invalid bodies. */
export async function readLimitedJson<T>(req: Request, maxBytes: number): Promise<T | undefined> {
  const text = await readLimitedText(req, maxBytes);
  if (text === null) return undefined;
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
}
