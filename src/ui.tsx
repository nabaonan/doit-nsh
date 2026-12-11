// 应用自己的 ui/ 样式组件层：nsh/base 只管行为，外观在这里定义
import type { JSX } from "nsh";
import { Text, View, horizontalSizeClass, signal } from "nsh";
import { ColorSwatch, Popover, Switch, Tab, Tabs, Toggle, ToggleGroup } from "nsh/base";
import { Arc, Plot } from "nsh/base/plot";
import { Icon } from "nsh-icon";
import {
  CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ChartPie, ChartLine, Flame,
  LayoutGrid, ListTodo, Plus, Settings, SlidersHorizontal, Sun, Moon,
  CloudCheck, Trash2, Pencil, Flag, X,
} from "nsh-icon-lucide";
import { CATEGORY_PALETTE, PRIORITIES, tok, type Priority } from "./model";

// ---------- 图标：nsh-icon + lucide，随主题文字色，屏幕阅读器按 label 读 ----------
export const ICONS = {
  today: ListTodo, stats: ChartLine, calendar: CalendarDays, settings: Settings,
  heat: Flame, pie: ChartPie, grid: LayoutGrid, sliders: SlidersHorizontal,
  sun: Sun, moon: Moon, cloud: CloudCheck, trash: Trash2, edit: Pencil,
  check: Check, chevronDown: ChevronDown, chevronRight: ChevronRight, chevronLeft: ChevronLeft,
  plus: Plus, close: X, flag: Flag,
};

/** 一枚图标，颜色跟随外层文字色 */
export function Symbol(props: { icon: string; size?: number; label?: string; class?: string }) {
  return <Icon icon={props.icon} size={props.size ?? 16} label={props.label} class={props.class} />;
}

// ---------- 按钮 ----------
export function Button(props: {
  title: string; onPress?: () => void; variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean; small?: boolean;
}) {
  const v = () => props.variant ?? "secondary";
  const cls = () => {
    const base = props.small ? "h-8 px-3 rounded-lg" : "h-10 px-4 rounded-(--radius)";
    const look = v() === "primary" ? "bg-primary"
      : v() === "danger" ? "bg-destructive"
      : v() === "ghost" ? "bg-transparent" : "bg-secondary";
    return `${base} ${look} items-center justify-center active:opacity-75 disabled:opacity-40`;
  };
  return (
    <View onPress={props.onPress} disabled={props.disabled} role="button" class={cls()}>
      <Text class={`font-semibold ${props.small ? "text-xs" : "text-sm"} ${
        v() === "primary" || v() === "danger" ? "text-primary-foreground" : "text-secondary-foreground"
      }`}>{props.title}</Text>
    </View>
  );
}

// ---------- IconButton ----------
export function IconButton(props: { icon: string; onPress?: () => void; label: string; active?: boolean; size?: number }) {
  return (
    <View
      onPress={props.onPress} role="button" accessibilityLabel={props.label}
      class="w-9 h-9 rounded-lg items-center justify-center active:opacity-70"
      style={{ backgroundColor: props.active ? tok("primary") : "transparent" }}
    >
      <Symbol
        icon={props.icon}
        size={props.size ?? 16}
        class={props.active ? "text-primary-foreground" : "text-muted-foreground"}
      />
    </View>
  );
}

/** #rrggbb / #rrggbbaa → 指定不透明度的 #rrggbbaa，用于把分类色做成淡底 */
export function withAlpha(color: string, alpha: number): string {
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, "0");
  const hex = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(hex)) return `${hex}${a}`;
  if (/^#[0-9a-f]{8}$/i.test(hex)) return `${hex.slice(0, 7)}${a}`;
  return hex;
}

/** 同上，但写成 rgba()：色阶的每一步都要单独定透明度，rgba 更好读也好调 */
export function alphaColor(color: string, alpha: number): string {
  const hex = color.trim();
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex);
  if (!m) return hex;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  const a = m[2] ? (parseInt(m[2], 16) / 255) * alpha : alpha;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// ---------- 分类导航：官方 Tabs 胶囊，指示器是选中分类自己的颜色，切换时原生弹簧滑动 ----------
// 选中的胶囊用「分类色淡底 + 同色文字」而不是实心彩底：
// 内置色里的浅橙、浅绿配白字对比度不够，淡底反而让每个分类的颜色都读得清
export function CategoryTabs(props: {
  items: { key: string; label: string; color?: string }[];
  value: string;
  selectedColor: string;
  onChange: (v: string) => void;
  /** 给每个分类项的右键菜单（「全部」没有） */
  menu?: (key: string, tab: JSX.Element) => JSX.Element;
}) {
  const colorOf = (key: string) => props.items.find((i) => i.key === key)?.color ?? props.selectedColor;
  return (
    <Tabs
      orientation="horizontal"
      accessibilityLabel="分类筛选"
      class="flex-row self-start gap-1 rounded-(--radius-lg) bg-muted p-1"
      indicatorClass="inset-y-1 rounded-full transition-colors"
      indicatorStyle={{ backgroundColor: withAlpha(props.selectedColor, 0.18) }}
    >
      {props.items.map((it) => {
        const tab = (
          <Tab
            selected={props.value === it.key}
            onPress={() => props.onChange(it.key)}
            accessibilityLabel={`分类 ${it.label}`}
            class="group flex-row items-center gap-1.5 rounded-full px-3 py-1.5"
          >
            <If when={!!it.color}>
              <View
                class="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: it.color ?? "transparent" }}
              />
            </If>
            {/* 选中时文字变成该分类自己的颜色 */}
            <Text
              class="text-xs font-semibold text-muted-foreground"
              style={{ color: props.value === it.key ? colorOf(it.key) : undefined }}
            >
              {it.label}
            </Text>
          </Tab>
        );
        return props.menu && it.key !== "all" ? props.menu(it.key, tab) : tab;
      })}
    </Tabs>
  );
}

// ---------- 独立胶囊（「添加分类」这类不参与选中的入口） ----------
export function Chip(props: { label: string; icon?: string; onPress: () => void; accessibilityLabel?: string; dashed?: boolean }) {
  return (
    <View
      onPress={props.onPress} role="button" accessibilityLabel={props.accessibilityLabel}
      class={`h-8 px-3 rounded-full flex-row items-center gap-1.5 active:opacity-70 ${
        props.dashed ? "border border-dashed border-border" : "border border-border bg-card"
      }`}
    >
      <If when={!!props.icon}>
        <Symbol icon={props.icon ?? ""} size={12} class="text-muted-foreground" />
      </If>
      <Text class="text-xs font-semibold text-muted-foreground">{props.label}</Text>
    </View>
  );
}

// ---------- 分段控件（样式参照官方 Toggle / ToggleGroup 的分段写法） ----------
// 官方分段：凸起的一段用 aria-pressed:bg-background 表示，文字用 group-aria-pressed:text-foreground
export function Segmented<T extends string>(props: {
  value: T; options: { key: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <ToggleGroup class="flex-row self-start gap-1 rounded-(--radius-lg) bg-muted p-1">
      {props.options.map((o) => (
        <Toggle
          pressed={props.value === o.key}
          accessibilityLabel={o.label}
          onChange={({ pressed }) => { if (pressed) props.onChange(o.key); }}
          class="group rounded-(--radius) px-3 py-1.5 aria-pressed:bg-background"
        >
          <Text class="text-xs font-medium text-muted-foreground group-aria-pressed:text-foreground">{o.label}</Text>
        </Toggle>
      ))}
    </ToggleGroup>
  );
}

// ---------- 完成进度环：官方 Plot + Arc 画的真环形（不是用 border 糊的） ----------
// 百分比始终写在环内；环越数字化，越能一眼看出完成度
export function Ring(props: { pct: number; size?: number; color?: string }) {
  const s = props.size ?? 24;
  const color = () => props.color ?? tok("primary");
  // 字号按环直径缩放，小到 28pt 也能把「0%」放进环里
  const fontSize = Math.max(8, Math.round(s * 0.27));
  return (
    <View class="relative items-center justify-center shrink-0" style={{ width: s, height: s }}>
      <Plot
        data={[{ v: Math.min(100, Math.max(0, props.pct)), rest: Math.max(0, 100 - props.pct) }]}
        class="absolute inset-0 w-full h-full"
        interactive={false}
      >
        {/* 底环 */}
        <Arc startAngle={0} endAngle={Math.PI * 2} innerRadius="78%" outerRadius="100%" class="fill-muted" />
        {/* 进度弧：从 12 点顺时针扫到 pct */}
        <Arc
          startAngle={0}
          endAngle={(Math.min(100, Math.max(0, props.pct)) / 100) * Math.PI * 2}
          innerRadius="78%"
          outerRadius="100%"
          cornerRadius={2}
          class="fill-primary"
          style={{ fill: color() }}
        />
      </Plot>
      <Text style={{ fontSize, fontWeight: "700", color: color(), fontVariant: ["tabular-nums"] }}>
        {`${props.pct}%`}
      </Text>
    </View>
  );
}

// ---------- 开关行（样式参照官方 Switch 示例：轨道 w-11、滑块 size-5、checked:translate-x-5） ----------
// 官方说明：要把标签放在轨道前面，反转这一行即可 —— class="flex-row-reverse justify-between"
export function SwitchRow(props: { label: string; detail?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Switch
      checked={props.checked}
      onChange={({ checked }) => props.onChange(checked)}
      class="min-h-12 flex-row-reverse items-center justify-between gap-3"
      trackClass="w-11 rounded-full bg-muted p-0.5 transition-colors checked:bg-primary"
      thumbClass="size-5 rounded-full bg-background shadow-sm transition-transform checked:translate-x-5"
    >
      <View class="flex-1">
        <Text class="text-sm font-medium text-foreground">{props.label}</Text>
        <If when={!!props.detail}>
          <Text class="text-xs text-muted-foreground">{props.detail ?? ""}</Text>
        </If>
      </View>
    </Switch>
  );
}

// ---------- 优先级标签：淡色底跟随优先级本身，文字用实色（不透明度与底不同） ----------
export function PriorityBadge(props: { priority: Priority }) {
  const item = () => PRIORITIES.find((p) => p.key === props.priority) ?? PRIORITIES[0];
  const color = () => tok(item().token);
  return (
    <If when={props.priority !== "none"}>
      <View class="px-2 py-0.5 rounded-full" style={{ backgroundColor: withAlpha(color(), 0.18) }}>
        <Text class="text-[10px] font-semibold" style={{ color: color() }}>{item().label}</Text>
      </View>
    </If>
  );
}

// ---------- 分区卡片 ----------
export function Card(props: { title?: string; children: JSX.Element; class?: string }) {
  return (
    <View class={`rounded-(--radius) border border-border bg-card p-4 gap-3 ${props.class ?? ""}`}>
      <If when={!!props.title}>
        <Text class="text-sm font-bold text-foreground">{props.title ?? ""}</Text>
      </If>
      {props.children}
    </View>
  );
}

// ---------- 顶栏导航（桌面 / Web）—— 完全照官方 Tabs 示例 ----------
// 官方：Tabs class="flex-row self-start gap-1 rounded-(--radius-lg) bg-muted p-1"
//       indicatorClass="inset-y-1 rounded-(--radius) bg-background"（指示器即选中页的抬升面，颜色与选中态一致）
// 这里把 self-start 改成 self-center：导航在顶栏里垂直居中，而不是顶到上沿
//
// 导航条的高度是算出来的：Tab 的 py-2（上下各 8）+ 文本行高 20 + Tabs 的 p-1（上下各 4）= 44
// 顶栏右侧的完成度环按这个高度做，两者才在一条视线上；顶栏 60 高，左右各留 8 的空隙
export const NAV_H = 44;

export function NavTabs(props: { items: { key: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <Tabs
      orientation="horizontal"
      accessibilityLabel="主导航"
      class="flex-row self-center gap-1 rounded-(--radius-lg) bg-muted p-1"
      indicatorClass="inset-y-1 rounded-(--radius) bg-background"
    >
      {props.items.map((it) => (
        <Tab
          selected={props.value === it.key}
          onPress={() => props.onChange(it.key)}
          class="group items-center rounded-(--radius) px-3 py-2"
        >
          <Text class="text-sm text-muted-foreground group-selected:text-foreground">{it.label}</Text>
        </Tab>
      ))}
    </Tabs>
  );
}

// ---------- 内容栏：统一的宽度与左右留白 ----------
// 顶栏与内容区共用同一个左右边距，导航与内容因此左右对齐；
// 内容不限宽，贴着边距铺开，不留大片空白
export const GUTTER_DESKTOP = "px-6";
export const GUTTER_PHONE = "px-5";
export const CONTENT_DESKTOP = "w-full px-6";
export const CONTENT_PHONE = "w-full px-5";
export const PAD_DESKTOP = "px-6";
export const PAD_PHONE = "px-5";

/** 宽屏（窗口 ≥ 600pt）用并排布局，窄屏堆叠 —— 官方 horizontalSizeClass 是响应式的 */
export function isWide(): boolean {
  return horizontalSizeClass() === "regular";
}

// ---------- 颜色选择：输入框左侧一枚色块，点开 Popover 弹出色板 ----------
// 选中态是色块上的居中对钩（不是外圈 ring）——色块本身够小，外圈会和相邻色块糊在一起
export function ColorField(props: {
  value: string;
  onChange: (v: string) => void;
  /** 输入框本体，和色块同排 */
  children: JSX.Element;
}) {
  // 选完一个色就收起色板：Popover 自己不会因为内容被点就关
  const open = signal(false);
  return (
    <View class="flex-row items-center gap-2">
      <Popover
        open={open()}
        onOpenChange={({ open: next }) => open.set(next)}
        placement="bottom"
        align="start"
        offset={6}
        popupClass="rounded-(--radius) border border-border bg-popover p-3 shadow-lg transition-all"
        popupStartingClass="opacity-0 -translate-y-1 scale-95"
        popupEndingClass="opacity-0 -translate-y-1 scale-95"
        trigger={
          <View
            role="button"
            accessibilityLabel="选择颜色"
            class="size-10 rounded-[10px] border-2 border-border items-center justify-center transition-transform active:scale-95"
            style={{ backgroundColor: props.value }}
          >
            <Symbol icon={ICONS.check} size={16} class="text-white" />
          </View>
        }
      >
        <View class="gap-2.5">
          <Text class="text-[11px] font-medium text-muted-foreground">分类颜色</Text>
          {/* 一行铺满 8 枚：色板本身已按明暗排序，横着看就是一条由浅到深的梯度 */}
          <View class="flex-row items-center gap-1.5">
            {CATEGORY_PALETTE.map((c) => (
              <ColorSwatch
                color={c.value}
                accessibilityLabel={c.name}
                onPress={({ color }) => {
                  props.onChange(color);
                  // 选完立刻收起：显式 set false，不依赖 Popover 自己判断
                  open.set(false);
                }}
                class="size-8 rounded-[9px] border border-border items-center justify-center transition-transform active:scale-90"
              >
                {/* 选中的色块：对钩水平垂直都居中 */}
                <If when={props.value === c.value}>
                  <Symbol icon={ICONS.check} size={14} class="text-white" />
                </If>
              </ColorSwatch>
            ))}
          </View>
        </View>
      </Popover>
      <View class="flex-1 min-w-0">{props.children}</View>
    </View>
  );
}



// ---------- 页面标题 ----------
export function PageTitle(props: { kicker: string; title: string; sub?: string }) {
  return (
    <View class="gap-1">
      <Text class="text-[10px] tracking-widest text-muted-foreground font-semibold">{props.kicker}</Text>
      <Text class="text-2xl font-bold text-foreground">{props.title}</Text>
      <If when={!!props.sub}>
        <Text class="text-xs text-muted-foreground">{props.sub ?? ""}</Text>
      </If>
    </View>
  );
}
