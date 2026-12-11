// doit × nsh —— 一套 TSX 代码，多端外壳
import { effect, mount, platform, Text, View } from "nsh";
import { Window } from "nsh/desktop";
import { page, snap, toast, toastMessage, todayLabel, todayProgress, type Page } from "./src/model";
import { NavTabs, Ring, ICONS, Symbol, GUTTER_DESKTOP, NAV_H } from "./src/ui";
import { boot, scheduleLocalSave, syncNow, syncState, syncStatusText } from "./src/sync";
import { CalendarPage } from "./src/pages/CalendarPage";
import { SettingsPage } from "./src/pages/Settings";
import { StatsPage } from "./src/pages/Stats";
import { TodayPage } from "./src/pages/Today";
import { TuiPage } from "./src/pages/Tui";

const NAV: { key: Page; label: string }[] = [
  { key: "today", label: "今日" },
  { key: "stats", label: "统计" },
  { key: "calendar", label: "月历" },
  { key: "settings", label: "设置" },
];

function PageBody(props: { phone: boolean }) {
  // 用 <If> 而不是 switch：组件函数体只读一次 signal，If 的 when 才是响应式绑定
  return (
    <>
      <If when={page() === "today"}><TodayPage phone={props.phone} /></If>
      <If when={page() === "stats"}><StatsPage /></If>
      <If when={page() === "calendar"}><CalendarPage phone={props.phone} /></If>
      <If when={page() === "settings"}><SettingsPage /></If>
    </>
  );
}

function TopBar() {
  return (
    <View class="h-15 border-b border-border bg-card">
      {/* 顶栏与内容区共用同一条左右边距（GUTTER_DESKTOP），导航与内容左右对齐 */}
      <View class={`h-full w-full flex-row items-center gap-6 ${GUTTER_DESKTOP}`}>
        <View class="flex-row items-center gap-2">
          <View class="w-8 h-8 rounded-lg bg-primary items-center justify-center">
            <Symbol icon={ICONS.check} size={18} label="doit" class="text-primary-foreground" />
          </View>
          <Text class="text-base font-bold text-foreground">doit</Text>
        </View>
        <NavTabs items={NAV.map((n) => ({ key: n.key, label: n.label }))} value={page()} onChange={(v) => page.set(v as Page)} />
        <View class="flex-1" />
        <View class="flex-row items-center gap-3">
          {/* 同步状态是真的：显示上次同步的时间，点一下就同步 */}
          <View
            role="button"
            accessibilityLabel="WebDAV 同步状态"
            onPress={() => { void syncNow().then((r) => toast(r.message)); }}
            class="px-2.5 py-1.5 rounded-full border border-border flex-row items-center gap-1.5"
          >
            <Symbol
              icon={ICONS.cloud}
              size={13}
              class={syncState() === "error" ? "text-destructive" : "text-muted-foreground"}
            />
            <Text class={`text-xs ${syncState() === "error" ? "text-destructive" : "text-muted-foreground"}`}>
              {syncStatusText()}
            </Text>
          </View>
          <Text class="text-xs text-muted-foreground">{todayLabel()}</Text>
          {/* 环和导航条一样高（NAV_H），顶栏上下各留 8 的空隙，不顶满也不溢出 */}
          <Ring pct={todayProgress().pct} size={NAV_H} />
        </View>
      </View>
    </View>
  );
}

function PhoneShell() {
  return (
    <View class="flex-1 bg-background">
      <View class="flex-1 relative">
        <PageBody phone />
      </View>
    </View>
  );
}

function DesktopShell() {
  return (
    <View class="flex-1 bg-background">
      <TopBar />
      <View class="flex-1 min-h-0">
        <PageBody phone={false} />
      </View>
      <ToastOverlay />
    </View>
  );
}

function ToastOverlay() {
  return (
    <If when={toastMessage() !== null}>
      <View class="absolute bottom-6 left-0 right-0 items-center" style={{ pointerEvents: "none" }}>
        <View class="px-4 py-2 rounded-full bg-foreground">
          <Text class="text-xs text-background">{toastMessage() ?? ""}</Text>
        </View>
      </View>
    </If>
  );
}

function App() {
  const idiom = platform.idiom;
  // 启动流程：读 WebDAV 配置、读本机快照、配好了就自动同步一次
  void boot();
  // 数据一变就落盘一次（合并写），换设备同步时远端拿到的就是最新的
  effect(() => {
    scheduleLocalSave(snap());
  });
  if (idiom === "terminal") return <TuiPage />;
  if (idiom === "phone" || idiom === "mac") return <PhoneShell />;
  return <DesktopShell />;
}

mount(() => <Window id="main"><App /></Window>);
