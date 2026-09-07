// Resume Lite 自检：helpers 匹配逻辑（node verify_lite.js）
const assert = require("node:assert/strict");
const H = require("./helpers.js");

// 语义匹配
assert.equal(H.keyMatchesField("姓名", "基本信息", { label: "姓名" }), true, "姓名→姓名");
assert.equal(H.keyMatchesField("姓名", "基本信息", { label: "姓名拼音" }), false, "姓名→姓名拼音应拒绝");
assert.equal(H.keyMatchesField("毕业学校", "教育背景（硕士）", { label: "毕业学校" }), true, "毕业学校→毕业学校");
assert.equal(H.keyMatchesField("学校", "教育背景（硕士）", { label: "毕业院校" }), true, "学校→毕业院校（语义）");
assert.equal(H.keyMatchesField("公司", "实习经历1（示例证券）", { label: "实习单位" }), true, "公司→实习单位（语义）");
assert.equal(H.keyMatchesField("证明人", "实习经历1", { label: "推荐人" }), true, "证明人→推荐人（语义）");
assert.equal(H.keyMatchesField("专业", "教育背景（硕士）", { label: "最近毕业专业" }), false, "专业→最近毕业专业应拒绝");
assert.equal(H.keyMatchesField("专业", "教育背景（硕士）", { label: "所学专业" }), true, "专业→所学专业");
assert.equal(H.keyMatchesField("学历", "教育背景（硕士）", { label: "最高学历" }), true, "学历→最高学历保留（degree 不受限）");

// 值校验
assert.equal(H.isValueValidForField({ label: "最高学历", inputType: "select", options: ["请选择", "本科", "硕士", "博士"] }, "硕士"), true);
assert.equal(H.isValueValidForField({ label: "最高学历", inputType: "select", options: ["本科", "硕士", "博士"] }, "大专"), false);
assert.equal(H.isValueValidForField({ label: "出生日期" }, "2026.08.17"), true);
assert.equal(H.isValueValidForField({ label: "邮箱" }, "abc@x.com"), true);

// 日期归一
assert.equal(H.normalizeDateValue("2005.08.17"), "2005-08-17");
assert.equal(H.normalizeDateValue("2026-9"), "2026-09-01");
assert.equal(H.normalizeDateValue("2026.09-至今"), "2026-09-01");

console.log("PASS 全部自检通过");