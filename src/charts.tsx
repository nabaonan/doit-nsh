// 图表：全部用 nsh/base/plot 的官方组件，不再手绘 Canvas
// - DonutChart：Plot + Pie（innerRadius 挖空成环形），悬停时该扇区抬起、其余变淡，气泡显示数值
// - LineChart：Plot + Line，悬停竖线 + 数据点 + 气泡，都由 Plot 原生管
// 划过时不会再出现一个突兀的圆圈：抬起/变淡是官方 Pie 的 hoverLift / hoverDim
import { signal, Text, View } from "nsh";
import { Grid, Line, Pie, Plot, PlotAxis } from "nsh/base/plot";
import { tok } from "./model";

const TIP = "rounded-md border border-border bg-popover px-2 py-1 shadow-md transition-opacity";

export interface Slice { label: string; value: number; color: string }
export interface Point { label: string; value: number }

// 悬停条目由 Plot 报告，气泡文案在这里统一算
const hoverIndex = signal(-1);
const hoverRows = signal<{ label: string; value: number; extra?: string }[]>([]);

function tooltipLine(): string {
  const i = hoverIndex();
  const rows = hoverRows();
  if (i < 0 || i >= rows.length) return "";
  const r = rows[i];
  return r.extra ? `${r.label} · 完成 ${r.value} 项 · ${r.extra}` : `${r.label} · 完成 ${r.value} 项`;
}

// ---------- 环形图（分类占比） ----------
export function DonutChart(props: { data: () => Slice[]; size?: number }) {
  const size = props.size ?? 200;
  const slices = () => props.data();
  const total = () => slices().reduce((s, d) => s + d.value, 0);
  const pctOf = (v: number) => (total() ? Math.round((v / total()) * 100) : 0);

  // Plot 读的是行数据，悬停时它自己算命中；这里同步一份给气泡
  const rows = () => slices().map((d) => ({ label: d.label, value: d.value, extra: `${pctOf(d.value)}%` }));

  return (
    <View class="gap-3 items-center">
      <View class="relative" style={{ width: size, height: size }} accessibilityLabel="分类占比环形图">
        <Plot
          data={slices()}
          class="w-full h-full"
          accessibilityLabel="分类占比"
          accessibilityValue={{ text: `共 ${total()} 项` }}
          colorScale={{
            type: "ordinal",
            domain: slices().map((d) => d.label),
            range: slices().map((d) => d.color),
          }}
          onHoverChange={(e) => {
            hoverRows.set(rows());
            hoverIndex.set(e.index ?? -1);
          }}
          crossLineClass="hidden"
          tooltipPlacement="pointer"
          tooltipOffset={10}
          tooltipContent={
            <View class={TIP}>
              <Text class="text-[11px] font-medium text-popover-foreground">{tooltipLine()}</Text>
            </View>
          }
          motion={{ enter: { duration: 140 }, exit: { duration: 100 }, update: { duration: 240 } }}
        >
          <Pie
            value="value"
            color="label"
            innerRadius="62%"
            outerRadius="100%"
            padAngle={0.015}
            cornerRadius={3}
            // 官方交互：抬起的这一块 + 其余变淡，比自己叠一个圆点干净
            hoverLift={5}
            hoverDim={0.5}
          />
        </Plot>
        {/* 环心：总量（不吃指针，免得挡住扇区的悬停） */}
        <View class="absolute inset-0 items-center justify-center" style={{ pointerEvents: "none" }}>
          <Text class="text-2xl font-bold text-foreground">{total()}</Text>
          <Text class="text-[10px] text-muted-foreground">已完成</Text>
        </View>
      </View>
      <View class="flex-row flex-wrap justify-center gap-x-3 gap-y-1">
        {slices().map((d) => (
          <View class="flex-row items-center gap-1.5">
            <View class="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }} />
            <Text class="text-[11px] text-muted-foreground">{d.label}</Text>
            <Text class="text-[11px] font-semibold text-foreground">{d.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------- 折线图（完成趋势） ----------
export function LineChart(props: { data: () => Point[]; height?: number }) {
  const height = props.height ?? 200;
  const points = () => props.data();
  const rows = () => points().map((p) => ({ label: p.label, value: p.value }));
  const maxY = () => Math.max(1, ...points().map((p) => p.value));

  return (
    <View class="relative w-full" style={{ height }} accessibilityLabel="完成趋势折线图">
      {/* 左侧留出数量刻度、底部留出时间刻度的位置：PlotAxis 的标签就落在这两片 margin 里 */}
      <Text class="absolute left-0 top-0 text-[10px] text-muted-foreground">数量</Text>
      <Plot
        data={points()}
        y={(d) => d.value}
        xScale={{ type: "point" }}
        yScale={{ type: "linear", domain: [0, maxY()] }}
        class="ml-10 mb-8 w-full"
        style={{ height: Math.max(120, height - 36) }}
        accessibilityLabel="完成趋势"
        colorScale={{ type: "ordinal", domain: ["done"], range: [tok("primary")] }}
        crossLineClass="w-px bg-border"
        dotClass="size-2.5 rounded-full bg-primary border-2 border-background"
        tooltipPlacement="top"
        tooltipOffset={8}
        onHoverChange={(e) => {
          hoverRows.set(rows());
          hoverIndex.set(e.index ?? -1);
        }}
        tooltipContent={
          <View class={TIP}>
            <Text class="text-[11px] font-medium text-popover-foreground">{tooltipLine()}</Text>
          </View>
        }
        motion={{ enter: { duration: 140 }, exit: { duration: 100 }, update: { duration: 220 } }}
      >
        <Grid class="stroke-border" />
        <Line
          y={(d) => d.value}
          curve="natural"
          color={() => "done"}
          class="stroke-[2.5]"
          hoverDotClass="size-3 rounded-full bg-primary border-2 border-background"
        />
        {/* 纵轴：完成数量 */}
        <PlotAxis
          placement="left"
          ticks={4}
          format={(v: number) => String(Math.round(v))}
          labelClass="w-10 pr-2 text-right text-[10px] tabular-nums text-muted-foreground"
          tickClass="w-1 h-px bg-border"
          lineClass="w-px h-full bg-border"
        />
        {/* 横轴：时间（point 刻度给的是行下标，从数据里取出日期 / 月份标签） */}
        <PlotAxis
          placement="bottom"
          ticks={6}
          format={(i: number) => points()[i]?.label ?? ""}
          labelClass="pt-1.5 text-[10px] text-muted-foreground"
          tickClass="h-1 w-px bg-border"
          lineClass="h-px w-full bg-border"
        />
      </Plot>
      <Text class="absolute bottom-0 right-0 text-[10px] text-muted-foreground">时间</Text>
    </View>
  );
}