// 终端页：字符网格 + 键盘操作，四页与桌面/手机共享 signal 数据
import { signal, Text, View } from "nsh";
import { Calendar } from "nsh/base";
import {
  categoryColorValue, childrenOf, completedDates, dateKey, isTodayTask, liveTasks,
  page, statsRange, todayLabel, todayProgress, tok, trendSeries, type Page,
} from "../model";
import { ICONS, Symbol } from "../ui";

const PAGES: Page[] = ["today", "stats", "calendar", "settings"];
const LABEL: Record<Page, string> = { today: "今日", stats: "统计", calendar: "月历", settings: "设置" };

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const MONTHS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
// 终端里选中的日期；默认今天
const selDate = signal<string | null>(dateKey(new Date()));

function dateLabel(v: string | null): string {
  if (!v) return "选一天";
  const p = v.split("-");
  return `${Number(p[1])}月${Number(p[2])}日`;
}

function Bar(props: { ch: string; n: number; color?: string }) {
  return <Text style={{ color: props.color ?? tok("primary") }}>{props.ch.repeat(Math.max(1, props.n))}</Text>;
}

export function TuiPage() {
  const ov = () => todayProgress();
  const roots = () => liveTasks().filter((t) => t.parentUid === null && isTodayTask(t));
  const series = () => trendSeries(statsRange());
  return (
    <View class="flex-1 p-2" style={{ backgroundColor: tok("background") }}>
      <View class="flex-row gap-6 pb-2 border-b border-border">
        <View class="flex-row items-center gap-1">
          <Symbol icon={ICONS.check} size={13} label="doit" class="text-primary" />
          <Text class="font-bold text-foreground">doit</Text>
        </View>
        {PAGES.map((p) => (
          <Text
            role="button" onPress={() => page.set(p)}
            style={{ color: page() === p ? tok("primary") : tok("muted-foreground"), fontWeight: page() === p ? 700 : 400 }}
          >{LABEL[p]}</Text>
        ))}
        <Text class="text-muted-foreground">[1-4/Tab] 切页</Text>
      </View>

      <If when={page() === "today"}>
        <View class="gap-1 pt-2">
          <Text class="text-xs text-muted-foreground">{`今日 · ${todayLabel()} · 完成 ${ov().done}/${ov().total} (${ov().pct}%)`}</Text>
          {roots().map((t, i) => (
            <View class="gap-0.5">
              <Text class="text-sm text-foreground">{`${i + 1}. ${t.done ? "✔" : "◯"} ${t.title}  [${t.category}]`}</Text>
              {childrenOf(t.uid).filter(isTodayTask).map((k) => (
                <Text class="text-xs text-muted-foreground">{`    ${k.done ? "✔" : "◯"} ${k.title}`}</Text>
              ))}
            </View>
          ))}
        </View>
      </If>

      <If when={page() === "stats"}>
        <View class="gap-1 pt-2">
          <Text class="text-sm text-foreground">{`统计 · ${statsRange() === "week" ? "近一周" : statsRange() === "month" ? "近一月" : "近一年"} · 完成 ${series().reduce((s, b) => s + b.count, 0)} 项`}</Text>
          {series().slice(-12).map((b, i) => (
            <View class="flex-row gap-2">
              <Text class="text-xs text-muted-foreground">{b.label.padStart(4, " ")}</Text>
              <Bar ch="▄" n={Math.max(1, b.count)} />
              <Text class="text-xs text-muted-foreground">{String(b.count)}</Text>
            </View>
          ))}
        </View>
      </If>

      <If when={page() === "calendar"}>
        <View class="gap-2 pt-2">
          <Calendar
            value={selDate()}
            onChange={({ value }) => selDate.set(typeof value === "string" ? value : null)}
            firstDayOfWeek={0}
            previousAccessibilityLabel="上个月"
            nextAccessibilityLabel="下个月"
            class="w-full gap-1"
            headerClass="flex-row items-center justify-between"
            bodyClass="gap-0.5"
            rowClass="flex-row justify-between"
            itemClass="w-7 items-center justify-center text-xs data-outside:text-muted-foreground selected:bg-primary selected:text-primary-foreground focus-visible:ring-1 focus-visible:ring-ring"
            renderItem={(item) => {
              if (item.kind === "day") {
                const has = completedDates().has((item.date ?? "").slice(0, 10));
                return (
                  <View class="items-center justify-center">
                    <Text class="text-xs">{`${item.value}${has ? "·" : " "}`}</Text>
                  </View>
                );
              }
              if (item.kind === "weekday") {
                return <Text class="text-[11px] text-muted-foreground">{WEEKDAYS[item.value]}</Text>;
              }
              if (item.kind === "monthToggle") {
                return <Text class="text-sm font-semibold text-foreground">{MONTHS[item.value - 1]}</Text>;
              }
              if (item.kind === "yearToggle") {
                return <Text class="text-sm font-semibold text-foreground">{String(item.value)}</Text>;
              }
              if (item.kind === "month") {
                return <Text class="text-sm text-foreground">{MONTHS[item.value - 1]}</Text>;
              }
              if (item.kind === "year") {
                return <Text class="text-sm text-foreground">{String(item.value)}</Text>;
              }
              return (
                <Symbol
                  icon={item.kind === "previous" ? ICONS.chevronLeft : ICONS.chevronRight}
                  size={12}
                  class="text-muted-foreground"
                />
              );
            }}
          />
          <View class="gap-0.5">
            <Text class="text-xs text-foreground">{`${dateLabel(selDate())} 完成（${liveTasks().filter(
              (t) => t.done && t.completedAt && dateKey(new Date(t.completedAt)) === selDate(),
            ).length}）`}</Text>
            {liveTasks()
              .filter((t) => t.done && t.completedAt && dateKey(new Date(t.completedAt)) === selDate())
              .map((t) => (
                <View class="flex-row items-center gap-1.5">
                  <View class="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: categoryColorValue(t.category) }} />
                  <Text class="text-xs text-muted-foreground">{t.title}</Text>
                </View>
              ))}
          </View>
        </View>
      </If>

      <If when={page() === "settings"}>
        <View class="gap-1 pt-2">
          <Text class="text-sm text-foreground">设置</Text>
          <Text class="text-xs text-muted-foreground">主题      薄荷绿 / 深夜青灰</Text>
          <Text class="text-xs text-muted-foreground">同步      WebDAV · 已启用</Text>
          <Text class="text-xs text-muted-foreground">版本      doit nsh TSX v1.0.0</Text>
        </View>
      </If>

      <View class="pt-2 border-t border-border mt-2">
        <Text class="text-xs text-muted-foreground">[Tab] 切页  [1-4] 直达  [空格] 完成  [Esc] 返回</Text>
      </View>
    </View>
  );
}
