// 网申表单一键点填·飞雷神螺旋闪光超轮舞式 面板：导入 Excel 模板 + 条目列表（左标签右填写按钮）
const elements = {};

document.addEventListener("DOMContentLoaded", () => {
  bootstrap().catch((error) => {
    console.error("网申表单一键点填·飞雷神螺旋闪光超轮舞式 init failed:", error);
    showStatus(`初始化失败：${error.message}`, "err");
  });
});

async function bootstrap() {
  elements.importBtn = document.getElementById("import-btn");
  elements.floatBtn = document.getElementById("float-btn");
  elements.fileInput = document.getElementById("file-input");
  elements.status = document.getElementById("status");
  elements.groups = document.getElementById("groups");
  elements.emptyTip = document.getElementById("empty-tip");

  elements.importBtn.addEventListener("click", () => elements.fileInput.click());
  elements.fileInput.addEventListener("change", handleFile);

  // 浮层按钮：在当前网页里弹出可拖拽浮层（列表复用页面内 content script）
  elements.floatBtn.addEventListener("click", async () => {
    const tab = await findPageTab();
    if (!tab?.id) {
      showStatus("没有可操作的网页。", "err");
      return;
    }
    try {
      await sendToTab(tab.id, { type: "SHOW_FLOAT" });
      window.close();
    } catch (error) {
      showStatus("浮层打开失败：" + error.message, "err");
    }
  });

  await render();

  // 导入模式（浮层「导入」按钮打开的 ?import=1 页）：不自动开浮层，只做导入
  if (new URLSearchParams(location.search).get("import") === "1") {
    showStatus("选择新的 Excel 文件导入，导入成功后此页可关闭。", "");
    return;
  }

  // 已导入模板：点图标 = 直接在网页里开/关浮层，弹窗自动让位关闭
  const template = await getTemplate();
  if (template) {
    const tab = await findPageTab();
    if (tab?.id) {
      try {
        await sendToTab(tab.id, { type: "SHOW_FLOAT" });
        window.close();
        return;
      } catch { /* 页面不可注入/无页面：留在弹窗，可手动点「浮层」 */ }
    }
  }
}

async function getTemplate() {
  const store = await chrome.storage.local.get("templates");
  return store.templates?.[0] || null;
}

async function render() {
  const template = await getTemplate();
  elements.emptyTip.hidden = !!template;
  elements.groups.innerHTML = "";
  if (!template) return;

  for (const group of template.groups || []) {
    if (!group.fields?.length) continue;
    const details = document.createElement("details");
    details.className = "group";
    // 默认收起：只显示分组标题，界面保持窄小；点标题展开条目
    const summary = document.createElement("summary");
    summary.textContent = `${group.name}（${group.fields.length}）`;
    details.appendChild(summary);
    for (const field of group.fields) {
      details.appendChild(renderEntry(group.name, field));
    }
    elements.groups.appendChild(details);
  }
}

function renderEntry(group, field) {
  const row = document.createElement("div");
  row.className = "entry";
  const text = document.createElement("div");
  text.className = "entry-text";
  const name = document.createElement("strong");
  name.textContent = field.key;
  const value = document.createElement("span");
  value.className = "entry-value";
  value.textContent = field.value;
  value.title = field.value;
  text.append(name, value);
  const button = document.createElement("button");
  button.className = "fill";
  button.type = "button";
  button.textContent = "填写";
  button.addEventListener("click", () => fillOne(group, field, button));
  row.append(text, button);
  return row;
}

async function fillOne(group, field, button) {
  const tab = await findPageTab();
  if (!tab?.id) {
    showStatus("没有可操作的网页。", "err");
    return;
  }
  button.disabled = true;
  showStatus(`正在填写「${field.key}」…`, "");
  try {
    const reply = await Promise.race([
      sendToTab(tab.id, { type: "FILL_VALUE", group, key: field.key, value: field.value }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("页面无响应，请刷新页面后重试")), 15000))
    ]);
    if (reply?.ok) showStatus(`已填入：${field.key}`, "ok");
    else showStatus(reply?.reason || `「${field.key}」没有可填的字段。`, "warn");
  } catch (error) {
    showStatus(`填写失败：${error.message}`, "err");
  } finally {
    button.disabled = false;
  }
}

// 目标标签页：先取当前窗口的活动页（真实弹窗场景=用户正看的页），排除扩展页；异常时全量兜底
async function findPageTab() {
  const active = await chrome.tabs.query({ active: true, currentWindow: true });
  const page = active.find((t) => !t.url?.startsWith("chrome-extension://"));
  if (page) return page;
  const all = await chrome.tabs.query({});
  return all.find((t) => !t.url?.startsWith("chrome-extension://") && !/^(about|chrome|edge|devtools):/.test(t.url || "")) || null;
}

// 页面没注入 content script（扩展加载前打开的页面）→ 自动注入后重试
async function sendToTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["helpers.js", "xlsx.full.min.js", "content.js"]
    });
    return await chrome.tabs.sendMessage(tabId, message);
  }
}

function showStatus(message, variant) {
  elements.status.hidden = !message;
  elements.status.textContent = message;
  elements.status.className = `status ${variant}`;
  elements.status.hidden = false;
}

async function handleFile() {
  const file = elements.fileInput.files?.[0];
  if (!file) return;
  const extension = file.name.split(".").pop()?.toLowerCase();
  if (!["xlsx", "csv"].includes(extension || "")) {
    showStatus("仅支持 .xlsx 或 .csv 文件。", "err");
    return;
  }
  try {
    const groups = await parseTemplateFile(file);
    const template = {
      id: `t${Date.now()}`,
      name: file.name.replace(/\.[^.]+$/, "").trim() || "未命名模板",
      groups
    };
    await chrome.storage.local.set({ templates: [template] });
    elements.fileInput.value = "";
    showStatus(`导入成功：${template.name}（${groups.length} 个分组）`, "ok");
    await render();
  } catch (error) {
    showStatus(`导入失败：${error.message}`, "err");
  }
}

async function parseTemplateFile(file) {
  if (typeof XLSX === "undefined") throw new Error("Excel 解析库未加载。");
  const buffer = await file.arrayBuffer();
  return parseWorkbook(buffer);
}

function parseWorkbook(buffer) {
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("文件里没有工作表。");
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, blankrows: false, defval: "" });
  if (!rows.length) throw new Error("Excel 内容为空。");

  const groups = [];
  let current = null;
  for (const row of rows.slice(1)) {
    const groupName = String(row[0] ?? "").trim();
    const key = String(row[1] ?? "").trim();
    const value = String(row[2] ?? "").trim();
    if (!groupName && !key && !value) continue;
    if (!key) throw new Error("有行缺少字段名（B 列）。");
    if (!current || current.name !== (groupName || "未分类")) {
      current = { name: groupName || "未分类", fields: [] };
      groups.push(current);
    }
    current.fields.push({ key, value });
  }
  if (!groups.length) throw new Error("未解析到任何字段，请检查 Excel 格式。");
  return groups;
}