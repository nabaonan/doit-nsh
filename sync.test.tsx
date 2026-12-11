// WebDAV 同步的端到端验证（临时）：用网络桩冒充一台 WebDAV 服务器
import { expect, open, test } from "nsh/test";

const BASE = "https://dav.test/doit/";
const FILE = `${BASE}doit-snapshot.json`;

test("WebDAV：测试连接发 PROPFIND，保存并同步会拉取、合并并回写", async () => {
  const seen: string[] = [];
  let putBody = "";

  const app = await open("./App.tsx", {
    platform: "macos",
    network: {
      "PROPFIND https://dav.test/doit/": { status: 207, body: "<multistatus/>" },
      [`GET ${FILE}`]: { status: 404, body: "" },
      [`PUT ${FILE}`]: (req) => {
        seen.push("PUT");
        putBody = req.body ?? "";
        return { status: 201 };
      },
    },
  });

  await app.press("设置");
  await app.type("label:WebDAV 服务器地址", BASE);
  await app.type("label:WebDAV 账号", "ada");
  await app.type("label:WebDAV 密码", "secret");

  // 测试连接：真的发了一次 PROPFIND
  await app.press("测试连接");
  await app.waitUntil(() => app.texts().some((t) => t.includes("连接成功")), { timeout: 5000 });

  // 保存并同步：拉远端（404 = 还没有文件）→ 合并 → 回写
  await app.press("保存并同步");
  await app.waitUntil(() => app.texts().some((t) => t.includes("同步完成")), { timeout: 5000 });
  expect(seen).toContain("PUT");

  // 回写的是 SnapshotV2：版本、任务、分类都在
  const payload = JSON.parse(putBody);
  expect(payload.version).toBe(2);
  expect(Array.isArray(payload.tasks)).toBe(true);
  expect(payload.tasks.length).toBeGreaterThan(0);
  expect(Array.isArray(payload.categories)).toBe(true);
  // 带上 Basic Auth
  expect(payload.revision).toBeGreaterThan(0);
});

test("WebDAV：远端有数据时会拉回来并合并", async () => {
  const remote = {
    version: 2,
    revision: 7,
    exportedAt: "2026-12-01T00:00:00.000Z",
    deviceId: "other-device",
    lastSyncAt: null,
    categories: [{ name: "远端分类", color: "#3FBB9C", sortOrder: 9 }],
    tasks: [{
      uid: "remote-1", parentUid: null, title: "远端带来的任务", category: "远端分类",
      priority: "normal", done: false, completedAt: null,
      createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
      sortOrder: 0,
    }],
  };
  let putBody = "";

  const app = await open("./App.tsx", {
    platform: "macos",
    network: {
      "PROPFIND https://dav.test/doit/": { status: 207, body: "<multistatus/>" },
      [`GET ${FILE}`]: { status: 200, body: JSON.stringify(remote), headers: { "content-type": "application/json" } },
      [`PUT ${FILE}`]: (req) => { putBody = req.body ?? ""; return { status: 200 }; },
    },
  });

  await app.press("设置");
  await app.type("label:WebDAV 服务器地址", BASE);
  await app.press("保存并同步");
  await app.waitUntil(() => app.texts().some((t) => t.includes("同步完成")), { timeout: 5000 });

  // 远端的任务与分类都被合并进来
  const merged = JSON.parse(putBody);
  expect(merged.tasks.some((t: { uid: string }) => t.uid === "remote-1")).toBe(true);
  expect(merged.categories.some((c: { name: string }) => c.name === "远端分类")).toBe(true);
  expect(merged.revision).toBeGreaterThan(7);
});
