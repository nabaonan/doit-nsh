// 统计页：区间切换、热力图、分类占比（环形图）、完成趋势（折线图）
import { computed, Scroll, signal, Text, View } from "nsh";
import { platform } from "nsh";
import { Tooltip } from "nsh/base";
import { Cell, Plot, PlotAxis } from "nsh/base/plot";
import { DonutChart, LineChart } from "../charts";
import {
  categoryColorValue, categoryCounts, liveTasks, periodHeatmap, periodLabel,
  statsRange, tok, trendSeries, type Bucket, yearHeatmapCells,
} from "../model";
import { alphaColor, Card, CONTENT_DESKTOP, CONTENT_PHONE, isWide, Segmented } from "../ui";

const TIP = "rounded-lg border border-border bg-popover px-2.5 py-1 shadow-lg transition-opacity";
// 同一枚主色，只改不透明度：0 级是很淡的底色（没有完成也保留方块），往逐级加深
const GREEN_STEPS = [0.11, 0.30, 0.50, 0.72, 1];
const FUTURE_OPACITY = 0.05; // 周期外 / 尚未到来的日子：比空格更淡，但仍有方块
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

interface HeatCell { key: string; count: number; future: boolean }

function levelOf(count: number, max: number): number {
  if (count <= 0) return 0;
  const r = count / Math.max(1, max);
  return Math.min(4, Math.max(1, Math.ceil(r * 4)));
}

// 所有格子都渲染：无完成 / 未来的日子用淡色方块，悬停提示与环形图一致
function HeatCellView(props: { cell: () => HeatCell; max: () => number; size?: number; radius: number }) {
  const c = () => props.cell();
  const lv = () => levelOf(c().count, props.max());
  const label = () => {
    const p = c().key.split("-");
    return `${Number(p[1])}月${Number(p[2])}日`;
  };
  const opacity = () => (c().future ? FUTURE_OPACITY : GREEN_STEPS[lv()]);
  return (
    <View
      accessibilityLabel={`${c().key} 完成 ${c().count} 项`}
      style={{
        width: props.size, height: props.size,
        borderRadius: props.radius,
        backgroundColor: tok("primary"), opacity: opacity(),
      }}
      tooltip={
        <Tooltip placement="top" offset={6} delay={200} class={TIP}>
          <Text class="text-[11px] text-popover-foreground">
            {`${label()} · 完成 ${c().count} 项`}
          </Text>
        </Tooltip>
      }
    />
  );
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

// ---------- 当周 / 当月：横轴星期（日→六），纵轴周；格子为正方形，边长受卡片高度限制 ----------
const GRID_H = 232;
const CELL_MAX = 48;
const CELL_MIN = 14;
const GAP = 6; // 格子间距：比原来宽松
const RADIUS = 9; // 圆角：格子明显圆润

function Heatmap(props: { rows: () => HeatCell[][] }) {
  const rows = () => props.rows();
  const max = () => Math.max(1, ...rows().reduce((a, row) => a.concat(row), [] as HeatCell[]).map((c) => c.count));
  const size = () => {
    const r = Math.max(1, rows().length);
    return Math.max(CELL_MIN, Math.min(CELL_MAX, Math.floor((GRID_H - GAP * (r - 1)) / r)));
  };
  return (
    <View class="gap-2 items-center">
      <View class="flex-row justify-center" style={{ gap: GAP }}>
        {WEEKDAYS.map((d) => (
          <Text class="text-[10px] text-muted-foreground text-center" style={{ width: size() }}>{d}</Text>
        ))}
      </View>
      <View style={{ gap: GAP }}>
        <Each of={rows()} key="index">
          {(row) => (
            <View class="flex-row" style={{ gap: GAP }}>
              <Each of={row()} key="index">
                {(cell) => <HeatCellView cell={cell} max={max} size={size()} radius={RADIUS} />}
              </Each>
            </View>
          )}
        </Each>
      </View>
      <Legend />
    </View>
  );
}

// ---------- 当年：GitHub 贡献图风格，横轴按周（顶部标月份），纵轴星期（7 行） ----------
// 这一张用官方 Plot + Cell 画：三百多格在 Rust 侧一次画完，JS 侧不逐格渲染，
// 悬停提示也是 Plot 自带的那一个浮层，不必给每格挂一个 Tooltip
const YEAR_RADIUS = 2;

/** 一格在色阶上的档位：0 没有完成，1~4 越多越深，f 是还没到的日子 */
type YearLevel = "0" | "1" | "2" | "3" | "4" | "f";

interface YearRow {
  x: string;        // 第几周（列）
  y: string;        // 星期几（行）
  lvl: YearLevel;   // 色阶档位
  key: string;      // 日期键
  count: number;    // 当天完成数
}

interface YearGrid {
  rows: YearRow[];
  weeks: number;          // 列数
  xDomain: string[];
  yDomain: string[];
  monthTicks: number[];       // 每个月第一周所在的列
  monthLabelByWeek: Record<string, string>;
}

/** 一年热力图的全部派生数据：一次算完，之后都是现成的 */
function buildYearGrid(): YearGrid {
  const cells = yearHeatmapCells();
  const max = Math.max(1, ...cells.map((c) => c.count));
  const weeks = cells.length ? Math.ceil(cells.length / 7) : 1;
  const rows: YearRow[] = cells.map((c) => ({
    x: String(c.week),
    y: String(c.day),
    lvl: (c.future ? "f" : String(levelOf(c.count, max))) as YearLevel,
    key: c.key,
    count: c.count,
  }));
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
  const monthLabelByWeek: Record<string, string> = {};
  entries.forEach(([m, w]) => { monthLabelByWeek[String(w)] = `${m}月`; });
  return {
    rows,
    weeks,
    xDomain: Array.from({ length: weeks }, (_, i) => String(i)),
    yDomain: WEEKDAYS.map((_, i) => String(i)),
    monthTicks: entries.map((e) => e[1]),
    monthLabelByWeek,
  };
}

/** 色阶：同一枚主色的 5 档 + 一档给还没到的日子（和图例一一对应） */
function yearPalette(): string[] {
  const base = tok("primary");
  return [...GREEN_STEPS.map((o) => alphaColor(base, o)), alphaColor(base, FUTURE_OPACITY)];
}

function YearHeatmap() {
  // 派生数据算一次就存住：切页面、换数据都不会重算三百多格
  const grid = computed(() => buildYearGrid());
  const hovered = signal<number | null>(null);
  const tipText = () => {
    const i = hovered();
    if (i === null) return "";
    const r = grid().rows[i];
    if (!r) return "";
    if (!r.key) return "还没到的日子";
    const p = r.key.split("-");
    return `${Number(p[1])}月${Number(p[2])}日 · 完成 ${r.count} 项`;
  };
  return (
    <View class="gap-2 w-full">
      {/* 上下左右各留一条空白：上边放月份、下边不放、左边放星期几，
          坐标轴的标签就画在这些留白里（和 d3 的 margin 一个道理） */}
      <View class="w-full pl-5 pt-5">
        <Plot
          data={grid().rows}
          xScale={{ type: "band", domain: grid().xDomain, paddingInner: 0.25, paddingOuter: 0.125 }}
          yScale={{ type: "band", domain: grid().yDomain, paddingInner: 0.25, paddingOuter: 0.125 }}
          colorScale={{ type: "ordinal", domain: ["0", "1", "2", "3", "4", "f"], range: yearPalette() }}
          class="w-full"
          style={{ width: "100%", aspectRatio: grid().weeks / 7 }}
          accessibilityLabel="当年每日完成热力图"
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
            cornerRadii={YEAR_RADIUS}
            hoverCellClass="rounded-[2px] outline-2 outline-offset-1 outline-foreground"
          />
          {/* 上边是月份，左边是星期几；标签落在上面留出的空白里 */}
          <PlotAxis
            placement="top"
            tickValues={grid().monthTicks}
            format={(v) => grid().monthLabelByWeek[String(Math.round(Number(v)))] ?? ""}
            labelClass="pb-1.5 text-[9px] text-muted-foreground"
          />
          <PlotAxis
            placement="left"
            tickValues={[1, 3, 5]}
            format={(v) => WEEKDAYS[Math.round(Number(v))] ?? ""}
            labelClass="pr-1.5 text-[9px] text-muted-foreground"
          />
        </Plot>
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
              <View class={statsRange() === "year" ? "w-full" : "flex-1 justify-center"}>
                <If when={statsRange() === "year"}>
                  <YearHeatmap />
                </If>
                <If when={statsRange() !== "year"}>
                  <Heatmap rows={() => periodHeatmap(statsRange())} />
                </If>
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
