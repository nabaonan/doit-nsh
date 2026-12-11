// 视觉回归：真实平台上把关键界面截图到 shots/
// 无头运行（nsh test）下截图会失败，这里吞掉错误，只在 nsh test --target macos 时产出图片
import { open, test } from "nsh/test";
import { periodCells } from "./src/model";

async function shot(app: { screenshot: (p: string) => Promise<Uint8Array> }, path: string) {
  try {
    await app.screenshot(path);
  } catch {
    // 无头运行不绘制窗口，忽略
  }
}

test("桌面：今日页 / 优先级下拉 / 分类下拉", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await shot(app, "shots/desktop-today.png");

  await app.press("label:优先级");
  await shot(app, "shots/desktop-priority-open.png");
  await app.keyboard.press("escape");

  await app.press("label:分类");
  await shot(app, "shots/desktop-category-open.png");
  await app.keyboard.press("escape");
});

test("桌面：任务右键菜单", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("text:收集各部门数据");
  await shot(app, "shots/desktop-task-menu.png");
});

test("桌面：添加分类对话框（颜色选择卡）", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.press("label:添加分类");
  await shot(app, "shots/desktop-category-dialog.png");
  // 点开色板的弹层
  await app.press("label:选择颜色");
  await app.waitFor("text:分类颜色");
  await app.wait(250);
  await shot(app, "shots/desktop-color-popover.png");
  await app.keyboard.press("escape");
  await app.keyboard.press("escape");
});

test("桌面：分类胶囊右键菜单", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("label:分类 学习");
  await shot(app, "shots/desktop-category-menu.png");
});

test("桌面：新建分类并自选颜色", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.press("label:添加分类");
  await app.type("label:分类名称", "阅读");
  await app.press("label:选择颜色");
  await app.waitFor("label:珊瑚红");
  await app.press("label:珊瑚红");
  await app.press("保存");
  await app.waitFor("label:分类 阅读");
  await shot(app, "shots/desktop-category-added.png");
});

test("桌面：统计页（热力图 / 环形图 / 折线图）", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.press("统计");
  await shot(app, "shots/desktop-stats.png");

  // 悬停折线图：气泡应显示当天的完成数
  await app.hover("label:完成趋势折线图");
  await app.wait(200);
  await shot(app, "shots/desktop-stats-hover.png");

  // 悬停环形图：气泡应显示该分类的数量
  await app.hover("label:分类占比环形图");
  await app.wait(200);
  await shot(app, "shots/desktop-stats-donut-hover.png");

  // 悬停热力图：格子上的白色描边 + Plot 自带的提示气泡（三种区间一套画法）
  await app.hover("label:当月每日完成热力图");
  await app.wait(400);
  await shot(app, "shots/desktop-stats-heat-hover.png");

  // 当周：同一套画法，只是格子少
  await app.press("当周");
  await app.wait(300);
  await shot(app, "shots/desktop-stats-week.png");
  await app.hover("label:当周每日完成热力图");
  await app.wait(400);
  await shot(app, "shots/desktop-stats-week-hover.png");

  // 当年：GitHub 风格热力图（Plot + Cell 原生绘制）
  await app.press("当年");
  await app.wait(300);
  await shot(app, "shots/desktop-stats-year.png");
  await app.hover("label:当年每日完成热力图");
  await app.wait(400);
  await shot(app, "shots/desktop-stats-year-hover.png");
});

test("桌面：内联添加子任务卡片", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("text:制作汇报 PPT");
  await app.press("text:添加子任务");
  await app.waitFor("text:添加子任务…");
  await app.type("text:添加子任务…", "准备讲稿");
  await shot(app, "shots/desktop-inline-subtask.png");
});

test("桌面：右键菜单的优先级子菜单", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.rightClick("text:制作汇报 PPT");
  await app.hover("text:设置优先级");
  await app.wait(400);
  await shot(app, "shots/desktop-priority-submenu.png");
});

test("桌面：月历 / 设置 / 浅色主题", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.press("月历");
  await shot(app, "shots/desktop-calendar.png");

  await app.press("设置");
  await shot(app, "shots/desktop-settings.png");

  await app.press("薄荷绿");
  await shot(app, "shots/desktop-settings-light.png");
});

test("手机今日页截图", async () => {
  const app = await open("./App.tsx");
  await shot(app, "shots/phone-today.png");
});
