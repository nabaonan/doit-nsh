// 统计页：区间切换、热力图、分类占比（环形图）、完成趋势（折线图）
import { Scroll, Text, View } from "nsh";
import { platform } from "nsh";
import { Tooltip } from "nsh/base";
import { DonutChart, LineChart } from "../charts";
import {
  categoryColorValue, categoryCounts, heatmapCells, liveTasks, rangeDays,
  statsRange, tok, trendSeries, type Bucket,
} from "../model";
import { Card, CONTENT_DESKTOP, CONTENT_PHONE, isWide, PageTitle, Segmented } from "../ui";

const TIP = "rounded-md border border-border bg-popover px-2 py-1 shadow-md";
// 单一绿色由浅到深：同一枚主色，只改不透明度，深浅即多少
const GREEN_STEPS = [0.10, 0.30, 0.50, 0.72, 1];

interface HeatCell { key: string; count: number; future: boolean }

function levelOf(count: number, max: number): number {
  if (count <= 0) return 0;
  const r = count / Math.max(1, max);
  return Math.min(4, Math.max(1, Math.ceil(r * 4)));
}

// ---------- 热力图 ----------
function HeatCellView(props: { cell: () => HeatCell; max: () => number }) {
  const c = () => props.cell();
  const lv = () => levelOf(c().count, props.max());
  const label = () => {
    const p = c().key.split("-");
    return `${Number(p[1])}月${Number(p[2])}日`;
  };
  return (
    <View
      class="rounded-[3px]"
      accessibilityLabel={`${c().key} 完成 ${c().count} 项`}
      style={{
        width: 13, height: 13,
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

function Heatmap(props: { weeks: number }) {
  const cells = () => heatmapCells(props.weeks);
  const max = () => Math.max(1, ...cells().map((c) => c.count));
  // 按列分组：一列一周（周日 → 周六），最后一列是本周
  const columns = () => {
    const out: HeatCell[][] = [];
    for (let w = 0; w < props.weeks; w++) out.push(cells().slice(w * 7, w * 7 + 7));
    return out;
  };
  return (
    <View class="gap-2">
      <View class="flex-row gap-2">
        <View class="justify-between py-0.5">
          {["日", "一", "二", "三", "四", "五", "六"].map((d) => (
            <Text class="text-[10px] text-muted-foreground" style={{ height: 13, width: 12 }}>{d}</Text>
          ))}
        </View>
        <Scroll horizontal>
          <View class="flex-row gap-1">
            <Each of={columns()} key="index">
              {(col) => (
                <View class="gap-1">
                  <Each of={col()} key="index">
                    {(cell) => <HeatCellView cell={cell} max={max} />}
                  </Each>
                </View>
              )}
            </Each>
          </View>
        </Scroll>
      </View>
      <View class="flex-row items-center gap-1">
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
  const days = () => rangeDays(statsRange());
  const slices = () => categoryCounts(days()).map((c) => ({
    label: c.name,
    value: c.count,
    color: categoryColorValue(c.name),
  }));
  return (
    <View class="gap-3">
      <DonutChart data={slices} />
      <Text class="text-[11px] text-muted-foreground text-center">
        {`近 ${days()} 天完成 ${categoryCounts(days()).reduce((s, c) => s + c.count, 0)} 项`}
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
        <Text class="text-[11px] text-muted-foreground">{`区间共完成 ${total()} 项`}</Text>
        <Text class="text-[11px] text-muted-foreground">划过曲线看当天数值</Text>
      </View>
    </View>
  );
}

export function StatsPage() {
  const weeks = () => (statsRange() === "year" ? 26 : statsRange() === "month" ? 8 : 2);
  return (
    <Scroll class="flex-1">
      <View class={`${platform.desktop === false ? CONTENT_PHONE : CONTENT_DESKTOP} py-5 gap-4`}>
        <PageTitle kicker="STATISTICS" title="统计" sub="看看努力留下的痕迹" />
        <Segmented
          value={statsRange()}
          onChange={(v) => statsRange.set(v)}
          options={[{ key: "week", label: "近一周" }, { key: "month", label: "近一月" }, { key: "year", label: "近一年" }]}
        />
        {/* 宽屏并排、窄屏堆叠：官方 horizontalSizeClass（≥600pt 为 regular）是响应式的。
            两列都做 flex-col + 卡片 flex-1，让并排卡片等高对齐。 */}
        <View class={isWide() ? "flex-row gap-4 items-stretch" : "gap-4"}>
          <View class={isWide() ? "flex-1 min-w-0 flex-col" : ""}>
            <Card class="flex-1" title="完成热力图">
              <View class="flex-1 justify-center"><Heatmap weeks={weeks()} /></View>
            </Card>
          </View>
          <View class={isWide() ? "w-[320px] flex-col" : ""}>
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
