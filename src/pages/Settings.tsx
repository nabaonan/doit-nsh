// 设置页：外观、完成进度色、WebDAV 同步、关于
import { Scroll, Text, View } from "nsh";
import { Input } from "nsh/base";
import { platform } from "nsh";
import {
  progressColor, setThemeMode, syncOn, themeMode, toast, tok,
} from "../model";
import {
  davDirty, davPass, davUrl, davUser, lastSyncText, probeDav,
  syncNote, syncNow, syncState,
} from "../sync";
import { Button, Card, CONTENT_DESKTOP, CONTENT_PHONE, ICONS, PageTitle, Segmented, SwitchRow, Symbol } from "../ui";

const COLORS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"];

// 输入框：官方 Input 写法（border-input + focus-visible:ring-2 focus-visible:ring-ring）
const FIELD = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function SettingsPage() {
  const busy = () => syncState() === "syncing";
  return (
    <Scroll class="flex-1">
      <View class={`${platform.desktop === false ? CONTENT_PHONE : CONTENT_DESKTOP} py-5`}>
        <View class="w-full max-w-[720px] self-center gap-4">
        <PageTitle kicker="SETTINGS" title="设置" sub="外观、同步与关于" />

        <Card title="外观">
          <Segmented
            value={themeMode()}
            onChange={(v) => { setThemeMode(v); toast(v === "light" ? "已切换薄荷绿" : "已切换深夜青灰"); }}
            options={[{ key: "light", label: "薄荷绿" }, { key: "dark", label: "深夜青灰" }]}
          />
        </Card>

        <Card title="完成进度风格">
          <View class="flex-row gap-2">
            {COLORS.map((c) => (
              <View
                role="button"
                accessibilityLabel={`进度色 ${c}`}
                accessibilityState={{ selected: progressColor() === c }}
                onPress={() => { progressColor.set(c); toast("完成进度风格已更新"); }}
                class="w-8 h-8 rounded-full items-center justify-center border-2 border-border"
                style={{ backgroundColor: tok(c) }}
              >
                <If when={progressColor() === c}>
                  <Symbol icon={ICONS.check} size={14} class="text-card" />
                </If>
              </View>
            ))}
          </View>
        </Card>

        <Card title="WebDAV 同步">
          <SwitchRow label="启用同步" detail="通过 WebDAV 在多端之间同步" checked={syncOn()} onChange={(v) => syncOn.set(v)} />
          <View class="gap-2">
            <Text class="text-xs text-muted-foreground">服务器地址</Text>
            <Input
              value={davUrl()}
              onChange={({ value }) => { davUrl.set(value); davDirty.set(true); }}
              placeholder="https://dav.example.com/doit/"
              accessibilityLabel="WebDAV 服务器地址"
              keyboardType="url"
              class={FIELD}
            />
            <Text class="text-xs text-muted-foreground">账号</Text>
            <Input
              value={davUser()}
              onChange={({ value }) => { davUser.set(value); davDirty.set(true); }}
              placeholder="账号"
              accessibilityLabel="WebDAV 账号"
              autoCapitalize="none"
              class={FIELD}
            />
            <Text class="text-xs text-muted-foreground">密码</Text>
            <Input
              value={davPass()}
              onChange={({ value }) => { davPass.set(value); davDirty.set(true); }}
              placeholder="密码"
              accessibilityLabel="WebDAV 密码"
              masked
              autoCapitalize="none"
              class={FIELD}
            />
          </View>
          <View class="flex-row gap-2">
            <Button
              title="测试连接"
              disabled={busy()}
              onPress={async () => {
                const r = await probeDav();
                toast(r.message);
              }}
            />
            <Button
              title="保存并同步"
              variant="primary"
              disabled={busy()}
              onPress={async () => {
                const r = await syncNow();
                toast(r.message);
              }}
            />
          </View>
          <View class="gap-1">
            {/* 状态是真的：连接与同步的结果都写在这里，不是一句写死的提示 */}
            <Text class={`text-xs ${syncState() === "error" ? "text-destructive" : "text-foreground"}`}>
              {syncNote()}
            </Text>
            <Text class="text-[11px] text-muted-foreground">
              {`上次同步：${lastSyncText()}${davDirty() ? " · 配置有改动，保存后生效" : ""}`}
            </Text>
          </View>
        </Card>

        <Card title="关于">
          <Text class="text-xs text-muted-foreground">doit · nsh TSX 多端版 · 数据契约 v2</Text>
          <Text class="text-xs text-muted-foreground">一套代码：macOS / Windows / Linux / iOS / Android / Web / TUI</Text>
        </Card>
        </View>
      </View>
    </Scroll>
  );
}
