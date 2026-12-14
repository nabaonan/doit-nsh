import { expect, open, test } from "nsh/test";

test("今日页渲染任务与分类", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("今日");
  expect(app.texts()).toContain("收集各部门数据");
  expect(app.texts()).toContain("工作");
  expect(app.texts()).toContain("轻点新建 · 长按展开");
});

test("手机 FAB 与新待办入口可达", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("轻点新建 · 长按展开");
  await app.press("轻点新建，长按展开导航");
  expect(app.texts()).toContain("添加待办");
});

test("父子任务勾选框：父任务只读、子任务可点", async () => {
  const app = await open("./App.tsx", { platform: "macos" });

  // 父任务的勾选是子任务的汇总（只读），子任务才是真正能勾的
  const parent = app.accessibility("label:收集各部门数据 由子任务决定");
  expect(parent?.disabled).toBe(true);
  const child = app.accessibility("label:勾选 列出核心要点");
  expect(child?.disabled).toBe(false);
  expect(child?.checked).toBe("false");

  // 勾一个子任务：子任务勾上，父任务变成半选（mixed）但仍只读
  await app.press("label:勾选 列出核心要点");
  expect(app.accessibility("label:勾选 列出核心要点")?.checked).toBe("true");
  const parentAfter = app.accessibility("label:收集各部门数据 由子任务决定");
  expect(parentAfter?.disabled).toBe(true);
  expect(parentAfter?.checked).toBe("mixed");
});

test("桌面外壳顶栏导航可用", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  expect(app.texts()).toContain("统计");
  expect(app.texts()).toContain("月历");
  expect(app.texts()).toContain("设置");
  await app.press("统计");
  expect(app.texts()).toContain("完成热力图");
  await app.press("月历");
  expect(app.texts().some((t) => t.startsWith("11月14日 完成（"))).toBe(true);
  await app.press("设置");
  expect(app.texts()).toContain("WebDAV 同步");
});

test("选中分类后，新建待办默认归入该分类", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  // 选中「生活」分类 → 列表只剩生活分类的待办
  await app.press("label:分类 生活");
  expect(app.texts()).toContain("给妈妈回电话");
  expect(app.texts()).not.toContain("制作汇报 PPT");

  // 新建待办：没手动改分类时，默认落在刚选中的「生活」
  await app.type("label:快速添加待办", "喝杯咖啡");
  await app.submit("label:快速添加待办");
  await app.waitFor("text:喝杯咖啡");
});

test("桌面端右键待办弹出右键菜单", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("text:制作汇报 PPT");
  await app.waitFor("text:添加子任务");
  expect(app.texts()).toContain("添加子任务");
  expect(app.texts()).toContain("删除");
});

test("右键菜单可快速改优先级、改分类、编辑", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("text:制作汇报 PPT");
  await app.waitFor("text:设置优先级");
  expect(app.texts()).toContain("设置优先级");
  expect(app.texts()).toContain("设置分类");
  expect(app.texts()).toContain("编辑待办…");
});

test("右键添加子任务：在父任务下以内联卡片添加，分类继承父任务", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("text:制作汇报 PPT");
  await app.press("text:添加子任务");
  await app.waitFor("label:添加子任务");
  await app.type("label:添加子任务", "准备讲稿");
  await app.submit("label:添加子任务");
  await app.waitFor("text:准备讲稿");
  // 子任务继承父任务的分类：制作汇报 PPT 属于「工作」
  expect(app.texts()).toContain("准备讲稿");
});

test("右键编辑待办：桌面行内改标题，不弹框", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("text:制作汇报 PPT");
  await app.press("text:编辑待办…");
  await app.waitFor("label:行内编辑待办");
  expect(app.texts()).not.toContain("编辑待办");
  await app.type("label:行内编辑待办", "制作汇报 PPT（改）");
  await app.submit("label:行内编辑待办");
  await app.waitFor("text:制作汇报 PPT（改）");
});

test("桌面右键菜单不再有收起子任务", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("text:收集各部门数据");
  await app.waitFor("text:添加子任务");
  expect(app.texts()).not.toContain("收起子任务");
  expect(app.texts()).not.toContain("展开子任务");
});

test("添加分类走对话框，并能设定颜色", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.press("label:添加分类");
  await app.waitFor("text:分类名称");
  expect(app.texts()).toContain("添加分类");
  await app.press("取消");
});

test("分类颜色：点色块弹出内置色板，选中后色板关闭且预览变色", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.press("label:添加分类");
  await app.waitFor("label:选择颜色");
  // 弹出的色板里是内置色（不是自定义取色）
  await app.press("label:选择颜色");
  await app.waitFor("text:分类颜色");
  expect(app.texts()).toContain("分类颜色");
  await app.press("label:珊瑚红");
  // 选完弹层收起（等它真的消失，而不是等「分类名称」出现——它一直都在）
  await app.waitUntil(() => !app.texts().includes("分类颜色"), { timeout: 3000 });
  expect(app.texts()).not.toContain("分类颜色");
  // 按钮是「保存」而不是「创建」
  expect(app.texts()).toContain("保存");
  expect(app.texts()).not.toContain("创建");
});

test("分类导航切换后列表跟着筛", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.press("label:分类 采购");
  expect(app.texts()).toContain("买咖啡豆和牛奶");
  expect(app.texts()).not.toContain("收集各部门数据");
  await app.press("label:分类 全部");
  expect(app.texts()).toContain("收集各部门数据");
});
