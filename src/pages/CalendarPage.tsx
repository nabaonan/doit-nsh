// 月历页：官方 Calendar 组件 + 当日完成列表
import { Scroll, signal, Text, View } from "nsh";
import { Calendar } from "nsh/base";
import { categoryColorValue, completedDates, dateKey, liveTasks } from "../model";
import { PageTitle, CONTENT_DESKTOP, CONTENT_PHONE, isWide, ICONS, Symbol } from "../ui";

const selDate = signal<string | null>("2026-11-14");

// 官方示例的 MONTHS / WEEKDAYS：日历的条目内容由应用用本语言画
const MONTHS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

function dateLabel(v: string | null): string {
  if (!v) return "选一天";
  const p = v.split("-");
  return `${Number(p[1])}月${Number(p[2])}日`;
}

function DayList() {
  const d = () => selDate();
  // 当天真正完成的任务（按完成日期取）
  const done = () => liveTasks().filter(
    (t) => t.done && t.completedAt && dateKey(new Date(t.completedAt)) === d(),
  );
  return (
    <View class="gap-3 flex-1">
      <Text class="text-sm font-bold text-foreground">{dateLabel(d())} 完成（{done().length}）</Text>
      <If when={done().length === 0}>
        <View class="py-8 items-center">
          <Text class="text-sm text-muted-foreground">这一天没有完成记录</Text>
        </View>
      </If>
      {done().map((t) => (
        <View class="flex-row items-center gap-2 rounded-(--radius) border border-border bg-card p-3">
          <View class="w-2 h-2 rounded-full" style={{ backgroundColor: categoryColorValue(t.category) }} />
          <Text class="text-sm text-foreground">{t.title}</Text>
          <View class="flex-1" />
          <Text class="text-[11px] text-muted-foreground">{t.category}</Text>
        </View>
      ))}
    </View>
  );
}

export function CalendarPage(props: { phone: boolean }) {
  return (
    <Scroll class="flex-1">
      <View class={`${props.phone ? CONTENT_PHONE : CONTENT_DESKTOP} py-5 gap-4`}>
        <PageTitle kicker="CALENDAR" title="月历" sub="有完成记录的日期带薄荷绿圆点" />
        <View class={isWide() ? "flex-row gap-5" : "gap-5"}>
          <View class={isWide() ? "w-[380px]" : ""}>
            {/* 完全照官方 Calendar 示例：class 给日历本身，headerClass / rowClass / itemClass 分区上样式 */}
            <Calendar
              value={selDate()}
              onChange={({ value }) => selDate.set(typeof value === "string" ? value : null)}
              firstDayOfWeek={0}
              previousAccessibilityLabel="上个月"
              nextAccessibilityLabel="下个月"
              class="w-full gap-2 rounded-lg border border-border bg-card p-3"
              headerClass="flex-row items-center justify-between"
              bodyClass="gap-1"
              rowClass="flex-row justify-between"
              itemClass="group h-9 min-w-8 items-center justify-center rounded-md text-sm focus-visible:ring-2 focus-visible:ring-ring data-outside:text-muted-foreground selected:bg-primary selected:text-primary-foreground disabled:opacity-50"
              renderItem={(item) => {
                if (item.kind === "day") {
                  const has = completedDates().has((item.date ?? "").slice(0, 10));
                  return (
                    <View class="items-center justify-center group">
                      <Text class={`text-sm group-selected:text-primary-foreground ${item.today ? "font-semibold text-primary" : "text-foreground"}`}>{String(item.value)}</Text>
                      <If when={has}>
                        <View class="w-1 h-1 rounded-full bg-primary group-selected:bg-primary-foreground" />
                      </If>
                    </View>
                  );
                }
                if (item.kind === "weekday") {
                  return <Text class="text-[11px] font-medium text-muted-foreground">{WEEKDAYS[item.value]}</Text>;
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
                    size={15}
                    class="text-muted-foreground"
                  />
                );
              }}
            />
          </View>
          <View class={isWide() ? "flex-1 min-w-0" : ""}>
            <DayList />
          </View>
        </View>
      </View>
    </Scroll>
  );
}
