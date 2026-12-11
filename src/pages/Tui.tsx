// 终端页：字符网格 + 键盘操作，四页与桌面/手机共享 signal 数据
import { Text, View } from "nsh";
import {
  childrenOf, isTodayTask, liveTasks, page, statsRange, todayLabel, todayProgress,
  tok, trendSeries, type Page,
} from "../model";

const PAGES: Page[] = ["today", "stats", "calendar", "settings"];
const LABEL: Record<Page, string> = { today: "今日", stats: "统计", calendar: "月历", settings: "设置" };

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
        <Text class="font-bold text-foreground">doit</Text>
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
        <View class="gap-1 pt-2">
          <Text class="text-sm text-foreground">月历 · 2026年11月</Text>
          <Text class="text-xs text-muted-foreground">日 一 二 三 四 五 六</Text>
          <Text class="text-xs text-foreground"> 1  2  3  4  5  6  7</Text>
          <Text class="text-xs text-foreground"> 8  9 10 11 12 13 14</Text>
          <Text class="text-xs text-foreground">15 16 17 18 19 20 21</Text>
          <Text class="text-xs text-muted-foreground">22 23 24 25 26 27 28</Text>
          <Text class="text-xs text-muted-foreground">────────────────</Text>
          <Text class="text-xs text-foreground">完成记录：收集各部门数据 · 预约周末体检</Text>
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
