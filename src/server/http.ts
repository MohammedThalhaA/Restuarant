// Small helpers shared by the route handlers. Server-only.

export function parseTable(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 999 ? n : null;
}

export const bad = (message: string, status = 400) => Response.json({ error: message }, { status });

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

/** Run a mutation and turn thrown errors into a 400 with a friendly message. */
export function attempt(fn: () => void): Response | null {
  try {
    fn();
    return null;
  } catch (e) {
    return bad(e instanceof Error ? e.message : "Something went wrong");
  }
}
