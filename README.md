# doit × nsh（TSX 单代码库）

按 nsh 官方脚手架 `nsh init --template ts` 建立的跨端待办应用，复刻 `doit-nsh-prototype.html` 的设计。一份 TSX 代码覆盖桌面、平板、手机、Web 与终端。

## 运行

```bash
nsh check                    # 类型检查
nsh test                     # 无界面测试（9 个行为用例 + 视觉回归脚本）
nsh test shots.test.tsx --target macos   # 真实窗口截图，产出 shots/*.png
nsh run .                    # 本机桌面窗口（macOS AppKit）
nsh run . --target web       # 浏览器
nsh run . --target ios       # iOS 模拟器（需 Xcode）
nsh run . --target android   # Android 设备（需 SDK）
nsh run . --target tui       # 终端界面
nsh package . --target macos # 打包
```

## 结构

```
App.tsx              根组件 + 多端外壳（platform.idiom 分叉）
theme.json           shadcn cssVars 设计令牌（薄荷绿 / 深夜青灰，跟随系统外观）
nsh.json             应用配置、主题、窗口、capabilities
src/model.ts         Snapshot v2 数据契约、任务树、signal 状态、统计口径、tok() 令牌读取
src/ui.tsx           应用自己的样式组件层（nsh/base 只提供行为）
src/charts.tsx       图表：官方 nsh/base/plot 的 Plot + Pie + Line，悬停用 hoverLift/hoverDim + tooltipContent
src/pages/Today.tsx  今日页：分类条、任务树、右键菜单、内联加子任务、优先级、Checkbox、Progress、快速添加、FAB 卫星、Dialog/Sheet
src/pages/Stats.tsx  统计页：区间切换、绿色热力图、分类占比环形图、完成趋势折线图
src/pages/CalendarPage.tsx  月历页：nsh/base Calendar + 当日完成列表
src/pages/Settings.tsx      设置页：外观、进度色、WebDAV Switch/Input
src/pages/Tui.tsx    终端页：字符网格 + 键盘导航
App.test.tsx         手机 / 桌面两端的行为测试
shots.test.tsx       视觉回归：nsh test shots.test.tsx --target macos 产出 shots/*.png
```

## nsh 规范对齐

- **三层结构**：`nsh`（宿主元素）→ `nsh/base`（无样式行为组件）→ `src/ui.tsx`（应用样式层）→ 页面。
- **组件**：`Tabs/Tab`、`Toggle/ToggleGroup`、`Checkbox`、`Select`、`Calendar`、`Sheet`、`Dialog`、`ContextMenu`/`MenuItem`/`MenuSeparator`/`Submenu`、`ColorSwatch`、`Switch`、`Input`、`Progress`、`Tooltip` 均来自 `nsh/base`；图表用 `nsh/base/plot` 的 `Plot`/`Pie`/`Arc`/`Line`。图标用社区收录的 `nsh-icon` + `nsh-icon-lucide`（Lucide 线性图标），不再用字符充当图标。行为、焦点、无障碍、桌面弹层/手机 sheet 由组件负责。
- **外观照抄官方示例**：每个组件的 class 逐字取自 nsh.dev 对应元素的官方代码——
  - `Tabs`：`class="flex-row self-center gap-1 rounded-(--radius-lg) bg-muted p-1"` + `indicatorClass="inset-y-1 rounded-(--radius) bg-background"`，指示器即选中项的抬升面，与选中态同色；`self-center` 让导航在顶栏里垂直居中；
  - `Toggle/ToggleGroup` 分段：`aria-pressed:bg-background` + `group-aria-pressed:text-foreground`；
  - `Switch`：`trackClass="w-11 rounded-full bg-muted p-0.5 transition-colors checked:bg-primary"` + `thumbClass="size-5 ... checked:translate-x-5"`，标签在左用 `flex-row-reverse justify-between`；
  - `Checkbox`：`indicatorClass="size-5 ... rounded-md border-2 border-border checked:border-primary checked:bg-primary"`；
  - `Select`：`popupClass="rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"` + `backdropClass="bg-black/40"` + `itemClass="group rounded-md ... focus:bg-accent"`，`renderItem` 自绘颜色点，`group-selected:opacity-100` 显示勾；
  - `Input`：`border-input` + `focus-visible:ring-2 focus-visible:ring-ring` + `placeholder:text-muted-foreground`；编辑时 `selectTextOnFocus` 让整段标题选中，直接改写；
  - `Calendar`：`headerClass` / `rowClass` / `itemClass` 分区上样式，`renderItem` 按 `kind` 画星期、月份、年份、上/下月，有完成记录的日期打点；
  - `ContextMenu`（桌面右键 / 手机长按）：`trigger` 放被包住的任务卡，`popupClass="min-w-44 rounded-lg border border-border bg-popover p-1 shadow-lg"` + `backdropClass="bg-black/40"`，条目用 `MenuItem` 的 `class="flex-row items-center gap-2 rounded-md px-3 py-2 hover:bg-accent focus:bg-accent"`；
  - `Submenu`（右键里的二级菜单）：`trigger` 是一行 `View`，`back` 是手机 sheet 里那一行的返回；子项用 `MenuItem` 的 `checked` + `indicatorClass="w-4 opacity-0 checked:opacity-100"` 显示勾；
  - `Dialog`（桌面对话框）：`class="m-auto w-[460px] max-w-[92%] gap-3 rounded-2xl bg-card p-6"` + `backdropClass="bg-black/40"` + `animation="fade"`；桌面上它是覆盖窗口的透明层，弹层与背景层都由应用绘制；
  - `Tooltip`（悬停提示）：任何元素的 `tooltip` 属性挂一个 `Tooltip`；热力图格子用默认延迟提示当天完成数，图表则用 `open` 由应用控制，锚在数据点旁；
  - `ColorSwatch`：单独用时就是调色板的一枚色块，按下回报它的颜色——分类颜色只用 8 枚内置色板，不做自定义取色；选中的色块中点一枚居中的对钩（不是外圈 ring，外圈会和相邻色块糊在一起）；8 枚排成一行不换行，并按明暗从浅到深排序，色板本身就是一条梯度；色块与触发器都是圆角矩形（`rounded-[9px]` / `rounded-[10px]`，约边长的 1/3）；
  - `Popover`：点色块弹出色板，`popupStartingClass` / `popupEndingClass` 做淡入 + 下移 + 缩放的入场退场；选完一个色就 `open.set(false)` 收起；
  - `Icon`（nsh-icon）：`<Icon icon={Search} size={16} label="…" />`，颜色继承周围文字色，屏幕阅读器按 `label` 读；整套图标在 `src/ui.tsx` 的 `ICONS` 里登记。
- **图表**：用官方 `nsh/base/plot`——`Plot` 管数据、比例尺、指针命中、悬停件的动画与提示，marks 是它的子元素：
  - 环形图 = `Pie`，`innerRadius="62%"` 挖空成环，`hoverLift` 让指到的扇区抬起、`hoverDim` 让其余变淡（不是额外叠一个圆点）；
  - 折线图 = `Line`（`curve="natural"`）+ `Grid`，悬停竖线用 `crossLineClass`、点用 `dotClass`、气泡用 `tooltipContent`，都由 Plot 原生跟随指针；
  - 环形进度条 = `Arc`（底环 + 进度弧），比用 `border` 糊的圆更像进度。
- **令牌**：颜色用 `bg-primary` / `text-muted-foreground` 等 token class；需要计算值处用响应式 `token()`，不在 `style` 里写 CSS 变量。`theme.json` 的 `cssVars.theme` 定义 `radius` / `radius-lg`，供 `rounded-(--radius-lg)` 使用；`popover` 比 `card` 亮一档，弹层压在卡片上时层次分明。
- **响应式**：组件函数只运行一次；页面切换用 `<If when={page() === ...}>`，列表用 `<Each of={...}>` 按 key 复用行，任务数据用 `taskByUid(uid)` 在绑定里读，勾选态才会跟着变。
- **平台分叉**：`platform.idiom === "terminal" | "phone" | "mac"` 选择外壳；桌面顶栏常驻导航 + 新建待办入口，手机为底部 FAB（`onLongPress` 展开四卫星）；同一处交互在桌面用 `Dialog`、在手机用原生 `Sheet`。
- **布局**：所有页面共用 `CONTENT_DESKTOP`（`w-full px-6`）/ `CONTENT_PHONE`（`w-full px-5`），顶栏用同一组边距，导航与内容左右对齐；内容不限宽，贴着边距铺开。并排/堆叠按 `platform.idiom` 判断而不是 `md:` 断点（窗口变窄时 `md:` 的表现不直观）。
- **外观切换**：设置页用官方 `setColorScheme("light" | "dark")`，整窗（含原生控件）随之换色。

## 原型对照

原型 `doit-nsh-prototype.html` 是静态评审稿；本目录是真实 nsh 工程。四端均为今日 / 统计 / 月历 / 设置，无「记录」页。手机子任务按同级缩进卡片展示。

## 依赖与构建

```bash
nsh add github:huacnlee/nsh-icon     # 图标绘制（社区收录）
nsh add nsh-icon-lucide              # Lucide 图标集（只打包用到的）
```

两者带 Rust 源码，首次 `nsh check` 会编译（约 3–9 分钟）。若 `~/.nsh/target` 被系统沙箱拦住导致
`failed to remove file ... Operation not permitted`，用项目内目录：

```bash
CARGO_TARGET_DIR=$(pwd)/.rust-target nsh check
CARGO_TARGET_DIR=$(pwd)/.rust-target nsh test
```

### Web 构建需要能编译到 wasm 的 clang

`nsh run --target web` 会把运行时（含 app 的 nshm crate）编到 wasm32。`nsh-platform-web` 用 `std-zlib`
压缩资源，其中的 `zstd-sys` 要用 C 编译器编到 wasm，所以**必须有一个带 wasm 后端的 clang**。

macOS 自带的 `/usr/bin/clang`（Apple clang）**没有 wasm 后端**，会报：

```
error: unable to create target: 'No available targets are compatible with triple "wasm32-unknown-unknown"'
error: failed to run custom build command for `zstd-sys v2.2.0+zstd.1.6.0`
```

这不是本项目的问题：任何 nsh 0.7 应用的 web 目标都需要它，去掉 nsh-icon 也绕不开（zstd 由官方
`nsh-platform-web` 引入）。

**一次性安装**（Homebrew LLVM 是 keg-only，不污染系统 PATH）：

```bash
brew install llvm
```

**关键：配置必须写进 `~/.zshenv`，不能写 `~/.zshrc`。** `.zshrc` 只在**交互式** shell 加载，
而 IDE、编辑器里的运行按钮、脚本、`nsh` 的非交互式调用都读不到它——症状就是报错里仍然显示
`CC_wasm32_unknown_unknown = None`，看起来像“配了却没生效”。

```bash
cat >> ~/.zshenv <<'EOF'
if [ -x /opt/homebrew/opt/llvm/bin/clang ]; then
  export CC_wasm32_unknown_unknown="/opt/homebrew/opt/llvm/bin/clang"
  export AR_wasm32_unknown_unknown="/opt/homebrew/opt/llvm/bin/llvm-ar"
fi
EOF
```

Intel Mac 把 `/opt/homebrew` 换成 `/usr/local`。验证（非交互式也要能读到）：

```bash
zsh -c 'echo $CC_wasm32_unknown_unknown'   # 应输出 .../opt/llvm/bin/clang
/opt/homebrew/opt/llvm/bin/clang --print-targets | grep wasm32   # 应有一行 wasm32
```

之后 `nsh run . --target web` 正常启动，开发服务器在 `http://127.0.0.1:8790/`
（端口被占用时 nsh 会顺延，留意它打印的地址）。

> 如果换了 shell（fish/bash）或用了其他版本管理器，把同样两条 `export` 放进该 shell 的非交互式
> 启动文件里即可，变量名是 cc-rs 约定的 `CC_<target>` / `AR_<target>`（`-` 写成 `_`）。

之后 `nsh run . --target web` 正常启动，开发服务器默认在 `http://127.0.0.1:8790/`。

## 交互约定

- **今日页**只放今天该做的：未完成的 + 今天刚完成的（`isTodayTask`），更早的完成记录进统计页。
- **任务卡**：左边只有标题（15pt、垂直居中），右边依次是分类、优先级、子任务数、进度环、折叠箭头。桌面端顶栏不再有加号按钮：新建走底部快速添加栏，手机走 FAB。
- **进度环**：`Arc` 画的真环形；环小于 44pt 时环心挤不下百分比，就把它放到环右侧（`Ring` 自己判断），不硬塞。
- **加子任务**：右键 →「添加子任务」→ 父任务正下方插入一张内联卡片，左侧选优先级、中间输入、右侧显示继承来的分类（不可选，子任务与父任务同分类），回车或点「添加」即创建。
- **右键菜单**：添加子任务 / 设置优先级（子菜单）/ 设置分类（子菜单）/ 编辑待办… / 标记完成 / 收起展开 / 删除。
- **分类导航**：选中分类显示该分类自己的颜色（淡底 + 同色文字），切换时 `Tabs` 的指示器原生弹簧滑过去；分类名右键可改名换色或设为默认。
- **分类颜色**：只从 8 枚内置色里挑，色板按明暗从浅到深一行排开。输入框左侧的色块是当前色（圆角矩形），点开弹出色板，选中的那枚中心有对钩，选完弹层收起。色值只在 `CATEGORY_PALETTE` 定义一次，其他地方用 `paletteValue("薄荷绿")` 按色名取，重排色板不会改掉已有分类的颜色。
- **统计页**：热力图一色深浅（同一枚主色改不透明度）、分类占比环形图、完成趋势折线图；环形图划过时该扇区抬起、其余变淡，折线图有竖线与数据点，两者气泡都显示当前数值。

## 待办（进入生产前）

- WebDAV 同步目前是 UI 骨架与 toast，尚未接入真实 `fetch` 与 Snapshot v2 的 merge3 合并。
- 托盘、开机自启、应用内更新需要通过 Rust `ext/` 补齐。
- 快照持久化未接 `nsh/storage` 或文件系统。
- 种子数据里的历史完成记录是本地生成的假数据（固定随机种子），接入真实同步后由服务端下发。
