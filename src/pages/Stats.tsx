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

const TIP = "rounded-md border border-border bg-popover px-2 py-1 shadow-md";
// 单一绿色由浅到深：同一枚主色，只改不透明度，深浅即多少
const GREEN_STEPS = [0.10, 0.30, 0.50, 0.72, 1];
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

interface HeatCell { key: string; count: number; future: boolean }

function levelOf(count: number, max: number): number {
  if (count <= 0) return 0;
  const r = count / Math.max(1, max);
  return Math.min(4, Math.max(1, Math.ceil(r * 4)));
}

// ---------- 热力图：横轴星期（日→六），纵轴周；格子恒为正方形、圆角 ----------
// 边长 = min(卡片可用高度 ÷ 行数, 上限)：行数少时尽量撑满卡片高度，行数多（当年）则缩小；
// 当年 53 行时会小于可读下限，此时保持下限并在卡内垂直滚动，格子始终是正方形。
const GRID_H = 232; // 与并排的分类占比卡内容高度相当
const CELL_MAX = 64;
const CELL_MIN = 13; // 周六日视图下仍能看清的最小边长
const GRID_GAP = 2;

function HeatCellView(props: { cell: () => HeatCell; max: () => number; size: number }) {
  const c = () => props.cell();
  const lv = () => levelOf(c().count, props.max());
  const label = () => {
    const p = c().key.split("-");
    return `${Number(p[1])}月${Number(p[2])}日`;
  };
  return (
    <View
      class="rounded-md"
      accessibilityLabel={`${c().key} 完成 ${c().count} 项`}
      style={{
        width: props.size, height: props.size,
        backgroundColor: tok("primary"),
        opacity: c().future ? 0 : GREEN_STEPS[lv()],
      }}
      tooltip={
        <Tooltip placement="right" offset={6} class={TIP}>
          <Text class="text-[11px] text-popover-foreground">
            {`${label()} · 完成 ${c().count} 项`}
          </Text>
        </Tooltip>
      }
    />
  );
}

function Heatmap(props: { rows: () => HeatCell[][] }) {
  const rows = () => props.rows();
  const max = () => Math.max(1, ...rows().reduce((a, row) => a.concat(row), [] as HeatCell[]).map((c) => c.count));
  const size = () => {
    const r = Math.max(1, rows().length);
    return Math.max(CELL_MIN, Math.min(CELL_MAX, Math.floor((GRID_H - GRID_GAP * (r - 1)) / r)));
  };
  return (
    <View class="gap-2 items-center">
      <View class="flex-row justify-center" style={{ gap: GRID_GAP }}>
        {WEEKDAYS.map((d) => (
          <Text class="text-[10px] text-muted-foreground text-center" style={{ width: size() }}>{d}</Text>
        ))}
      </View>
      <View style={{ gap: GRID_GAP }}>
        <Each of={rows()} key="index">
          {(row) => (
            <View class="flex-row" style={{ gap: GRID_GAP }}>
              <Each of={row()} key="index">
                {(cell) => <HeatCellView cell={cell} max={max} size={size()} />}
              </Each>
            </View>
          )}
        </Each>
      </View>
      <View class="flex-row items-center gap-1 pt-1">
        <Text class="text-[10px] text-muted-foreground">少</Text>
        {GREEN_STEPS.map((o, i) => (
          <View class="rounded-[3px]" style={{ width: 11, height: 11, backgroundColor: tok("primary"), opacity: o }} />
        ))}
        <Text class="text-[10px] text-muted-foreground">多</Text>
      </View>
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
              {/* 当年格子行多，限高并在卡内滚动；当周/当月内容不足则居中显示 */}
      <Scroll class="flex-1" style={{ maxHeight: GRID_H + 40 }}>
        <View class="justify-center" style={{ minHeight: GRID_H + 40 }}>
          <Heatmap rows={() => periodHeatmap(statsRange())} />
        </View>
      </Scroll>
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
