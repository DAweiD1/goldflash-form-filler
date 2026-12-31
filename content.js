// 黄金闪点·一念万表单填毕式 content script：扫描表单字段、接收「填写」请求填入值。
// 浏览器扩展：扫描页面表单，按模板条目逐项点填。数据不离开本机。
(() => {
  const state = { filledFieldIds: new Set() };

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === "TOGGLE_FLOAT") {
      toggleFloat()
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ ok: false, reason: String(error?.message || error) }));
      return true;
    }
    if (message?.type === "SHOW_FLOAT") {
      // 幂等开浮层：已有则不动（点图标/浮层按钮 = 保证浮层在，绝不再触发消失）
      showFloat()
        .then((result) => sendResponse(result))
        .catch((error) => sendResponse({ ok: false, reason: String(error?.message || error) }));
      return true;
    }
    if (message?.type !== "FILL_VALUE") return false;
    fillValue(message.group, message.key, message.value)
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, reason: String(error?.message || error) }));
    return true;
  });

  // 重新导入模板后浮层自动刷新
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.templates && document.getElementById(FLOAT_ID)) {
      renderFloat();
    }
  });

  // ---------- 字段扫描 ----------
  // 用户最后点过的输入框（focusin 记录）：popup 打开/SPA 重渲染会抢走页面焦点，
  // activeElement 不可靠，「选哪里填哪里」靠这条记录，而不是填按钮那一刻的焦点
  let lastFocused = null;
  document.addEventListener("focusin", (event) => {
    // composedPath[0]：穿透 shadow DOM（网申站常用 web components，event.target 会被重定向成 host）
    const target = event.composedPath?.()[0] || event.target;
    if (target instanceof Element && isFillableElement(target) && !target.closest(`#${FLOAT_ID}`)) {
      lastFocused = target;
      // 「选哪里填哪里」必须可见：浮层状态栏实时显示当前点选的框，杜绝「不知道会填哪」
      if (document.getElementById(FLOAT_ID)) {
        showFloatStatus(`当前点选框：${sanitizeLabel(getFieldLabel(target)) || "（未识别字段名）"}，点「填写」只填这里`, "");
      }
    }
  }, true);
  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    return !!(element.offsetWidth || element.offsetHeight || element.getClientRects().length);
  }

  function getRadioOptionLabel(radio) {
    return radio.labels?.[0]?.textContent?.trim?.() || radio.closest?.("label")?.textContent?.trim?.() || radio.value || "";
  }

  function sanitizeLabel(text) {
    return String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  }

  // 标签提取级联：label 关联 → label[for] → 包裹 label → aria-labelledby → 兄弟/父容器文本 → placeholder 兜底
  function getFieldLabel(element) {
    if (element.labels?.length) {
      const text = sanitizeLabel(Array.from(element.labels).map((l) => l.textContent).join(" / "));
      if (text) return text;
    }
    if (element.id) {
      const linked = document.querySelector(`label[for="${CSS.escape(element.id)}"]`);
      const text = sanitizeLabel(linked?.textContent);
      if (text) return text;
    }
    const wrapping = sanitizeLabel(element.closest("label")?.textContent);
    if (wrapping) return wrapping;
    const labelledBy = element.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = sanitizeLabel(labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent).filter(Boolean).join(" "));
      if (text) return text;
    }
    let sibling = element.previousElementSibling;
    while (sibling) {
      const text = sanitizeLabel(sibling.textContent);
      if (text && text.length < 40) return text;
      sibling = sibling.previousElementSibling;
    }
    let parent = element.parentElement;
    for (let depth = 0; parent && depth < 3; depth++, parent = parent.parentElement) {
      const clone = parent.cloneNode(true);
      clone.querySelectorAll("input, select, textarea, button").forEach((el) => el.remove());
      const text = sanitizeLabel(clone.textContent);
      if (text && text.length < 40) return text;
    }
    return element.getAttribute("placeholder")?.trim() || "";
  }

  // 单选组题干：radio 的 <label> 往往只包住单个选项（如 Permanent），
  // 直接 getFieldLabel 会拿到选项名而不是题干。优先向上找 .control-label / legend。
  function getRadioGroupLabel(element) {
    const item = element.closest(".form-item, .form-group, fieldset, .control-group, .question");
    const label = item?.querySelector?.(".control-label, legend, .form-label, .question-label");
    const text = sanitizeLabel(label?.textContent);
    if (text) return text;
    // 兜底：单选列表的上一个兄弟节点通常是题干
    const list = element.closest("ul, .check-list, .radio-group");
    const prevText = sanitizeLabel(list?.previousElementSibling?.textContent);
    return prevText && prevText.length < 120 ? prevText : "";
  }

  function hasExistingValue(element) {
    if (element instanceof HTMLSelectElement) {
      if (element.selectedIndex < 0) return false;
      const selectedText = element.options[element.selectedIndex]?.text?.trim?.() || "";
      return element.value !== "" && !/^(请选择|请填写|select|--|—|-)$/.test(selectedText);
    }
    if (element instanceof HTMLInputElement && element.type === "radio") return element.checked;
    return typeof element.value === "string" && element.value.trim() !== "";
  }

  function scanFields() {
    const candidates = Array.from(document.querySelectorAll(
      "input:not([type='hidden']):not([type='file']):not([type='button']):not([type='submit']):not([type='reset']):not([disabled]), textarea:not([disabled]), select:not([disabled])"
    )).filter((element) => isVisible(element) && !element.closest(`#${FLOAT_ID}`));

    const fields = [];
    const radioGroups = new Set();
    candidates.forEach((element, index) => {
      if (element instanceof HTMLInputElement && element.type === "radio") {
        const groupName = element.name || `__radio__${index}`;
        if (radioGroups.has(groupName)) return;
        radioGroups.add(groupName);
        const radios = candidates.filter((c) => c instanceof HTMLInputElement && c.type === "radio" && (c.name || `__radio__${index}`) === groupName);
        fields.push({
          element: { kind: "radio", elements: radios },
          label: getRadioGroupLabel(element) || getFieldLabel(element),
          placeholder: "",
          name: groupName,
          idAttr: "",
          ariaLabel: element.getAttribute("aria-label") || "",
          inputType: "radio",
          options: radios.map(getRadioOptionLabel).filter(Boolean)
        });
        return;
      }
      fields.push({
        element: { kind: "element", element },
        label: getFieldLabel(element),
        placeholder: element.getAttribute("placeholder") || "",
        name: element.getAttribute("name") || "",
        idAttr: element.id || "",
        ariaLabel: element.getAttribute("aria-label") || "",
        inputType: element instanceof HTMLInputElement ? (element.type || "text") : element.tagName.toLowerCase(),
        options: element instanceof HTMLSelectElement
          ? Array.from(element.options).map((o) => o.text.trim()).filter(Boolean)
          : []
      });
    });
    return fields;
  }

  // ---------- 填写 ----------
  function setElementValue(entry, value) {
    if (entry?.kind === "radio") {
      const radio = entry.elements.find((r) => getRadioOptionLabel(r) === value.trim() || r.value === value.trim());
      if (!radio) return false;
      radio.checked = true;
      radio.dispatchEvent(new Event("input", { bubbles: true }));
      radio.dispatchEvent(new Event("change", { bubbles: true }));
      radio.click();
      return true;
    }

    const element = entry?.element || entry;
    if (element instanceof HTMLInputElement && ["date", "month", "datetime-local", "time"].includes(element.type)) {
      const normalized = ResumeLiteHelpers.normalizeDateValue(value);
      element.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
      Object.getOwnPropertyDescriptor(element.constructor.prototype, "value")?.set
        ? Object.getOwnPropertyDescriptor(element.constructor.prototype, "value").set.call(element, normalized)
        : (element.value = normalized);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
      element.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
      return element.value === normalized;
    }

    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      const descriptor = Object.getOwnPropertyDescriptor(element.constructor.prototype, "value");
      descriptor?.set ? descriptor.set.call(element, value) : (element.value = value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }

    if (element instanceof HTMLSelectElement) {
      const options = Array.from(element.options);
      if (options.some((o) => o.value === value)) element.value = value;
      else {
        const matched = options.find((o) => o.text.trim() === value.trim());
        if (!matched) return false;
        element.value = matched.value;
      }
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }

    if (element instanceof HTMLElement && element.isContentEditable) {
      element.textContent = value;
      element.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    return false;
  }

  async function fillValue(group, key, value) {
    const text = String(value ?? "").trim();
    if (!text) return { ok: false, reason: `「${key}」没有值，无法填写` };
    // 选哪里填哪里：只认 focusin 记录的「用户最后点的输入框」。activeElement 不能当指定信号——
    // 它是陈旧状态（页面无焦点/SPA 重渲染后指向早已离开的框），拿它兜底会把值填进别的框
    const focused = lastFocused?.isConnected ? lastFocused : null;
    // 用完即弃：一条「填写」只消费一次点选（防止后续条目全被吸到同一个框）
    if (focused) lastFocused = null;
    if (focused && isFillableElement(focused) && !focused.closest(`#${FLOAT_ID}`)) {
      const field = elementToField(focused);
      const focusedElement = extractElement(field);
      // 用户点选了框 = 明确指定目标：只填这个框，不落回扫描（扫描会把值填进页面上另一个「长得像」的框）
      // 焦点框已有值 → 不覆盖（红线），但必须明说，绝不静默转填别处
      if (hasExistingValue(focusedElement)) {
        return { ok: false, reason: `当前点选框「${field.label || key}」已有内容，不覆盖。请手动清空该框后再点填写` };
      }
      // 用户手点过框 = 明确指定，不匹配语义也直接填（v1.0.12 起去掉二次确认）
      if (!ResumeLiteHelpers.isValueValidForField(field, value)) {
        return { ok: false, reason: `「${key}」的值与当前点选框「${field.label || key}」不匹配，未填写` };
      }
      const ok = setElementValue(field.element, value);
      if (!ok) return { ok: false, reason: `当前点选框「${field.label || key}」无法接受该值` };
      state.filledFieldIds.add(fieldKey(field));
      return { ok: true, label: field.label || key, focused: true };
    }

    const fields = scanFields();
    const H = ResumeLiteHelpers;

    // 匹配：语义一致或文本包含；排除已填/本次已填
    const target = fields.find((field) => {
      if (state.filledFieldIds.has(field.element === undefined ? field.name + field.label : fieldKey(field))) return false;
      if (hasExistingValue(extractElement(field))) return false;
      return H.keyMatchesField(key, group, field);
    });

    if (!target) return { ok: false, reason: `未找到可填的「${key}」字段（可能已填过）` };

    const element = extractElement(target);
    const ok = setElementValue(target.element, value);
    if (!ok) return { ok: false, reason: `「${key}」的值与字段不匹配（如下拉选项不符）` };
    state.filledFieldIds.add(fieldKey(target));
    if (element instanceof HTMLElement) element.scrollIntoView({ block: "center", behavior: "smooth" });
    return { ok: true, label: target.label || key };
  }

  // ---------- 浮层内导入 ----------
  // SheetJS（xlsx.full.min.js）随 content script 注入，XLSX 可直接使用（MV3 CSP 禁止 eval 加载源码）
  function parseTemplateWorkbook(buffer) {
    // 老页面在扩展更新前打开时 content script 可能没有 SheetJS（兜底注入补齐后也需要硬刷新页面）
    if (typeof XLSX === "undefined") throw new Error("Excel 解析库未加载，请刷新页面后重试。");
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

  // ---------- 网页内可拖拽浮层 ----------
  const FLOAT_ID = "resume-lite-float";

  function floatStyle() {
    return `
      #${FLOAT_ID}{position:fixed;top:80px;right:20px;z-index:2147483647;width:300px;max-height:70vh;
        display:flex;flex-direction:column;background:#fff;border:1px solid #e5e7eb;border-radius:10px;
        box-shadow:0 8px 28px rgba(0,0,0,.18);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;color:#1a1a1a;overflow:hidden}
      #${FLOAT_ID} .rl-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;
        background:#f9fafb;border-bottom:1px solid #eee;cursor:move;user-select:none;font-weight:600}
      #${FLOAT_ID} .rl-actions{display:flex;gap:4px}
      #${FLOAT_ID} .rl-import{border:1px solid #e5e7eb;border-radius:6px;background:#fff;color:#374151;
        font-size:11px;padding:2px 8px;cursor:pointer}
      #${FLOAT_ID} .rl-import:hover{background:#f3f4f6}
      #${FLOAT_ID} .rl-close{border:none;background:none;font-size:16px;line-height:1;cursor:pointer;color:#666;padding:0 4px}
      #${FLOAT_ID} .rl-body{overflow:auto;padding:8px}
      #${FLOAT_ID} .rl-status{margin:0 8px;padding:6px 8px;border-radius:6px;background:#f3f4f6;color:#374151;font-size:12px}
      #${FLOAT_ID} .rl-status.ok{background:#ecfdf5;color:#065f46}
      #${FLOAT_ID} .rl-status.warn{background:#fffbeb;color:#92400e}
      #${FLOAT_ID} .rl-status.err{background:#fef2f2;color:#991b1b}
      #${FLOAT_ID} .rl-group{border:1px solid #e5e7eb;border-radius:8px;margin-bottom:8px;overflow:hidden}
      #${FLOAT_ID} .rl-group summary{padding:7px 10px;font-weight:600;cursor:pointer;background:#f9fafb;list-style:none;color:#111}
      #${FLOAT_ID} .rl-group summary::before{content:"▸ ";color:#9ca3af}
      #${FLOAT_ID} .rl-group[open] summary::before{content:"▾ "}
      #${FLOAT_ID} .rl-entry{display:flex;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid #f3f4f6}
      #${FLOAT_ID} .rl-entry .rl-text{flex:1;min-width:0;display:flex;flex-direction:column}
      #${FLOAT_ID} .rl-entry .rl-key{font-weight:600;color:#111}
      #${FLOAT_ID} .rl-entry .rl-val{font-size:11px;color:#6b7280;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      #${FLOAT_ID} .rl-entry .rl-fill{border:1px solid #2563eb;border-radius:6px;background:#fff;color:#2563eb;
        font-size:12px;padding:4px 10px;cursor:pointer;flex-shrink:0}
      #${FLOAT_ID} .rl-entry .rl-fill:hover{background:#eff6ff}
      #${FLOAT_ID} .rl-empty{padding:12px;color:#6b7280;text-align:center}`;
  }

  async function showFloat() {
    const float = document.getElementById(FLOAT_ID);
    if (float) return { ok: true, already: true };
    return toggleFloat();
  }

  async function toggleFloat() {
    let float = document.getElementById(FLOAT_ID);
    if (float) {
      float.remove();
      return { ok: true };
    }
    if (!document.getElementById(FLOAT_ID + "-style")) {
      const style = document.createElement("style");
      style.id = FLOAT_ID + "-style";
      style.textContent = floatStyle();
      (document.head || document.documentElement).appendChild(style);
    }
    float = document.createElement("div");
    float.id = FLOAT_ID;
    float.innerHTML = `
      <div class="rl-head"><span>简历点填</span><span class="rl-actions">
        <button class="rl-import" type="button" title="重新导入 Excel 模板">导入</button>
        <button class="rl-close" type="button" aria-label="关闭">×</button></span></div>
      <div class="rl-body"></div>`;
    document.body.appendChild(float);
    bindFloatDrag(float);
    float.querySelector(".rl-close").addEventListener("click", () => float.remove());
    float.querySelector(".rl-import").addEventListener("click", () => {
      // 浮层内直接导入：隐藏 file input → 动态加载 SheetJS → 解析 → 覆盖模板
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".xlsx,.csv";
      input.style.display = "none";
      document.body.appendChild(input);
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        input.remove();
        if (!file) return;
        try {
          showFloatStatus("正在解析 Excel…", "");
          const groups = parseTemplateWorkbook(await file.arrayBuffer());
          const template = {
            id: `t${Date.now()}`,
            name: file.name.replace(/\.[^.]+$/, "").trim() || "未命名模板",
            groups
          };
          await chrome.storage.local.set({ templates: [template] });
          showFloatStatus(`导入成功：${template.name}（${groups.length} 个分组）`, "ok");
          await renderFloat();
        } catch (error) {
          showFloatStatus("导入失败：" + String(error?.message || error), "err");
        }
      });
      input.click();
    });
    await renderFloat();
    return { ok: true };
  }

  async function renderFloat() {
    const float = document.getElementById(FLOAT_ID);
    if (!float) return;
    const body = float.querySelector(".rl-body");
    const store = await chrome.storage.local.get("templates");
    const template = store.templates?.[0];
    if (!template?.groups?.length) {
      body.innerHTML = `<p class="rl-empty">没有模板：先点工具栏图标，在小窗里「导入 Excel」。</p>`;
      return;
    }
    const fragment = document.createDocumentFragment();
    for (const group of template.groups) {
      if (!group.fields?.length) continue;
      const details = document.createElement("details");
      details.className = "rl-group";
      const summary = document.createElement("summary");
      summary.textContent = `${group.name}（${group.fields.length}）`;
      details.appendChild(summary);
      for (const field of group.fields) {
        const row = document.createElement("div");
        row.className = "rl-entry";
        const text = document.createElement("div");
        text.className = "rl-text";
        const key = document.createElement("span");
        key.className = "rl-key";
        key.textContent = field.key;
        const val = document.createElement("span");
        val.className = "rl-val";
        val.textContent = field.value;
        val.title = field.value;
        text.append(key, val);
        const button = document.createElement("button");
        button.className = "rl-fill";
        button.type = "button";
        button.textContent = "填写";
        // mousedown 不抢焦点：让用户先点的输入框保持焦点（焦点优先填充依赖它）
        button.addEventListener("mousedown", (event) => event.preventDefault());
        button.addEventListener("click", async () => {
          try {
            const result = await fillValue(group.name, field.key, field.value);
            showFloatStatus(result.ok ? `已填入：${result.label}` : (result.reason || "未找到可填字段"), result.ok ? "ok" : "warn");
          } catch (error) {
            showFloatStatus("填写出错：" + String(error?.message || error), "err");
          }
        });
        row.append(text, button);
        details.appendChild(row);
      }
      fragment.appendChild(details);
    }
    body.innerHTML = "";
    body.appendChild(fragment);
  }

  function showFloatStatus(message, variant) {
    const float = document.getElementById(FLOAT_ID);
    if (!float) return;
    float.querySelector(".rl-status")?.remove();
    const status = document.createElement("p");
    status.className = "rl-status " + (variant || "");
    status.textContent = message;
    float.querySelector(".rl-head").after(status);
  }

  function bindFloatDrag(float) {
    const head = float.querySelector(".rl-head");
    let startX = 0, startY = 0, originLeft = 0, originTop = 0, dragging = false;
    head.addEventListener("mousedown", (event) => {
      if (event.target.closest(".rl-close")) return;
      dragging = true;
      const rect = float.getBoundingClientRect();
      startX = event.clientX;
      startY = event.clientY;
      originLeft = rect.left;
      originTop = rect.top;
      head.style.cursor = "grabbing";
      event.preventDefault();
    });
    document.addEventListener("mousemove", (event) => {
      if (!dragging) return;
      float.style.left = `${originLeft + event.clientX - startX}px`;
      float.style.top = `${originTop + event.clientY - startY}px`;
      float.style.right = "auto";
    });
    document.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      head.style.cursor = "move";
    });
  }

  function isFillableElement(element) {
    if (element instanceof HTMLInputElement) {
      return !["hidden", "file", "button", "submit", "reset", "radio", "checkbox"].includes(element.type);
    }
    return element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement;
  }

  function elementToField(element) {
    return {
      element: { kind: "element", element },
      label: getFieldLabel(element),
      placeholder: element.getAttribute("placeholder") || "",
      name: element.getAttribute("name") || "",
      idAttr: element.id || "",
      ariaLabel: element.getAttribute("aria-label") || "",
      inputType: element instanceof HTMLInputElement ? (element.type || "text") : element.tagName.toLowerCase(),
      options: element instanceof HTMLSelectElement
        ? Array.from(element.options).map((o) => o.text.trim()).filter(Boolean)
        : []
    };
  }

  function fieldKey(field) {
    // radio 组按 name 计一个 key
    return field.element?.kind === "radio" ? `radio:${field.name}` : `field:${field.label}:${field.name}:${field.idAttr}`;
  }

  function extractElement(entry) {
    if (entry.element?.kind === "radio") return entry.element.elements[0];
    return entry.element?.element || entry.element;
  }
})();