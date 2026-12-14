// 今日页：分类条、任务树、右键菜单、优先级、进度环、快速添加、FAB 卫星、对话框
import type { JSX } from "nsh";
import { Scroll, signal, Text, View } from "nsh";
import {
  Checkbox, Collapsible, ContextMenu, Dialog, Input, MenuItem, MenuSeparator, Select, Sheet, Submenu,
} from "nsh/base";
import { platform } from "nsh";
import {
  addCategory, addTask, CATEGORY_PALETTE, categoryColorValue, childrenOf, editTask, filter, fabOrbit,
  isTodayTask, liveTasks, page, paletteValue, PRIORITIES, removeTask, renameCategory, setCategoryColor,
  setTaskCategory, setTaskPriority, sheetNew, snap, taskByUid, todayLabel, todayProgress, toggleCollapse,
  toggleTask, toast, tok, urgentFirst, type Priority, type Task,
} from "../model";
import {
  Button, Chip, CategoryTabs, ColorField, CONTENT_DESKTOP, CONTENT_PHONE, ICONS,
  PAD_DESKTOP, PAD_PHONE, PriorityBadge, Ring, Symbol,
} from "../ui";

// ---------- 状态 ----------
const quickTitle = signal("");          // 底部快速添加的标题
const quickPrio = signal<Priority>("normal");
const quickCat = signal("工作");

const taskTitle = signal("");          // 新建待办对话框的标题
const taskPrio = signal<Priority>("normal");
const taskCat = signal("工作");
const taskParent = signal<string | null>(null);
const taskEditing = signal<string | null>(null);   // 非空 = 正在编辑某个任务

// 桌面端行内编辑：直接在任务卡标题位置改，不弹框（手机端继续用 Sheet）
const inlineEditUid = signal<string | null>(null);
const inlineEditText = signal("");

// 内联添加子任务：父任务正下方的那张卡片
const inlineParent = signal<string | null>(null);
const inlineTitle = signal("");
const inlinePrio = signal<Priority>("normal");

const catDialogOpen = signal(false);    // 分类对话框
const catEditing = signal<string | null>(null);  // null = 新建
const catName = signal("");
const catColor = signal(paletteValue("薄荷绿"));

// ---------- 统一样式 ----------
const FIELD = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";
const MENU_ITEM = "flex-row items-center gap-2 rounded-md px-3 py-2 hover:bg-accent focus:bg-accent active:bg-accent";
const MENU_TEXT = "text-sm text-popover-foreground";
const POPUP = "rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md transition-all";
// 下拉弹层的入场/退场：淡入 + 轻微下移与缩放，关闭时反过来
const POPUP_START = "opacity-0 -translate-y-1 scale-95";
const POPUP_END = "opacity-0 -translate-y-1 scale-95";
const ITEM = "group rounded-md px-2 py-1.5 text-sm focus:bg-accent focus:text-accent-foreground disabled:opacity-50";

const FALLBACK_TASK: Task = {
  uid: "", parentUid: null, title: "", category: "", priority: "none", done: false,
  completedAt: null, createdAt: "", updatedAt: "", sortOrder: 0,
};

function rootsForFilter(): Task[] {
  const f = filter();
  let list = liveTasks().filter((t) => t.parentUid === null && isTodayTask(t));
  if (f !== "all") list = list.filter((t) => t.category === f);
  if (urgentFirst()) {
    const rank = (t: Task) => (t.priority === "urgent" ? 0 : 1);
    list = list.slice().sort((a, b) => rank(a) - rank(b));
  }
  return list;
}

// ---------- 交互 ----------
/** 选中分类后，新建待办默认归入这个分类 */
function selectFilter(name: string) {
  filter.set(name);
  if (name !== "all") quickCat.set(name);
}

/** 新建待办：根任务走对话框；子任务直接在父任务下面以卡片形式加 */
export function openNewTask(parentUid: string | null = null) {
  if (parentUid) {
    inlineParent.set(parentUid);
    inlineTitle.set("");
    inlinePrio.set(quickPrio());
    return;
  }
  taskEditing.set(null);
  taskParent.set(null);
  taskTitle.set("");
  taskPrio.set(quickPrio());
  taskCat.set(quickCat());
  sheetNew.set(true);
}

/** 编辑已有任务：手机端弹 Sheet，桌面端直接在卡片里行内编辑 */
function openEditTask(uid: string) {
  const t = taskByUid(uid);
  if (!t) return;
  if (platform.desktop === false) {
    taskEditing.set(uid);
    taskParent.set(null);
    taskTitle.set(t.title);
    taskPrio.set(t.priority);
    taskCat.set(t.category);
    sheetNew.set(true);
    return;
  }
  inlineEditUid.set(uid);
  inlineEditText.set(t.title);
}

/** 行内编辑提交：只改标题，分类与优先级保持原值（右键菜单里另有入口可改） */
function commitInlineEdit(uid: string) {
  const title = inlineEditText().trim();
  const t = taskByUid(uid);
  if (title && t) editTask(uid, title, t.category, t.priority);
  inlineEditUid.set(null);
}

function saveTask() {
  const title = taskTitle().trim();
  if (!title) return;
  const editing = taskEditing();
  if (editing) editTask(editing, title, taskCat(), taskPrio());
  else addTask(title, taskCat(), taskPrio(), taskParent());
  taskTitle.set("");
  taskEditing.set(null);
  taskParent.set(null);
  sheetNew.set(false);
}

function openCatDialog(editing: string | null) {
  catEditing.set(editing);
  catName.set(editing ?? "");
  // 新建时选第一枚还没被占用的内置色；全都占用了就回到色板第一枚
  const used = snap().categories.map((c) => c.color);
  const free = CATEGORY_PALETTE.find((c) => !used.includes(c.value)) ?? CATEGORY_PALETTE[0];
  catColor.set(editing ? categoryColorValue(editing) : free.value);
  catDialogOpen.set(true);
}

function saveCategory() {
  const name = catName().trim();
  if (!name) return;
  const editing = catEditing();
  if (editing) {
    renameCategory(editing, name);
    setCategoryColor(name, catColor());
    toast("分类已更新");
  } else {
    addCategory(name, catColor());
  }
  catDialogOpen.set(false);
}

// ---------- 单个任务卡：父子各自独立卡片，按层级缩进 ----------
function TaskCard(props: { uid: string; depth: number }) {
  const t = () => taskByUid(props.uid) ?? FALLBACK_TASK;
  const kids = () => childrenOf(props.uid).filter(isTodayTask);
  const hasKids = () => kids().length > 0;
  const isPhone = platform.desktop === false;

  // 勾选框：有子任务的父任务只读，状态跟着子任务走（全完成打勾 / 部分完成半选 / 没完成留空）
  // 用全部子任务推导，而不是 todayKids：已完成但不在今天的那几个也得算进去，
  // 否则子任务做完后父任务会突然变成「可勾选」，和“取决于子任务”矛盾。
  const allKids = () => childrenOf(props.uid);
  const hasAnyKid = () => allKids().length > 0;
  const kidDone = () => allKids().filter((k) => k.done).length;
  const checkChecked = () => hasAnyKid() ? (kidDone() > 0 && kidDone() === allKids().length) : t().done;
  const checkMixed = () => hasAnyKid() && kidDone() > 0 && kidDone() < allKids().length;

  const card = (
    <View
      class={`rounded-(--radius) border bg-card px-3 py-2.5 flex-row items-center gap-3 active:opacity-80 ${
        inlineEditUid() === props.uid && !isPhone ? "border-primary" : "border-border"
      }`}
      style={{ marginLeft: props.depth * (isPhone ? 14 : 26), minHeight: 52 }}
    >
      {/* 有子任务的父任务 = 只读汇总（淡、不可点）；子任务 = 真能勾的框（清晰的边） */}
      <Checkbox
        checked={checkChecked()}
        indeterminate={checkMixed()}
        disabled={hasAnyKid()}
        onChange={() => toggleTask(props.uid)}
        accessibilityLabel={hasAnyKid() ? `${t().title} 由子任务决定` : `勾选 ${t().title}`}
        indicatorClass="size-5 items-center justify-center rounded-md border-2 border-muted-foreground transition-colors checked:border-primary checked:bg-primary indeterminate:border-primary indeterminate:bg-primary disabled:border-border disabled:opacity-60"
        indicator={
          <>
            <If when={checkChecked()}>
              <Symbol icon={ICONS.check} size={12} class="text-primary-foreground" />
            </If>
            <If when={checkMixed()}>
              <View class="h-0.5 w-2.5 rounded-full bg-primary-foreground" />
            </If>
          </>
        }
      />
      {/* 左侧只有标题：桌面右键编辑时原地变成输入框，未编辑时垂直居中、字号放大 */}
      <View class="flex-1 min-w-0 justify-center" onPress={() => hasKids() && toggleCollapse(props.uid)}>
        <If when={inlineEditUid() === props.uid && !isPhone}>
          <Input
            value={inlineEditText()}
            onChange={({ value }) => inlineEditText.set(value)}
            onSubmit={() => commitInlineEdit(props.uid)}
            onBlur={() => { if (inlineEditUid() === props.uid) commitInlineEdit(props.uid); }}
            onKeyPress={({ key }) => { if (key === "Escape") inlineEditUid.set(null); }}
            placeholder="待办标题"
            accessibilityLabel="行内编辑待办"
            autoFocus
            selectTextOnFocus
            class="h-8 w-full rounded-md border border-input bg-transparent px-2 text-[15px] font-semibold text-foreground focus-visible:border-input focus-visible:ring-0"
          />
        </If>
        <If when={inlineEditUid() !== props.uid || isPhone}>
          <Text
            class="text-[15px] font-semibold leading-snug"
            style={{
              color: t().done ? tok("muted-foreground") : tok("foreground"),
              textDecorationLine: t().done ? "line-through" : "none",
            }}
          >
            {t().title}
          </Text>
        </If>
      </View>
      {/* 右侧：分类、优先级、折叠（进度环已去掉，父子任务保持等高） */}
      <View class="flex-row items-center gap-2.5 shrink-0 pr-0.5">
        <View class="flex-row items-center gap-1.5">
          <View class="w-2 h-2 rounded-full" style={{ backgroundColor: categoryColorValue(t().category) }} />
          <Text class="text-[11px] text-muted-foreground">{t().category}</Text>
        </View>
        <PriorityBadge priority={t().priority} />
        <If when={hasKids()}>
          <View
            role="button" accessibilityLabel="展开收起"
            onPress={() => toggleCollapse(props.uid)}
            class="size-6 rounded-md items-center justify-center active:opacity-70"
          >
            <Symbol
              icon={t().collapsed ? ICONS.chevronRight : ICONS.chevronDown}
              size={14}
              class="text-muted-foreground"
            />
          </View>
        </If>
      </View>
    </View>
  );

  return (
    <View>
      {/* 卡片与内联添加用一个 gap 容器；折叠区放外面，收起时零高不占间距 */}
      <View class="gap-2">
      {/* 桌面端右键 / 手机端长按 → 应用自己的菜单 */}
      <ContextMenu
        margin={8}
        popupClass="min-w-44 rounded-lg border border-border bg-popover p-1 shadow-lg"
        backdropClass="bg-black/40"
        trigger={card}
      >
        <MenuItem class={MENU_ITEM} onSelect={() => openNewTask(props.uid)}>
          <Text class={MENU_TEXT}>添加子任务</Text>
        </MenuItem>
        <Submenu
          trigger={<View class={MENU_ITEM}><Text class={MENU_TEXT}>设置优先级</Text></View>}
          back={<View class={MENU_ITEM}><Text class={MENU_TEXT}>设置优先级</Text></View>}
        >
          {PRIORITIES.map((p) => (
            <MenuItem
              class={MENU_ITEM}
              checked={t().priority === p.key}
              indicatorClass="w-4 opacity-0 checked:opacity-100"
              indicator={<Symbol icon={ICONS.check} size={13} class="text-primary" />}
              onSelect={() => setTaskPriority(props.uid, p.key)}
            >
              <View class="flex-row items-center gap-2">
                <View class="w-2 h-2 rounded-full" style={{ backgroundColor: tok(p.token) }} />
                <Text class={MENU_TEXT}>{p.label}</Text>
              </View>
            </MenuItem>
          ))}
        </Submenu>
        <Submenu
          trigger={<View class={MENU_ITEM}><Text class={MENU_TEXT}>设置分类</Text></View>}
          back={<View class={MENU_ITEM}><Text class={MENU_TEXT}>设置分类</Text></View>}
        >
          {snap().categories.map((c) => (
            <MenuItem
              class={MENU_ITEM}
              checked={t().category === c.name}
              indicatorClass="w-4 opacity-0 checked:opacity-100"
              indicator={<Symbol icon={ICONS.check} size={13} class="text-primary" />}
              onSelect={() => setTaskCategory(props.uid, c.name)}
            >
              <View class="flex-row items-center gap-2">
                <View class="w-2 h-2 rounded-full" style={{ backgroundColor: categoryColorValue(c.name) }} />
                <Text class={MENU_TEXT}>{c.name}</Text>
              </View>
            </MenuItem>
          ))}
        </Submenu>
        <MenuSeparator class="my-1 h-px bg-border" />
        <MenuItem class={MENU_ITEM} onSelect={() => openEditTask(props.uid)}>
          <Text class={MENU_TEXT}>编辑待办…</Text>
        </MenuItem>
        <If when={!hasKids()}>
          <MenuItem class={MENU_ITEM} onSelect={() => toggleTask(props.uid)}>
            <Text class={MENU_TEXT}>{t().done ? "标记为未完成" : "标记为完成"}</Text>
          </MenuItem>
        </If>
        <MenuSeparator class="my-1 h-px bg-border" />
        <MenuItem class={MENU_ITEM} onSelect={() => removeTask(props.uid)}>
          <Text class="text-sm text-destructive">删除</Text>
        </MenuItem>
      </ContextMenu>
      {/* 添加子任务：父任务正下方的一张内联卡片 */}
      <If when={inlineParent() === props.uid}>
        <InlineAddCard uid={props.uid} depth={props.depth + 1} />
      </If>
      </View>
      <If when={hasKids()}>
        <Collapsible
          open={!t().collapsed}
          reveal
          revealSpring={{ stiffness: 380, damping: 34, mass: 0.9 }}
          content={
            <View class="gap-2 pt-2">
              <Each of={kids()}>{(kid) => <TaskCard uid={kid().uid} depth={props.depth + 1} />}</Each>
            </View>
          }
        />
      </If>
    </View>
  );
}

// ---------- 内联添加子任务：和加父任务一样，左侧优先级、右侧继承的分类 ----------
function InlineAddCard(props: { uid: string; depth: number }) {
  const parent = () => taskByUid(props.uid);
  const isPhone = platform.desktop === false;
  const submit = () => {
    const title = inlineTitle().trim();
    if (!title) return;
    addTask(title, parent()?.category ?? quickCat(), inlinePrio(), props.uid);
    inlineTitle.set("");
    inlineParent.set(null);
  };
  return (
    <View
      class="rounded-(--radius) border border-primary bg-card px-3 py-2 flex-row items-center gap-2"
      style={{ marginLeft: props.depth * (isPhone ? 14 : 26) }}
    >
      <PrioritySelect value={inlinePrio()} onChange={(p) => inlinePrio.set(p)} widthClass="w-[96px]" />
      <View class="flex-1 min-w-0">
        <Input
          value={inlineTitle()}
          onChange={({ value }) => inlineTitle.set(value)}
          onSubmit={submit}
          placeholder="添加子任务…"
          returnKeyType="done"
          accessibilityLabel="添加子任务"
          class="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-input focus-visible:ring-0"
        />
      </View>
      {/* 子任务与父任务同分类，这里只显示继承来的分类，不可选 */}
      <View class="h-9 px-2.5 rounded-md border border-border bg-muted flex-row items-center gap-1.5">
        <View class="w-2 h-2 rounded-full" style={{ backgroundColor: categoryColorValue(parent()?.category ?? "") }} />
        <Text class="text-xs text-muted-foreground">{parent()?.category ?? ""}</Text>
      </View>
      <Button title="添加" variant="primary" small onPress={submit} />
    </View>
  );
}

// ---------- 分类导航：官方 Tabs，指示器是选中分类自己的颜色，切换时弹簧滑过去 ----------
function CategoryChips(props: { pad: string }) {
  const items = () => [
    { key: "all", label: "全部", color: tok("muted-foreground") },
    ...snap().categories.map((c) => ({ key: c.name, label: c.name, color: categoryColorValue(c.name) })),
  ];
  // 选中项的颜色即指示器颜色：选「全部」用中性色
  const selectedColor = () => {
    const f = filter();
    return f === "all" ? tok("muted-foreground") : categoryColorValue(f);
  };
  return (
    <Scroll horizontal class="py-2" style={{ flexGrow: 0 }}>
      <View class={`flex-row gap-2 items-center ${props.pad}`}>
        <CategoryTabs
          items={items()}
          value={filter()}
          selectedColor={selectedColor()}
          onChange={(v) => selectFilter(v)}
          menu={(key, tab) => (
            <ContextMenu
              margin={8}
              popupClass="min-w-40 rounded-lg border border-border bg-popover p-1 shadow-lg"
              backdropClass="bg-black/40"
              trigger={tab}
            >
              <MenuItem class={MENU_ITEM} onSelect={() => openCatDialog(key)}>
                <Text class={MENU_TEXT}>修改名称与颜色…</Text>
              </MenuItem>
              <MenuItem
                class={MENU_ITEM}
                onSelect={() => {
                  selectFilter(key);
                  toast(`新建待办将默认归入「${key}」`);
                }}
              >
                <Text class={MENU_TEXT}>设为默认分类</Text>
              </MenuItem>
            </ContextMenu>
          )}
        />
        <Chip label="添加分类" icon={ICONS.plus} dashed accessibilityLabel="添加分类" onPress={() => openCatDialog(null)} />
      </View>
    </Scroll>
  );
}

// ---------- 下拉触发器（完全照官方 Select 示例的 trigger 写法） ----------
// 官方：class="h-9 flex-row items-center justify-between rounded-md border border-input px-3
//        hover:bg-accent active:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
// dot 传解析好的 CSS 颜色
function SelectTrigger(props: { title: string; dot?: string; widthClass?: string }) {
  return (
    <View
      class={`h-9 flex-row items-center justify-between gap-2 rounded-md border border-input px-3 hover:bg-accent active:bg-accent focus-visible:ring-2 focus-visible:ring-ring ${props.widthClass ?? ""}`}
    >
      <View class="flex-row items-center gap-1.5 min-w-0">
        <If when={!!props.dot}>
          <View class="w-2 h-2 rounded-full" style={{ backgroundColor: props.dot ?? "transparent" }} />
        </If>
        <Text class="text-xs text-foreground line-clamp-1">{props.title}</Text>
      </View>
      <Symbol icon={ICONS.chevronDown} size={13} class="text-muted-foreground" />
    </View>
  );
}

/** 优先级下拉（主题色点） */
function PrioritySelect(props: { value: Priority; onChange: (p: Priority) => void; widthClass?: string }) {
  const prioItems = PRIORITIES.map((p) => ({ value: p.key, title: p.label }));
  const prioOf = (key: string) => PRIORITIES.find((p) => p.key === key) ?? PRIORITIES[0];
  return (
    <Select
      items={prioItems}
      value={props.value}
      onChange={({ value }) => { if (value) props.onChange(value as Priority); }}
      accessibilityLabel="优先级"
      class={props.widthClass ?? "w-[104px]"}
      popupClass={POPUP}
      popupStartingClass={POPUP_START}
      popupEndingClass={POPUP_END}
      backdropClass="bg-black/40"
      itemClass={ITEM}
      trigger={<SelectTrigger title={prioOf(props.value).label} dot={tok(prioOf(props.value).token)} widthClass="w-full" />}
      renderItem={(item) => (
        <View class="flex-row items-center gap-2">
          <View class="w-2 h-2 rounded-full" style={{ backgroundColor: tok(prioOf(item.value).token) }} />
          <Text class="flex-1 text-sm text-popover-foreground">{item.title}</Text>
          <View class="w-4 items-center opacity-0 group-selected:opacity-100"><Symbol icon={ICONS.check} size={13} class="text-primary" /></View>
        </View>
      )}
    />
  );
}

/** 分类下拉（分类色点） */
function CategorySelect(props: { value: string; onChange: (c: string) => void; widthClass?: string }) {
  const catItems = snap().categories.map((c) => ({ value: c.name, title: c.name }));
  return (
    <Select
      items={catItems}
      value={props.value}
      onChange={({ value }) => { if (value) props.onChange(value); }}
      accessibilityLabel="分类"
      class={props.widthClass ?? "w-[116px]"}
      popupClass={POPUP}
      popupStartingClass={POPUP_START}
      popupEndingClass={POPUP_END}
      backdropClass="bg-black/40"
      itemClass={ITEM}
      trigger={<SelectTrigger title={props.value} dot={categoryColorValue(props.value)} widthClass="w-full" />}
      renderItem={(item) => (
        <View class="flex-row items-center gap-2">
          <View class="w-2 h-2 rounded-full" style={{ backgroundColor: categoryColorValue(item.value) }} />
          <Text class="flex-1 text-sm text-popover-foreground">{item.title}</Text>
          <View class="w-4 items-center opacity-0 group-selected:opacity-100"><Symbol icon={ICONS.check} size={13} class="text-primary" /></View>
        </View>
      )}
    />
  );
}

function QuickAdd() {
  return (
    // 只高亮最外层容器，内部输入框不再画聚焦光环
    <View class="flex-row items-center gap-2 rounded-(--radius) border border-primary bg-card px-3 py-2">
      <PrioritySelect value={quickPrio()} onChange={(p) => quickPrio.set(p)} />
      <View class="flex-1 min-w-0">
        <QuickInput
          value={quickTitle()}
          onChange={(v) => quickTitle.set(v)}
          onSubmit={() => {
            addTask(quickTitle(), quickCat(), quickPrio());
            quickTitle.set("");
          }}
          placeholder="添加待办，回车快速创建…"
          accessibilityLabel="快速添加待办"
        />
      </View>
      <CategorySelect value={quickCat()} onChange={(c) => quickCat.set(c)} />
    </View>
  );
}

function QuickInput(props: { value: string; onChange: (v: string) => void; onSubmit: () => void; placeholder: string; accessibilityLabel?: string }) {
  return (
    <Input
      value={props.value}
      onChange={({ value }) => props.onChange(value)}
      onSubmit={() => props.onSubmit()}
      placeholder={props.placeholder}
      accessibilityLabel={props.accessibilityLabel}
      returnKeyType="done"
      class="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-input focus-visible:ring-0"
    />
  );
}

// ---------- 手机 FAB 与四卫星 ----------
export function FabOrbit() {
  return (
    <View class="absolute bottom-6 left-0 right-0 items-center">
      <View class="items-center gap-3">
        <If when={fabOrbit()}>
          <View class="items-center gap-2 transition-all">
            <Satellite label="添加分类" icon={ICONS.plus} onPress={() => { fabOrbit.set(false); openCatDialog(null); }} />
            <View class="flex-row gap-3">
              <Satellite label="月视图" icon={ICONS.calendar} onPress={() => { fabOrbit.set(false); page.set("calendar"); }} />
              <Satellite label="热力图" icon={ICONS.heat} onPress={() => { fabOrbit.set(false); page.set("stats"); }} />
              <Satellite label="设置" icon={ICONS.settings} onPress={() => { fabOrbit.set(false); page.set("settings"); }} />
            </View>
          </View>
        </If>
        <View
          role="button" accessibilityLabel="轻点新建，长按展开导航"
          onPress={() => { if (fabOrbit()) fabOrbit.set(false); else openNewTask(null); }}
          onLongPress={() => fabOrbit.set(true)}
          class="w-16 h-16 rounded-full bg-primary items-center justify-center transition-transform active:scale-95"
        >
          <Symbol
            icon={fabOrbit() ? ICONS.close : ICONS.plus}
            size={fabOrbit() ? 26 : 28}
            class="text-primary-foreground"
          />
        </View>
        <Text class="text-[10px] text-muted-foreground">{fabOrbit() ? "点空白处或再按一下收起" : "轻点新建 · 长按展开"}</Text>
      </View>
    </View>
  );
}

function Satellite(props: { label: string; icon: string; onPress: () => void }) {
  return (
    <View onPress={props.onPress} role="button" class="items-center gap-1">
      <View class="w-12 h-12 rounded-full bg-card border border-border items-center justify-center transition-transform active:scale-95">
        <Symbol icon={props.icon} size={20} class="text-primary" />
      </View>
      <Text class="text-[10px] text-muted-foreground">{props.label}</Text>
    </View>
  );
}

// ---------- 新建 / 编辑待办：桌面用 Dialog，手机用原生 Sheet ----------
function TaskDialogBody() {
  const editing = () => taskEditing();
  const parentTitle = () => {
    const p = taskParent();
    return p ? (taskByUid(p)?.title ?? "") : "";
  };
  const heading = () => (editing() ? "编辑待办" : taskParent() ? "添加子任务" : "添加待办");
  const sub = () => (
    editing() ? "改改标题、分类或优先级。" :
    taskParent() ? `归属于「${parentTitle()}」` :
    "输入一个动作，剩下的交给清单。"
  );
  return (
    <View class="gap-3">
      <View class="gap-1">
        <Text class="text-lg font-bold text-foreground">{heading()}</Text>
        <Text class="text-xs text-muted-foreground">{sub()}</Text>
      </View>
      <Input
        value={taskTitle()}
        onChange={({ value }) => taskTitle.set(value)}
        onSubmit={saveTask}
        placeholder="比如：给妈妈回个电话"
        accessibilityLabel="待办标题"
        selectTextOnFocus={!!editing()}
        autoFocus
        returnKeyType="done"
        class={FIELD}
      />
      <View class="flex-row gap-2">
        <View class="flex-1 min-w-0">
          <PrioritySelect value={taskPrio()} onChange={(p) => taskPrio.set(p)} widthClass="w-full" />
        </View>
        <View class="flex-1 min-w-0">
          <CategorySelect value={taskCat()} onChange={(c) => taskCat.set(c)} widthClass="w-full" />
        </View>
      </View>
      <View class="flex-row gap-2 justify-end">
        <Button title="取消" onPress={() => { sheetNew.set(false); taskEditing.set(null); }} />
        <Button title="保存" variant="primary" onPress={saveTask} />
      </View>
    </View>
  );
}

export function NewTaskSheet() {
  const isPhone = platform.desktop === false;
  if (isPhone) {
    return (
      <Sheet
        open={sheetNew()}
        onOpenChange={({ open }) => sheetNew.set(open)}
        grabber
        closeOnSwipe
        accessibilityLabel="添加待办"
        popupClass="rounded-t-2xl bg-card p-5"
        backdropClass="bg-black/40"
      >
        <TaskDialogBody />
      </Sheet>
    );
  }
  // 桌面端：官方 Dialog —— 透明层覆盖窗口，弹层与背景层都由应用绘制
  return (
    <Dialog
      open={sheetNew()}
      onOpenChange={({ open }) => sheetNew.set(open)}
      accessibilityLabel="添加待办"
      class="m-auto w-[440px] max-w-[92%] gap-3 rounded-2xl bg-card p-6"
      backdropClass="bg-black/40"
    >
      <TaskDialogBody />
    </Dialog>
  );
}

// ---------- 分类对话框：桌面用 Dialog，手机用原生 Sheet ----------
function CategoryDialogBody() {
  const editing = () => catEditing();
  return (
    <View class="gap-4">
      <View class="gap-1">
        <Text class="text-lg font-bold text-foreground">{editing() ? "编辑分类" : "添加分类"}</Text>
        <Text class="text-xs text-muted-foreground">
          {editing() ? "改个名字，或给它换个颜色。" : "分类会带着颜色出现在清单和统计里。"}
        </Text>
      </View>
      {/* 颜色块在输入框左侧，点开弹出色板 */}
      <ColorField value={catColor()} onChange={(c) => catColor.set(c)}>
        <Input
          value={catName()}
          onChange={({ value }) => catName.set(value)}
          placeholder="分类名称"
          accessibilityLabel="分类名称"
          returnKeyType="done"
          class={FIELD}
        />
      </ColorField>
      <View class="flex-row gap-2 justify-end">
        <Button title="取消" onPress={() => catDialogOpen.set(false)} />
        <Button title="保存" variant="primary" onPress={saveCategory} />
      </View>
    </View>
  );
}

function CategoryDialog() {
  const isPhone = platform.desktop === false;
  if (isPhone) {
    return (
      <Sheet
        open={catDialogOpen()}
        onOpenChange={({ open }) => catDialogOpen.set(open)}
        grabber
        closeOnSwipe
        accessibilityLabel="添加分类"
        popupClass="rounded-t-2xl bg-card p-5"
        backdropClass="bg-black/40"
      >
        <CategoryDialogBody />
      </Sheet>
    );
  }
  return (
    <Dialog
      open={catDialogOpen()}
      onOpenChange={({ open }) => catDialogOpen.set(open)}
      accessibilityLabel="添加分类"
      class="m-auto w-[460px] max-w-[92%] gap-3 rounded-2xl bg-card p-6"
      backdropClass="bg-black/40"
    >
      <CategoryDialogBody />
    </Dialog>
  );
}

// ---------- 页面主体 ----------
export function TodayPage(props: { phone: boolean }) {
  const ov = () => todayProgress();
  const roots = () => rootsForFilter();
  const pad = props.phone ? CONTENT_PHONE : CONTENT_DESKTOP;
  return (
    <View class="flex-1 min-h-0">
      <If when={props.phone}>
        <View class="px-5 pt-1 gap-1">
          <Text class="text-[10px] tracking-widest text-muted-foreground">{todayLabel()}</Text>
          <View class="flex-row items-center gap-3">
            <Text class="text-3xl font-semibold text-foreground">今日</Text>
            <View class="flex-1" />
            <View
              role="button" onPress={() => urgentFirst.set(!urgentFirst())}
              class="px-2 py-1 rounded-full border border-destructive"
            >
              <Symbol icon={ICONS.flag} size={11} class="text-destructive" />
              <Text class="text-[10px] font-bold text-destructive">{urgentFirst() ? "紧急优先" : "紧急"}</Text>
            </View>
            <Ring pct={ov().pct} size={48} />
          </View>
          <Text class="text-xs text-muted-foreground">
            {`${roots().filter((t) => !t.done).length} 件事，慢慢来。`}
          </Text>
        </View>
      </If>
      <CategoryChips pad={props.phone ? PAD_PHONE : PAD_DESKTOP} />
      <Scroll class="flex-1">
        <View class={`${pad} gap-2 pb-6`}>
          <Each of={roots()}>{(t) => <TaskCard uid={t().uid} depth={0} />}</Each>
          <If when={roots().length === 0}>
            <View class="py-10 items-center">
              <Text class="text-sm text-muted-foreground">这个分类今天没有待办，歇口气～</Text>
            </View>
          </If>
        </View>
      </Scroll>
      <If when={!props.phone}>
        <View class={`${pad} pb-4`}><QuickAdd /></View>
      </If>
      <If when={props.phone}>
        <FabOrbit />
      </If>
      <NewTaskSheet />
      <CategoryDialog />
    </View>
  );
}
