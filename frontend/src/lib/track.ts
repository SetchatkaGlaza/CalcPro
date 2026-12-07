/** События воронки: пачками и без влияния на скорость виджета. */
type Ev = { calculator: string; session_id: string; kind: string; step: number };

let queue: Ev[] = [];
let timer: number | undefined;
const sent = new Set<string>();

export function sessionId(slug: string): string {
  const key = `calcpro_sid_${slug}`;
  try {
    let v = sessionStorage.getItem(key);
    if (!v) {
      v = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem(key, v);
    }
    return v;
  } catch {
    return "nostorage" + Math.random().toString(36).slice(2);
  }
}

function flush() {
  if (!queue.length) return;
  const body = JSON.stringify({ events: queue.splice(0, 50) });
  fetch("/api/v1/events", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
}

/** Каждое событие (вид + шаг) отправляется один раз за сессию. */
export function track(slug: string, kind: string, step = 0, preview = false) {
  if (preview) return;
  const sid = sessionId(slug);
  const key = `${slug}:${sid}:${kind}:${step}`;
  if (sent.has(key)) return;
  sent.add(key);
  queue.push({ calculator: slug, session_id: sid, kind, step });
  clearTimeout(timer);
  timer = window.setTimeout(flush, 600);
}

if (typeof window !== "undefined") window.addEventListener("pagehide", flush);
