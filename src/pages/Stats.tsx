// 统计页：区间切换、热力图、分类占比（环形图）、完成趋势（折线图）
import { computed, Scroll, signal, Text, View } from "nsh";
import { platform } from "nsh";
import { Cell, Plot, PlotAxis } from "nsh/base/plot";
import { DonutChart, LineChart } from "../charts";
import {
  categoryColorValue, categoryCounts, liveTasks, periodCells, periodLabel,
  statsRange, todayKey, tok, trendSeries, type Bucket, type HeatCell, yearHeatmapCells,
} from "../model";
import { alphaColor, Card, CONTENT_DESKTOP, CONTENT_PHONE, isWide, Segmented } from "../ui";

// 同一枚主色，只改不透明度：0 级是很淡的底色（没有完成也保留方块），往逐级加深
const GREEN_STEPS = [0.11, 0.30, 0.50, 0.72, 1];
const FUTURE_OPACITY = 0.05; // 周期外 / 尚未到来的日子：比空格更淡，但仍有方块
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

function levelOf(count: number, max: number): number {
  if (count <= 0) return 0;
  const r = count / Math.max(1, max);
  return Math.min(4, Math.max(1, Math.ceil(r * 4)));
}

function Legend() {
  return (
    <View class="flex-row items-center gap-1.5 pt-1">
      <Text class="text-[10px] text-muted-foreground">少</Text>
      {[FUTURE_OPACITY, ...GREEN_STEPS].map((o, i) => (
        <View class="rounded-[3px]" style={{ width: 11, height: 11, backgroundColor: tok("primary"), opacity: o }} />
      ))}
      <Text class="text-[10px] text-muted-foreground">多</Text>
    </View>
  );
}

// ---------- 热力图：当周 / 当月 / 当年共用同一套画法 ----------
// 三种区间都是官方 Plot + Cell：格子在原生侧一次画完，悬停提示是 Plot 自带的那一个浮层，
// 划过去的那圈白色描边（hoverCellClass）、色阶、图例、提示文案全都一致。
// 区别只在数据怎么摆：
//   当周 / 当月 —— 列是星期（日→六），行是周，格子大、整体居中；
//   当年       —— 列是周（约 53 列），行是星期（7 行），格子小、铺满卡片宽度。

/** 一格在色阶上的档位：0 没有完成，1~4 越多越深，f 是还没到的日子 */
type Level = "0" | "1" | "2" | "3" | "4" | "f";
const LEVELS: Level[] = ["0", "1", "2", "3", "4", "f"];

interface GridRow {
  x: string;   // 列（band 分类）
  y: string;   // 行（band 分类）
  lvl: Level;  // 色阶档位
  key: string; // 日期键
  day: number; // 星期几（0 = 周日）
  count: number;
}

interface AxisPlan {
  ticks: number[];
  labels: Record<string, string>;
}

interface HeatPlan {
  rows: GridRow[];
  cols: number;        // 列数
  rowCount: number;    // 行数
  xDomain: string[];
  yDomain: string[];
  xAxis: AxisPlan;     // 顶部轴（列的标签）
  yAxis: AxisPlan | null; // 左侧轴（行的标签），没有就是 null
  maxWidth?: number;   // 不铺满卡片宽度时限制一下（格子大，保持原来的大小）
  padInner: number;    // 格子之间的留白比例（格子大就留得少）
  radius: number;      // 圆角：格子大就圆一点
  hoverClass: string;  // 悬停时那圈描边
  label: string;       // 无障碍标签
}

/** 色阶：同一枚主色的 5 档 + 一档给还没到的日子（和图例一一对应） */
function heatPalette(): string[] {
  const base = tok("primary");
  return [...GREEN_STEPS.map((o) => alphaColor(base, o)), alphaColor(base, FUTURE_OPACITY)];
}

function toRows(cells: HeatCell[], max: number, swap: boolean): GridRow[] {
  return cells.map((c) => ({
    x: String(swap ? c.day : c.week),
    y: String(swap ? c.week : c.day),
    lvl: (c.future ? "f" : String(levelOf(c.count, max))) as Level,
    key: c.key,
    day: c.day,
    count: c.count,
  }));
}

/** 当周 / 当月：列 = 星期，行 = 周 */
function periodPlan(range: "week" | "month"): HeatPlan {
  const cells = periodCells(range);
  const max = Math.max(1, ...cells.map((c) => c.count));
  const rowCount = cells.reduce((m, c) => Math.max(m, c.week + 1), 1);
  const labels: Record<string, string> = {};
  WEEKDAYS.forEach((d, i) => { labels[String(i)] = d; });
  return {
    rows: toRows(cells, max, true),
    cols: 7,
    rowCount,
    xDomain: WEEKDAYS.map((_, i) => String(i)),
    yDomain: Array.from({ length: rowCount }, (_, i) => String(i)),
    xAxis: { ticks: [0, 1, 2, 3, 4, 5, 6], labels },
    yAxis: null,
    // 382 = 7 × 54.6：格子 46 见方、间距 6.3，和原来那一版一样
    maxWidth: 382,
    padInner: 0.12,
    radius: 8,
    hoverClass: "rounded-[8px] outline-2 outline-offset-1 outline-foreground",
    label: range === "week" ? "当周每日完成热力图" : "当月每日完成热力图",
  };
}

/** 当年：列 = 周，行 = 星期，GitHub 贡献图的样子 */
function yearPlan(): HeatPlan {
  const cells = yearHeatmapCells();
  const max = Math.max(1, ...cells.map((c) => c.count));
  const weeks = cells.reduce((m, c) => Math.max(m, c.week + 1), 1);
  // 每个月落在哪一列：这一周里属于该月的第一天所在的那一列
  // 只看本年的日子：第一周里可能带着上一年 12 月的几天，那几天不算 12 月的起点
  const year = new Date().getFullYear();
  const monthAt = new Map<number, number>();
  cells.forEach((c) => {
    if (!c.key || !c.key.startsWith(String(year))) return;
    const m = Number(c.key.slice(5, 7));
    if (!monthAt.has(m)) monthAt.set(m, c.week);
  });
  const entries = Array.from(monthAt.entries()).sort((a, b) => a[1] - b[1]);
  const monthLabels: Record<string, string> = {};
  entries.forEach(([m, w]) => { monthLabels[String(w)] = `${m}月`; });
  const weekdayLabels: Record<string, string> = {};
  [1, 3, 5].forEach((i) => { weekdayLabels[String(i)] = WEEKDAYS[i]; });
  return {
    rows: toRows(cells, max, false),
    cols: weeks,
    rowCount: 7,
    xDomain: Array.from({ length: weeks }, (_, i) => String(i)),
    yDomain: WEEKDAYS.map((_, i) => String(i)),
    xAxis: { ticks: entries.map((e) => e[1]), labels: monthLabels },
    yAxis: { ticks: [1, 3, 5], labels: weekdayLabels },
    padInner: 0.25,
    radius: 2,
    hoverClass: "rounded-[2px] outline-2 outline-offset-1 outline-foreground",
    label: "当年每日完成热力图",
  };
}

/** 提示文案：三种区间一个说法 —— 日期 + 星期 + 完成数 */
function tipFor(row: GridRow): string {
  if (!row.key) return "";
  const p = row.key.split("-");
  const md = `${Number(p[1])}月${Number(p[2])}日 周${WEEKDAYS[row.day % 7]}`;
  if (row.lvl === "f") {
    return row.key > todayKey() ? `${md} · 还没到` : `${md} · 不在本期`;
  }
  return `${md} · 完成 ${row.count} 项`;
}

function HeatGrid(props: { range: () => "week" | "month" | "year" }) {
  // 派生数据算一次就存住：换区间、换数据都不重算
  const plan = computed(() => {
    const r = props.range();
    return r === "year" ? yearPlan() : periodPlan(r);
  });
  const hovered = signal<number | null>(null);
  const tipText = () => {
    const i = hovered();
    if (i === null) return "";
    const r = plan().rows[i];
    return r ? tipFor(r) : "";
  };
  // 左轴（行标签）只有当年视图才有，取的时候判一下空
  const yTicks = () => plan().yAxis?.ticks ?? [];
  const yLabel = (v: number) => plan().yAxis?.labels[String(Math.round(Number(v)))] ?? "";
  return (
    <View class="gap-2 w-full">
      {/* 上下左右各留一条空白：上边放列的标签、左边放行的标签，
          坐标轴的标签就画在这些留白里（和 d3 的 margin 一个道理） */}
      <View class="w-full items-center">
        <View class="w-full" style={plan().maxWidth ? { maxWidth: plan().maxWidth } : {}}>
          <View
            class="w-full"
            style={{ paddingLeft: plan().yAxis ? 22 : 0, paddingTop: 22 }}
          >
            <Plot
              data={plan().rows}
              xScale={{ type: "band", domain: plan().xDomain, paddingInner: plan().padInner, paddingOuter: plan().padInner / 2 }}
              yScale={{ type: "band", domain: plan().yDomain, paddingInner: plan().padInner, paddingOuter: plan().padInner / 2 }}
              colorScale={{ type: "ordinal", domain: LEVELS as string[], range: heatPalette() }}
              class="w-full"
              style={{ width: "100%", aspectRatio: plan().cols / plan().rowCount }}
              accessibilityLabel={plan().label}
              onHoverChange={({ index }) => hovered.set(index)}
              tooltipPlacement="pointer"
              tooltipOffset={8}
              tooltipContent={
                <View class="rounded-lg border border-border bg-popover px-2.5 py-1 shadow-lg">
                  <Text class="text-[11px] text-popover-foreground">{tipText()}</Text>
                </View>
              }
            >
              <Cell
                x="x"
                y="y"
                color="lvl"
                cornerRadii={plan().radius}
                hoverCellClass={plan().hoverClass}
              />
              {/* 上边是列的标签（星期几 / 月份），左边是行的标签（星期几） */}
              <PlotAxis
                placement="top"
                tickValues={plan().xAxis.ticks}
                format={(v) => plan().xAxis.labels[String(Math.round(Number(v)))] ?? ""}
                labelClass="pb-1.5 text-[9px] text-muted-foreground"
              />
              <If when={plan().yAxis !== null}>
                <PlotAxis
                  placement="left"
                  tickValues={yTicks()}
                  format={(v) => yLabel(v)}
                  labelClass="pr-1.5 text-[9px] text-muted-foreground"
                />
              </If>
            </Plot>
          </View>
        </View>
      </View>
      <Legend />
    </View>
  );
}

// ---------- 分类占比（环形图） ----------
function CategoryDonut() {
  const slices = () => categoryCounts(statsRange()).map((c) => ({
    label: c.name,
    value: c.count,
    color: categoryColorValue(c.name),
  }));
  const total = () => slices().reduce((s, c) => s + c.value, 0);
  return (
    <View class="gap-3">
      <DonutChart data={slices} />
      <Text class="text-[11px] text-muted-foreground text-center">
        {`${periodLabel(statsRange())}完成 ${total()} 项`}
      </Text>
    </View>
  );
}

// ---------- 完成趋势（折线图） ----------
function Trend() {
  const series = () => trendSeries(statsRange());
  const points = () => series().map((b: Bucket) => ({ label: b.label, value: b.count }));
  const total = () => series().reduce((s, b) => s + b.count, 0);
  return (
    <View class="gap-2">
      <LineChart data={points} />
      <View class="flex-row items-center justify-between">
        <Text class="text-[11px] text-muted-foreground">{`${periodLabel(statsRange())}共完成 ${total()} 项`}</Text>
        <Text class="text-[11px] text-muted-foreground">划过曲线看当天数值</Text>
      </View>
    </View>
  );
}

export function StatsPage() {
  return (
    <Scroll class="flex-1">
      <View class={`${platform.desktop === false ? CONTENT_PHONE : CONTENT_DESKTOP} py-5 gap-4`}>
        <Segmented
          value={statsRange()}
          onChange={(v) => statsRange.set(v)}
          options={[{ key: "week", label: "当周" }, { key: "month", label: "当月" }, { key: "year", label: "当年" }]}
        />
        {/* 宽屏并排、窄屏堆叠：官方 horizontalSizeClass（≥600pt 为 regular）是响应式的。
            两列都做 flex-col + 卡片 flex-1，让并排卡片等高对齐。 */}
        <View class={isWide() ? "flex-row gap-4 items-stretch" : "gap-4"}>
          <View class={isWide() ? "flex-1 min-w-0 flex-col" : ""}>
            <Card class="flex-1" title="完成热力图">
              {/* 三种区间共用一个组件：数据怎么摆不同，画法、光圈、提示全都一样。
                  当周 / 当月格子少，在卡片里居中；当年铺满宽度，从上往下排。 */}
              <View class={statsRange() === "year" ? "w-full" : "w-full flex-1 justify-center"}>
                <HeatGrid range={() => statsRange()} />
              </View>
            </Card>
          </View>
          <View class={isWide() ? "flex-1 min-w-0 flex-col" : ""}>
            <Card class="flex-1" title="分类占比"><CategoryDonut /></Card>
          </View>
        </View>
        <Card title="完成趋势"><Trend /></Card>
        <View class="flex-row items-center gap-2">
          <Text class="text-[11px] text-muted-foreground">
            {`当前共 ${liveTasks().length} 项，其中未完成 ${liveTasks().filter((t) => !t.done).length} 项`}
          </Text>
        </View>
      </View>
    </Scroll>
  );
}
