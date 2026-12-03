import { runDuePosts } from "./posts";

const DEFAULT_INTERVAL_MS = 30_000;

type SchedulerState = { timer?: ReturnType<typeof setInterval>; running: boolean };
const g = globalThis as typeof globalThis & { __ptpScheduler?: SchedulerState };

export interface SchedulerHooks {
  guard?: (workspaceId: string, now: Date) => boolean;
}

/** Prozess-interner Scheduler (wie die Jobs): ein Takt pro Prozess, Überlappungen werden übersprungen. */
export function startScheduler(hooks: SchedulerHooks = {}): boolean {
  if (process.env.SCHEDULER_DISABLED === "true" || g.__ptpScheduler?.timer) return false;
  const state: SchedulerState = (g.__ptpScheduler = { running: false });
  const interval = Number(process.env.SCHEDULER_INTERVAL_MS) || DEFAULT_INTERVAL_MS;
  const tick = async () => {
    if (state.running) return;
    state.running = true;
    try {
      await runDuePosts({ guard: hooks.guard });
    } catch (e) {
      console.error("Scheduler-Fehler:", e instanceof Error ? e.message : e);
    } finally {
      state.running = false;
    }
  };
  state.timer = setInterval(tick, interval);
  state.timer.unref?.();
  void tick();
  return true;
}

export function stopScheduler() {
  if (g.__ptpScheduler?.timer) clearInterval(g.__ptpScheduler.timer);
  g.__ptpScheduler = undefined;
}
