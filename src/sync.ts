// WebDAV 同步：真实读写远端快照，按更新时间合并两端数据
// 远端就一个 JSON 文件（SnapshotV2 数据契约），账号密码走 Basic Auth
import { Storage, signal } from "nsh";
import { snap, syncOn, type Category, type SnapshotV2, type Task } from "./model";

const KEY_URL = "dav.url";
const KEY_USER = "dav.user";
const KEY_PASS = "dav.pass";
const KEY_LAST = "dav.lastSyncAt";
const KEY_LOCAL = "doit.snapshot.v2";
const REMOTE_FILE = "doit-snapshot.json";

// ---------- 配置（改了就是 dirty，保存后写进 Storage） ----------
export const davUrl = signal("");
export const davUser = signal("");
export const davPass = signal("");
export const davDirty = signal(false);

// ---------- 同步状态 ----------
export type SyncState = "idle" | "syncing" | "ok" | "error";
export const syncState = signal<SyncState>("idle");
export const syncNote = signal<string>("尚未同步");
export const lastSyncAt = signal<string | null>(null);

export interface SyncOutcome {
  ok: boolean;
  message: string;
  pulled: number;
  pushed: number;
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

// ---------- 地址与鉴权 ----------
function baseUrl(): string {
  const u = davUrl().trim();
  if (!u) return "";
  return u.endsWith("/") ? u : `${u}/`;
}

function fileUrl(): string {
  return `${baseUrl()}${REMOTE_FILE}`;
}

/** Basic Auth：密码里可能有中文，先转 UTF-8 字节再 Base64 */
function basicAuth(): string {
  const raw = `${davUser()}:${davPass()}`;
  const bytes = new TextEncoder().encode(raw);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `Basic ${btoa(bin)}`;
}

function authHeaders(): Record<string, string> {
  return davUser() ? { Authorization: basicAuth() } : {};
}

// ---------- 配置的读写 ----------

let configLoaded = false;

/** 启动时读一次：地址、账号、密码、上次同步时间 */
export async function loadDavConfig(): Promise<void> {
  if (configLoaded) return;
  configLoaded = true;
  const [u, user, pass, last] = await Promise.all([
    Storage.getItem(KEY_URL),
    Storage.getItem(KEY_USER),
    Storage.getItem(KEY_PASS),
    Storage.getItem(KEY_LAST),
  ]);
  davUrl.set(u ?? "");
  davUser.set(user ?? "");
  davPass.set(pass ?? "");
  if (last) lastSyncAt.set(last);
}

/** 把当前输入写进本机存储（下次启动还在） */
export async function saveDavConfig(): Promise<void> {
  await Storage.setItem(KEY_URL, davUrl().trim());
  await Storage.setItem(KEY_USER, davUser());
  await Storage.setItem(KEY_PASS, davPass());
  davDirty.set(false);
}

// ---------- 本地快照落盘 ----------

let localReady = false;
let booted = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

/** 本地快照存在哪个 WebDAV 上：换了服务器就用另一份缓存，不会串 */
interface LocalStore { url: string; snapshot: SnapshotV2 }

async function loadLocalSnapshot(): Promise<SnapshotV2 | null> {
  const url = davUrl().trim();
  if (!url) return null;
  try {
    const raw = await Storage.getItem(KEY_LOCAL);
    if (!raw) return null;
    const store = JSON.parse(raw) as LocalStore;
    if (!store || store.url !== url) return null;
    const p = store.snapshot;
    if (!p || p.version !== 2 || !Array.isArray(p.tasks)) return null;
    return p;
  } catch {
    return null;
  }
}

async function saveLocalSnapshot(s: SnapshotV2): Promise<void> {
  const url = davUrl().trim();
  if (!url) return;
  try {
    await Storage.setItem(KEY_LOCAL, JSON.stringify({ url, snapshot: s } satisfies LocalStore));
  } catch {
    // 存不下就算了：同步走的是远端，本地只是缓存
  }
}

/**
 * 启动时把本机存过的快照读回来。
 * 只有配了 WebDAV 才读：没配同步的应用本来就不落盘，这里也不去动用户本机的存储。
 */
export async function bootLocal(): Promise<void> {
  const before = snap().revision;
  const s = await loadLocalSnapshot();
  localReady = true;
  // 读回来之前用户已经改过数据，就别覆盖他刚做的改动
  if (s && snap().revision === before) snap.set(s);
}

/** 数据变了就存一次（合并写，频繁改动时不反复落盘） */
export function scheduleLocalSave(s: SnapshotV2): void {
  if (!localReady) return;
  if (!davUrl().trim()) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void saveLocalSnapshot(s);
  }, 500);
}

// ---------- 合并 ----------

export interface MergeStats { pulled: number; pushed: number }

/**
 * 两端合并：任务按 uid 归并，updatedAt 新的一方胜出（删除墓碑也是一条记录，
 * 谁更新晚谁说了算）；分类按名字归并，本地已有的名字以本地为准，远端独有的补进来。
 */
export function mergeSnapshots(local: SnapshotV2, remote: SnapshotV2 | null): { snapshot: SnapshotV2; stats: MergeStats } {
  const localUids = new Set(local.tasks.map((t) => t.uid));
  const remoteUids = new Set((remote?.tasks ?? []).map((t) => t.uid));

  const cats: Category[] = [];
  const seen = new Set<string>();
  local.categories.forEach((c) => { cats.push(c); seen.add(c.name); });
  (remote?.categories ?? []).forEach((c) => {
    if (!seen.has(c.name)) { cats.push(c); seen.add(c.name); }
  });

  const byUid = new Map<string, Task>();
  const pick = (t: Task) => {
    const cur = byUid.get(t.uid);
    if (!cur) { byUid.set(t.uid, t); return; }
    const a = Date.parse(t.updatedAt) || 0;
    const b = Date.parse(cur.updatedAt) || 0;
    if (a >= b) byUid.set(t.uid, t);
  };
  local.tasks.forEach(pick);
  (remote?.tasks ?? []).forEach(pick);

  const stats: MergeStats = {
    pulled: (remote?.tasks ?? []).filter((t) => !localUids.has(t.uid)).length,
    pushed: local.tasks.filter((t) => !remoteUids.has(t.uid)).length,
  };

  return {
    snapshot: {
      version: 2,
      revision: Math.max(local.revision, remote?.revision ?? 0) + 1,
      exportedAt: new Date().toISOString(),
      deviceId: local.deviceId,
      lastSyncAt: new Date().toISOString(),
      categories: cats,
      tasks: Array.from(byUid.values()),
    },
    stats,
  };
}

// ---------- 连接与同步 ----------

/** 测试连接：对目录发一次 PROPFIND，看服务器认不认这个地址和账号 */
export async function probeDav(): Promise<SyncOutcome> {
  const base = baseUrl();
  if (!base) return { ok: false, message: "请先填写 WebDAV 服务器地址", pulled: 0, pushed: 0 };
  const t0 = Date.now();
  try {
    const res = await fetch(base, { method: "PROPFIND", headers: { ...authHeaders(), Depth: "0" } });
    const ms = Date.now() - t0;
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: `认证失败（${res.status}）：账号或密码不对`, pulled: 0, pushed: 0 };
    }
    if (res.status === 404) {
      return { ok: false, message: "目录不存在（404）：检查服务器地址", pulled: 0, pushed: 0 };
    }
    if (res.status === 405) {
      return { ok: false, message: "服务器不接受 PROPFIND（405）：换个地址试试", pulled: 0, pushed: 0 };
    }
    if (!res.ok) {
      return { ok: false, message: `服务器返回 HTTP ${res.status}`, pulled: 0, pushed: 0 };
    }
    return { ok: true, message: `连接成功 · HTTP ${res.status} · ${ms}ms`, pulled: 0, pushed: 0 };
  } catch (e) {
    return { ok: false, message: `连接失败：${errText(e)}`, pulled: 0, pushed: 0 };
  }
}

/**
 * 完整同步：拉远端快照 → 与本地合并 → 把合并结果写回远端 → 落到本地。
 * 远端没有这个文件（404）就当空远端，第一次同步直接建一个。
 */
export async function syncNow(): Promise<SyncOutcome> {
  const base = baseUrl();
  if (!base) {
    syncState.set("error");
    syncNote.set("请先填写 WebDAV 服务器地址");
    return { ok: false, message: "请先填写 WebDAV 服务器地址", pulled: 0, pushed: 0 };
  }
  syncState.set("syncing");
  syncNote.set("正在同步…");
  try {
    await saveDavConfig();

    // 1) 拉远端
    const get = await fetch(fileUrl(), { headers: authHeaders() });
    let remote: SnapshotV2 | null = null;
    if (get.status === 404) {
      remote = null;
    } else if (!get.ok) {
      throw new Error(`拉取失败 HTTP ${get.status}`);
    } else {
      const body = await get.text();
      if (body.trim()) {
        try {
          remote = JSON.parse(body) as SnapshotV2;
        } catch {
          throw new Error("远端文件不是合法的 JSON");
        }
      }
    }

    // 2) 合并
    const { snapshot, stats } = mergeSnapshots(snap(), remote);

    // 3) 写回远端
    const put = await fetch(fileUrl(), {
      method: "PUT",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    if (!put.ok) throw new Error(`上传失败 HTTP ${put.status}`);

    // 4) 落地本地
    const stamp = new Date().toISOString();
    snapshot.lastSyncAt = stamp;
    snap.set(snapshot);
    lastSyncAt.set(stamp);
    try { await Storage.setItem(KEY_LAST, stamp); } catch { /* 记不上不影响同步 */ }
    scheduleLocalSave(snapshot);

    syncState.set("ok");
    syncNote.set(`同步完成 · 拉取 ${stats.pulled} 项 · 推送 ${stats.pushed} 项`);
    return {
      ok: true,
      message: `同步完成 · 拉取 ${stats.pulled} 项 · 推送 ${stats.pushed} 项`,
      pulled: stats.pulled,
      pushed: stats.pushed,
    };
  } catch (e) {
    const msg = errText(e);
    syncState.set("error");
    syncNote.set(`同步失败：${msg}`);
    return { ok: false, message: msg, pulled: 0, pushed: 0 };
  }
}

// ---------- 给界面读的状态 ----------

/**
 * 启动流程：读配置 → 读本地快照 → 配好了就自动同步一次，
 * 把另一台设备上的改动带回来（没配 WebDAV 就什么都不做）。
 */
export async function boot(): Promise<void> {
  if (booted) return;
  booted = true;
  await loadDavConfig();
  await bootLocal();
  if (syncOn() && davUrl().trim()) {
    void syncNow();
  }
}

/** 上次同步时间的说法：刚刚 / N 分钟前 / N 小时前 / 昨天 / M月D日 */
export function lastSyncText(): string {
  const at = lastSyncAt();
  if (!at) return "还没有同步过";
  const t = Date.parse(at);
  if (!t) return "还没有同步过";
  const diff = Date.now() - t;
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  const d = new Date(t);
  if (diff < 172_800_000) return "昨天";
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 顶栏那一行的状态文字 */
export function syncStatusText(): string {
  const s = syncState();
  if (s === "syncing") return "同步中…";
  if (s === "error") return "同步失败";
  if (s === "ok") return `已同步 · ${lastSyncText()}`;
  return lastSyncAt() ? `已同步 · ${lastSyncText()}` : "未同步";
}
