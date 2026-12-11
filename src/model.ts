// doit 数据契约 v2（camelCase，与 doit-gpui / SnapshotV2 对齐）
import { colorScheme, setColorScheme, signal } from "nsh";

export type Priority = "none" | "low" | "normal" | "high" | "urgent";
export type Page = "today" | "stats" | "calendar" | "settings";

export interface Category {
  name: string;
  color: string;   // 主题 token 名，如 "chart-1"
  sortOrder: number;
  deletedAt?: string | null;
}

export interface Task {
  uid: string;
  parentUid: string | null;
  title: string;
  category: string;
  priority: Priority;
  done: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  sortOrder: number;
  collapsed?: boolean;
}

export interface SnapshotV2 {
  version: 2;
  revision: number;
  exportedAt: string;
  deviceId: string;
  lastSyncAt: string | null;
  categories: Category[];
  tasks: Task[];
}

export const PRIORITIES: { key: Priority; label: string; token: string }[] = [
  { key: "none", label: "不设", token: "muted-foreground" },
  { key: "low", label: "低", token: "chart-1" },
  { key: "normal", label: "普通", token: "chart-2" },
  { key: "high", label: "高", token: "chart-3" },
  { key: "urgent", label: "紧急", token: "destructive" },
];

export const PALETTE = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "primary", "destructive", "muted-foreground"];

// ---------- 内置色板：分类颜色只从这几色里挑，不做自定义取色 ----------
// 按明暗从浅到深排列（暖橙 → 草绿 → 紫罗兰 → 天空蓝 → 薄荷绿 → 青蓝 → 岩灰 → 珊瑚红），
// 色板因此本身就是一条由浅入深的梯度，找颜色时不用逐个辨认
export const CATEGORY_PALETTE: { name: string; value: string }[] = [
  { name: "暖橙", value: "#F2A65A" },
  { name: "草绿", value: "#7BC96F" },
  { name: "紫罗兰", value: "#A78BFA" },
  { name: "天空蓝", value: "#5AA9E6" },
  { name: "薄荷绿", value: "#3FBB9C" },
  { name: "青蓝", value: "#22B8CF" },
  { name: "岩灰", value: "#8A94A6" },
  { name: "珊瑚红", value: "#E5695B" },
];

/** 按色名取色值：种子数据与默认值都走这里，色板重排不会改掉已有分类的颜色 */
export function paletteValue(name: string): string {
  return CATEGORY_PALETTE.find((c) => c.name === name)?.value ?? CATEGORY_PALETTE[0].value;
}

const now = () => new Date().toISOString();
let uidSeq = 0;
export const nextUid = () => `t${Date.now().toString(36)}${(uidSeq++).toString(36)}`;

/** 本地日期键 YYYY-MM-DD */
export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function todayKey(): string { return dateKey(new Date()); }

/** 今天的日期标签：11月29日 周日 */
export function todayLabel(): string {
  const d = new Date();
  const wd = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
  return `${d.getMonth() + 1}月${d.getDate()}日 周${wd}`;
}

function task(title: string, category: string, priority: Priority, done: boolean, parentUid: string | null = null, sortOrder = 0): Task {
  const t = now();
  return {
    uid: nextUid(), parentUid, title, category, priority, done,
    completedAt: done ? t : null, createdAt: t, updatedAt: t, sortOrder, collapsed: false,
  };
}

// 与 doit-gpui 种子数据同构：4 分类、多级子任务
export function seedSnapshot(): SnapshotV2 {
  const cats: Category[] = [
    { name: "工作", color: paletteValue("薄荷绿"), sortOrder: 0 },
    { name: "生活", color: paletteValue("天空蓝"), sortOrder: 1 },
    { name: "学习", color: paletteValue("紫罗兰"), sortOrder: 2 },
    { name: "采购", color: paletteValue("暖橙"), sortOrder: 3 },
  ];
  const tasks: Task[] = [];
  const add = (t: Task, children: Task[] = []) => {
    tasks.push(t);
    children.forEach((c) => { c.parentUid = t.uid; tasks.push(c); });
    return t;
  };
  add(task("收集各部门数据", "工作", "normal", false), [
    task("列出核心要点", "工作", "normal", false),
    task("起草段落", "工作", "normal", false),
  ]);
  add(task("撰写执行摘要", "工作", "high", false));
  add(task("制作汇报 PPT", "工作", "normal", false));
  add(task("预约周末体检", "生活", "low", true));
  add(task("给妈妈回电话", "生活", "normal", false));
  add(task("读完《设计心理学》第三章", "学习", "normal", false), [
    task("整理读书笔记", "学习", "normal", false),
    task("写一段摘要", "学习", "normal", false),
    task("查一个案例", "学习", "normal", false),
  ]);
  add(task("买咖啡豆和牛奶", "采购", "low", false));
  tasks.push(...seedHistory(cats.map((c) => c.name)));
  return {
    version: 2, revision: 1, exportedAt: now(), deviceId: "nsh-tsx", lastSyncAt: null,
    categories: cats, tasks,
  };
}

// ---------- 历史完成记录：让统计页的热力图 / 环形图 / 折线图有真实数据 ----------
const HISTORY_TITLES: Record<string, string[]> = {
  "工作": ["写周报", "整理需求文档", "代码评审", "客户会议", "更新项目排期"],
  "生活": ["买菜做饭", "健身 30 分钟", "收拾房间", "给家里打电话", "整理相册"],
  "学习": ["读书 30 页", "看一节课程", "刷 10 道题", "整理读书笔记", "写一段摘要"],
  "采购": ["买咖啡豆", "补充日用品", "买牛奶鸡蛋", "买一本新书", "换灯泡"],
};

/** 固定种子的线性同余，保证每次启动的统计数据一致 */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function seedHistory(catNames: string[]): Task[] {
  const rand = lcg(20261129);
  const out: Task[] = [];
  const today = new Date();
  for (let d = 0; d < 168; d++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - d);
    const count = Math.floor(rand() * 3.6);
    for (let i = 0; i < count; i++) {
      const cat = catNames[Math.floor(rand() * catNames.length)];
      const titles = HISTORY_TITLES[cat] ?? ["完成一件事"];
      const title = titles[Math.floor(rand() * titles.length)];
      const prio = PRIORITIES[1 + Math.floor(rand() * 4)].key;
      const t = task(title, cat, prio, true);
      const hh = String(8 + Math.floor(rand() * 11)).padStart(2, "0");
      const mm = String(Math.floor(rand() * 60)).padStart(2, "0");
      const stamp = `${dateKey(day)}T${hh}:${mm}:00`;
      t.completedAt = stamp;
      t.createdAt = stamp;
      t.updatedAt = stamp;
      out.push(t);
    }
  }
  return out;
}

// ---------- 全局响应式状态（signal：组件只读一次，读取处自动跟随） ----------
const initial = seedSnapshot();
export const snap = signal<SnapshotV2>(initial);
export const page = signal<"today" | "stats" | "calendar" | "settings">("today");
export const filter = signal<string>("all");
export const urgentFirst = signal(false);
export const syncOn = signal(true);
export const themeMode = signal<"light" | "dark">(colorScheme());

/** 外观切换：官方 API setColorScheme 让整个应用（含原生控件）跟着换色 */
export function setThemeMode(m: "light" | "dark") {
  themeMode.set(m);
  setColorScheme(m);
}
export const progressColor = signal("chart-1");
export const selectedDay = signal<number>(14);
export const statsRange = signal<"week" | "month" | "year">("month");
export const fabOrbit = signal(false);
export const sheetNew = signal(false);
export const toastMessage = signal<string | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | null = null;
export function toast(msg: string) {
  toastMessage.set(msg);
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastMessage.set(null), 2400);
}

// ---------- 任务树操作 ----------
export function liveTasks(): Task[] { return snap().tasks.filter((t) => !t.deletedAt); }
export function taskByUid(uid: string): Task | undefined { return snap().tasks.find((t) => t.uid === uid); }
export function childrenOf(uid: string | null): Task[] {
  return liveTasks().filter((t) => t.parentUid === uid).sort((a, b) => a.sortOrder - b.sortOrder);
}
export function isRoot(t: Task) { return t.parentUid === null; }

/** 今日页只放「今天该做的」：未完成的，以及今天刚完成的 */
export function isTodayTask(t: Task): boolean {
  if (!t.done) return true;
  if (!t.completedAt) return false;
  return dateKey(new Date(t.completedAt)) === todayKey();
}

export function progress(t: Task): { done: number; total: number; pct: number } {
  const kids = childrenOf(t.uid);
  // 叶子任务：未完成也要计入总数，否则整体进度会虚高
  if (!kids.length) return { done: t.done ? 1 : 0, total: 1, pct: t.done ? 100 : 0 };
  const done = kids.reduce((sum, k) => sum + progress(k).done, 0);
  const total = kids.reduce((sum, k) => sum + progress(k).total, 0);
  return { done, total, pct: total ? Math.round(done / total * 100) : 0 };
}

export function overallProgress(): { done: number; total: number; pct: number } {
  const roots = liveTasks().filter(isRoot);
  const done = roots.reduce((sum, t) => sum + progress(t).done, 0);
  const total = roots.reduce((sum, t) => sum + progress(t).total, 0);
  return { done, total, pct: total ? Math.round(done / total * 100) : 0 };
}

/** 今日进度：只算今天该做的那些 */
export function todayProgress(): { done: number; total: number; pct: number } {
  const roots = liveTasks().filter((t) => isRoot(t) && isTodayTask(t));
  const done = roots.reduce((sum, t) => sum + progress(t).done, 0);
  const total = roots.reduce((sum, t) => sum + progress(t).total, 0);
  return { done, total, pct: total ? Math.round(done / total * 100) : 0 };
}

export function updateTask(uid: string, patch: Partial<Task>) {
  const s = snap();
  s.tasks = s.tasks.map((t) => t.uid === uid ? { ...t, ...patch, updatedAt: now() } : t);
  s.revision += 1;
  snap.set({ ...s });
}

// 父任务完成态由子任务自下而上推导
function recalcUp(uid: string | null, s: SnapshotV2) {
  if (!uid) return;
  const parent = s.tasks.find((t) => t.uid === uid);
  if (!parent) return;
  const kids = s.tasks.filter((t) => t.parentUid === uid && !t.deletedAt);
  if (kids.length) {
    const done = kids.every((k) => k.done);
    parent.done = done;
    parent.completedAt = done ? now() : null;
  }
  recalcUp(parent.parentUid, s);
}

export function toggleTask(uid: string) {
  const s = snap();
  const t = s.tasks.find((x) => x.uid === uid);
  if (!t) return;
  const kids = s.tasks.filter((x) => x.parentUid === uid && !x.deletedAt);
  if (kids.length) { toast("含子任务，请勾选子项完成"); return; }  // 父任务勾选圈只读
  t.done = !t.done;
  t.completedAt = t.done ? now() : null;
  t.updatedAt = now();
  recalcUp(t.parentUid, s);
  s.revision += 1;
  snap.set({ ...s });
  toast(t.done ? `已完成：「${t.title}」` : `已恢复：「${t.title}」`);
}

export function toggleCollapse(uid: string) {
  const s = snap();
  const t = s.tasks.find((x) => x.uid === uid);
  if (!t) return;
  t.collapsed = !t.collapsed;
  snap.set({ ...s });
}

export function addTask(title: string, category: string, priority: Priority, parentUid: string | null = null) {
  if (!title.trim()) return;
  const s = snap();
  const t = task(title.trim(), category, priority, false, parentUid, -1);
  s.tasks.push(t);
  s.revision += 1;
  snap.set({ ...s });
  toast(`已添加：「${title.trim()}」`);
}

export function addCategory(name: string, color: string) {
  if (!name.trim()) return;
  const s = snap();
  s.categories.push({ name: name.trim(), color, sortOrder: s.categories.length });
  s.revision += 1;
  snap.set({ ...s });
  toast(`已添加分类：${name.trim()}`);
}

/** 分类的原始色值：主题 token 名（"chart-1"）或 CSS 颜色（"#3FBB9C"） */
export function categoryColor(name: string): string {
  return snap().categories.find((c) => c.name === name)?.color ?? "muted-foreground";
}

const CSS_COLOR = /^(#|rgb|rgba|hsl|hsla|hsb|oklch|oklab|lab|lch|hwb|color)/i;

/** 把分类色解析成可直接使用的 CSS 颜色：token 名走 token()，CSS 颜色原样返回 */
export function categoryColorValue(name: string): string {
  const c = categoryColor(name);
  return CSS_COLOR.test(c) ? c : tok(c);
}

/** 改分类颜色（token 名或 CSS 颜色都行） */
export function setCategoryColor(name: string, color: string) {
  const s = snap();
  s.categories = s.categories.map((c) => (c.name === name ? { ...c, color } : c));
  s.revision += 1;
  snap.set({ ...s });
}

/** 改分类名：分类下的任务一起改 */
export function renameCategory(oldName: string, newName: string) {
  const next = newName.trim();
  if (!next || next === oldName) return;
  const s = snap();
  s.categories = s.categories.map((c) => (c.name === oldName ? { ...c, name: next } : c));
  s.tasks = s.tasks.map((t) => (t.category === oldName ? { ...t, category: next } : t));
  s.revision += 1;
  snap.set({ ...s });
}

/** 删除任务：子任务一并墓碑化（墓碑级联删除） */
export function removeTask(uid: string) {
  const s = snap();
  const ids = new Set<string>([uid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of s.tasks) {
      if (t.parentUid && ids.has(t.parentUid) && !ids.has(t.uid)) { ids.add(t.uid); grew = true; }
    }
  }
  const ts = now();
  s.tasks = s.tasks.map((t) => (ids.has(t.uid) ? { ...t, deletedAt: ts, updatedAt: ts } : t));
  s.revision += 1;
  snap.set({ ...s });
  toast(ids.size > 1 ? `已删除 ${ids.size} 项` : "已删除");
}

// ---------- 统计：按区间的完成情况 ----------
export interface Bucket { key: string; label: string; count: number; }

/** 完成日期 → 次数 */
function completionIndex(): Map<string, number> {
  const map = new Map<string, number>();
  liveTasks().forEach((t) => {
    if (!t.done || !t.completedAt) return;
    const k = dateKey(new Date(t.completedAt));
    map.set(k, (map.get(k) ?? 0) + 1);
  });
  return map;
}

/** 最近 N 天（今天在最后）的每日完成数 */
export function dailyCounts(days: number): Bucket[] {
  const map = completionIndex();
  const today = new Date();
  const out: Bucket[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = dateKey(d);
    out.push({ key, label: `${d.getMonth() + 1}/${d.getDate()}`, count: map.get(key) ?? 0 });
  }
  return out;
}

export type StatsRange = "week" | "month" | "year";

/** 自然周期的起止（含首尾）：当周从周日算起、当月从 1 号算起、当年从 1 月 1 日算起 */
export function periodBounds(range: StatsRange): { start: Date; end: Date; days: number } {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  if (range === "week") {
    const start = new Date(t);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return { start, end, days: 7 };
  }
  if (range === "month") {
    const start = new Date(t.getFullYear(), t.getMonth(), 1);
    const end = new Date(t.getFullYear(), t.getMonth() + 1, 0);
    return { start, end, days: end.getDate() };
  }
  const start = new Date(t.getFullYear(), 0, 1);
  const end = new Date(t.getFullYear(), 11, 31);
  return { start, end, days: Math.round((end.getTime() - start.getTime()) / 86400000) + 1 };
}

/** 统计区间的中文叫法 */
export function periodLabel(range: StatsRange): string {
  return range === "week" ? "本周" : range === "month" ? "本月" : "今年";
}

/** 区间内各分类的完成数（从多到少） */
export function categoryCounts(range: StatsRange): { name: string; count: number }[] {
  const { start, end } = periodBounds(range);
  const to = new Date(end);
  to.setHours(23, 59, 59, 999);
  const m = new Map<string, number>();
  liveTasks().forEach((t) => {
    if (!t.done || !t.completedAt) return;
    const d = new Date(t.completedAt);
    if (d < start || d > to) return;
    m.set(t.category, (m.get(t.category) ?? 0) + 1);
  });
  return Array.from(m.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

/** 趋势序列：当周/当月按天（自然周期），当年按本年 12 个月 */
export function trendSeries(range: StatsRange): Bucket[] {
  const map = completionIndex();
  const { start, end } = periodBounds(range);
  if (range !== "year") {
    const out: Bucket[] = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = dateKey(d);
      out.push({ key, label: `${d.getMonth() + 1}/${d.getDate()}`, count: map.get(key) ?? 0 });
    }
    return out;
  }
  const y = new Date().getFullYear();
  const out: Bucket[] = [];
  for (let month = 0; month < 12; month++) {
    let count = 0;
    for (let day = 1; day <= new Date(y, month + 1, 0).getDate(); day++) {
      count += map.get(dateKey(new Date(y, month, day))) ?? 0;
    }
    out.push({ key: `${y}-${String(month + 1).padStart(2, "0")}`, label: `${month + 1}月`, count });
  }
  return out;
}

/** 热力图单元格（视觉回归用例仍按周数取数）：weeks 周 × 7 天（周日 → 周六），最后一周是本周 */
export function heatmapCells(weeks: number): { key: string; count: number; future: boolean }[] {
  const map = completionIndex();
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const weekStart = new Date(start);
  weekStart.setDate(weekStart.getDate() - start.getDay());
  const first = new Date(weekStart);
  first.setDate(first.getDate() - (weeks - 1) * 7);
  const out: { key: string; count: number; future: boolean }[] = [];
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = new Date(first);
      day.setDate(first.getDate() + w * 7 + d);
      const key = dateKey(day);
      out.push({ key, count: map.get(key) ?? 0, future: day.getTime() > start.getTime() });
    }
  }
  return out;
}

/** 自然周期的热力格子，按行分组（一行一周，7 列 = 周日 → 周六）。周期外的日子 future 为真、淡显 */
export function periodHeatmap(range: StatsRange): { key: string; count: number; future: boolean }[][] {
  const map = completionIndex();
  const { start, end } = periodBounds(range);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const first = new Date(start);
  first.setDate(first.getDate() - first.getDay()); // 回到所在周的周日
  const rows: { key: string; count: number; future: boolean }[][] = [];
  for (let d = new Date(first); d <= end; d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 0) rows.push([]);
    const inRange = d >= start && d <= end;
    const key = dateKey(d);
    rows[rows.length - 1].push({
      key,
      count: inRange ? (map.get(key) ?? 0) : 0,
      future: !inRange || d > today,
    });
  }
  // 末行补齐到 7 格，保证每行等宽
  const last = rows[rows.length - 1];
  while (last.length < 7) last.push({ key: "", count: 0, future: true });
  return rows;
}

/** 区间对应的天数 */
export function rangeDays(range: StatsRange): number {
  return periodBounds(range).days;
}

/** 当年热力图的一格：week 是第几周（列），day 是星期几（行，0 = 周日） */
export interface YearCell {
  week: number;
  day: number;
  key: string;     // 日期键 YYYY-MM-DD
  count: number;   // 当天完成数
  future: boolean; // 周期外 / 还没到的日子
}

/**
 * 当年热力图：7 行（星期）× N 列（周）的扁平格子。
 * 列从「1 月 1 日所在的那一周的周日」开始，所以第一列可能带上一年的几天，
 * 最后一列可能不满 —— 两头都算 future，格子画得淡一些。
 */
export function yearHeatmapCells(): YearCell[] {
  const map = completionIndex();
  const { start, end } = periodBounds("year");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const first = new Date(start);
  first.setDate(first.getDate() - first.getDay()); // 回到所在周的周日
  const days = Math.round((end.getTime() - first.getTime()) / 86400000) + 1;
  const weeks = Math.ceil(days / 7);
  const out: YearCell[] = [];
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = new Date(first);
      day.setDate(first.getDate() + w * 7 + d);
      const inRange = day >= start && day <= end;
      const key = dateKey(day);
      out.push({
        week: w,
        day: d,
        key,
        count: inRange ? (map.get(key) ?? 0) : 0,
        future: !inRange || day > today,
      });
    }
  }
  return out;
}

/** 有完成记录的日期集合（月历打点用） */
export function completedDates(): Set<string> {
  const s = new Set<string>();
  liveTasks().forEach((t) => { if (t.done && t.completedAt) s.add(dateKey(new Date(t.completedAt))); });
  return s;
}

// ---------- 任务的直接操作（右键菜单用） ----------
export function setTaskPriority(uid: string, p: Priority) {
  updateTask(uid, { priority: p });
  const label = PRIORITIES.find((x) => x.key === p)?.label ?? "";
  toast(`优先级已设为「${label}」`);
}

/** 改分类：子任务跟着一起走（父子同分类） */
export function setTaskCategory(uid: string, category: string) {
  const s = snap();
  const ids = new Set<string>([uid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of s.tasks) {
      if (t.parentUid && ids.has(t.parentUid) && !ids.has(t.uid)) { ids.add(t.uid); grew = true; }
    }
  }
  s.tasks = s.tasks.map((t) => (ids.has(t.uid) ? { ...t, category, updatedAt: now() } : t));
  s.revision += 1;
  snap.set({ ...s });
  toast(`已移到「${category}」`);
}

/** 编辑任务：标题、分类、优先级 */
export function editTask(uid: string, title: string, category: string, priority: Priority) {
  const s = snap();
  const ids = new Set<string>([uid]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of s.tasks) {
      if (t.parentUid && ids.has(t.parentUid) && !ids.has(t.uid)) { ids.add(t.uid); grew = true; }
    }
  }
  const next = title.trim();
  s.tasks = s.tasks.map((t) => (
    ids.has(t.uid)
      ? { ...t, title: t.uid === uid ? next : t.title, category, priority: t.uid === uid ? priority : t.priority, updatedAt: now() }
      : t
  ));
  s.revision += 1;
  snap.set({ ...s });
  toast("已保存修改");
}

// ---------- 主题令牌读取（nsh/token 是响应式的，随外观变化） ----------
import { token } from "nsh";
export function tok(name: string): string {
  return token(name as keyof import("nsh").Tokens) as string;
}
