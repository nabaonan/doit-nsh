// 统计页：区间切换、热力图、分类占比（环形图）、完成趋势（折线图）
import { Scroll, Text, View } from "nsh";
import { platform } from "nsh";
import { Tooltip } from "nsh/base";
import { DonutChart, LineChart } from "../charts";
import {
  categoryColorValue, categoryCounts, liveTasks, periodHeatmap, periodLabel,
  statsRange, tok, trendSeries, type Bucket,
} from "../model";
import { Card, CONTENT_DESKTOP, CONTENT_PHONE, isWide, Segmented } from "../ui";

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
// fluid=true 时宽度撑满父容器（flex-1），用 aspectRatio 保持正方形——年视图靠它铺满卡片宽度
function HeatCellView(props: { cell: () => HeatCell; max: () => number; size?: number; radius: number; fluid?: boolean }) {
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
        ...(props.fluid
          ? { width: "100%", aspectRatio: 1 }
          : { width: props.size, height: props.size }),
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
// periodHeatmap("year") 是「每周一行 × 7 天」，转置成「每个星期一行 × 每周一格」
const YEAR_GAP = 3;
const YEAR_RADIUS = 2;
const WEEK_LABEL_W = 13;

function YearHeatmap(props: { weeks: () => HeatCell[][] }) {
  const weeks = () => props.weeks();
  const max = () => Math.max(1, ...weeks().reduce((a, row) => a.concat(row), [] as HeatCell[]).map((c) => c.count));
  // 7 行（日→六），每行按周取同一星期几的格子：一行是一条横向的时间轴
  const grid = (): { wd: string; cells: HeatCell[] }[] => {
    const out: { wd: string; cells: HeatCell[] }[] = [];
    WEEKDAYS.forEach((wd, i) => {
      const row: HeatCell[] = [];
      weeks().forEach((w) => row.push(w[i]));
      out.push({ wd, cells: row });
    });
    return out;
  };
  // 月份标签按 12 个月均匀排布在整条时间轴上方（用每周周四判定归属月份）
  const months = (): string[] => {
    const out: string[] = [];
    let last = -1;
    weeks().forEach((w) => {
      const mid = w[3];
      if (!mid || !mid.key) return;
      const m = Number(mid.key.slice(5, 7));
      if (m !== last) { out.push(`${m}月`); last = m; }
    });
    return out;
  };
  return (
    <View class="gap-2 w-full">
      <View class="flex-row">
        <View style={{ width: WEEK_LABEL_W }} />
        <View class="flex-1 flex-row justify-between">
          {months().map((m) => (
            <Text class="shrink-0 text-[9px] text-muted-foreground">{m}</Text>
          ))}
        </View>
      </View>
      <View class="w-full" style={{ gap: YEAR_GAP }}>
        <Each of={grid()} key="index">
          {(r) => (
            <View class="flex-row items-center" style={{ gap: YEAR_GAP }}>
              <Text class="shrink-0 text-[9px] text-muted-foreground" style={{ width: WEEK_LABEL_W }}>
                {r().wd}
              </Text>
              <Each of={r().cells} key="index">
                {(cell) => (
                  <View class="flex-1 min-w-0">
                    <HeatCellView cell={cell} max={max} radius={YEAR_RADIUS} fluid />
                  </View>
                )}
              </Each>
            </View>
          )}
        </Each>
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
                  <YearHeatmap weeks={() => periodHeatmap("year")} />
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
