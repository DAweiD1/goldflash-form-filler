// 黄金闪点·一念万表单填毕式 自检：helpers 匹配逻辑（node verify_lite.js）
const assert = require("node:assert/strict");
const H = require("./helpers.js");

// 语义匹配
assert.equal(H.keyMatchesField("姓名", "基本信息", { label: "姓名" }), true, "姓名→姓名");
assert.equal(H.keyMatchesField("姓名", "基本信息", { label: "姓名拼音" }), false, "姓名→姓名拼音应拒绝");
assert.equal(H.keyMatchesField("姓名拼音", "基本信息", { label: "姓名拼音（如:Li Xiaolong/Li Lin）" }), true, "姓名拼音→姓名拼音（语义）");
assert.equal(H.keyMatchesField("姓名拼音", "基本信息", { label: "姓名" }), false, "姓名拼音→姓名应拒绝");
assert.equal(H.keyMatchesField("毕业学校", "教育背景（硕士）", { label: "毕业学校" }), true, "毕业学校→毕业学校");
assert.equal(H.keyMatchesField("学校", "教育背景（硕士）", { label: "毕业院校" }), true, "学校→毕业院校（语义）");
assert.equal(H.keyMatchesField("学校", "教育背景（本科）", { label: "学校名称" }), true, "学校→学校名称");
assert.equal(H.keyMatchesField("学校", "教育背景（本科）", { label: "学院" }), false, "学校→学院应拒绝（school/college 互斥）");
assert.equal(H.keyMatchesField("学院", "教育背景（本科）", { label: "学院" }), true, "学院→学院（语义）");
assert.equal(H.keyMatchesField("学院", "教育背景（本科）", { label: "学校名称" }), false, "学院→学校名称应拒绝（school/college 互斥）");
assert.equal(H.keyMatchesField("公司", "实习经历1（示例证券）", { label: "实习单位" }), true, "公司→实习单位（语义）");
assert.equal(H.keyMatchesField("证明人", "实习经历1", { label: "推荐人" }), true, "证明人→推荐人（语义）");
assert.equal(H.keyMatchesField("专业", "教育背景（硕士）", { label: "最近毕业专业" }), false, "专业→最近毕业专业应拒绝");
assert.equal(H.keyMatchesField("专业", "教育背景（硕士）", { label: "所学专业" }), true, "专业→所学专业");
assert.equal(H.keyMatchesField("学历", "教育背景（硕士）", { label: "最高学历" }), true, "学历→最高学历保留（degree 不受限）");
assert.equal(H.keyMatchesField("姓名", "基本信息", { label: "父亲姓名" }), false, "姓名→父亲姓名应拒绝");
assert.equal(H.keyMatchesField("手机", "基本信息", { label: "母亲手机" }), false, "手机→母亲手机应拒绝");
assert.equal(H.keyMatchesField("政治面貌", "基本信息", { label: "父亲政治面貌" }), false, "政治面貌→父亲政治面貌应拒绝");
assert.equal(H.keyMatchesField("父亲姓名", "父母信息", { label: "父亲姓名" }), true, "父亲姓名→父亲姓名");
assert.equal(H.keyMatchesField("父亲工作单位", "父母信息", { label: "父亲工作单位" }), true, "父亲工作单位→父亲工作单位（company 语义）");
assert.equal(H.keyMatchesField("父亲姓名", "父母信息", { label: "姓名" }), false, "父亲姓名→姓名应拒绝");
// 紧急联络人字段与本人字段互斥（同父母字段先例）
assert.equal(H.keyMatchesField("姓名", "基本信息", { label: "紧急联络人姓名" }), false, "姓名→紧急联络人姓名应拒绝");
assert.equal(H.keyMatchesField("手机", "基本信息", { label: "紧急联络人手机号" }), false, "手机→紧急联络人手机号应拒绝");
assert.equal(H.keyMatchesField("紧急联络人姓名", "基本信息", { label: "紧急联络人姓名" }), true, "紧急联络人姓名→紧急联络人姓名");
assert.equal(H.keyMatchesField("紧急联络人手机号", "基本信息", { label: "紧急联络人手机号" }), true, "紧急联络人手机号→紧急联络人手机号");
assert.equal(H.keyMatchesField("紧急联络人手机号", "基本信息", { label: "紧急联系人电话" }), true, "紧急联络人手机号→紧急联系人电话（同语义）");
assert.equal(H.keyMatchesField("紧急联络人姓名", "基本信息", { label: "姓名" }), false, "紧急联络人姓名→姓名应拒绝");
assert.equal(H.keyMatchesField("紧急联络人手机号", "基本信息", { label: "手机" }), false, "紧急联络人手机号→手机应拒绝");
assert.equal(H.keyMatchesField("紧急联络人姓名", "基本信息", { label: "紧急联络人手机号" }), false, "紧急联络人姓名→紧急联络人手机号应拒绝");

// 英文网申 label（CMBI 2027 等）：字段名与页面 label 对齐，语义负责拆同名字段
assert.equal(H.keyMatchesField("Employer Name", "英文-实习一", { label: "Employer Name" }), true, "Employer Name→Employer Name");
assert.equal(H.keyMatchesField("Job Title", "英文-实习一", { label: "Job Title:" }), true, "Job Title→Job Title");
assert.equal(H.keyMatchesField("Location", "英文-实习一", { label: "Location" }), true, "Location→Location");
assert.equal(H.keyMatchesField("Start Date", "英文-实习一", { label: "Start Date — End Date" }), true, "Start Date→组合日期 label");
assert.equal(H.keyMatchesField("End Date", "英文-实习一", { label: "Start Date — End Date" }), true, "End Date→组合日期 label");
assert.equal(H.keyMatchesField("Employment Type", "英文-实习一", { label: "Employment Type" }), true, "Employment Type→Employment Type");
assert.equal(H.keyMatchesField("Expertise and Skills", "英文-文书", { label: "Expertise and Skills" }), true, "Expertise→Expertise");
assert.equal(H.keyMatchesField("Professional Qualifications", "英文-文书", { label: "Professional Qualifications (e.g. CFA)" }), true, "Qualifications→Qualifications");
assert.equal(H.keyMatchesField("Program", "英文-基本信息", { label: "Which program are you applying for?" }), true, "Program→Which program");
assert.equal(H.keyMatchesField("Most Preferred Business", "英文-基本信息", { label: "Please select your most preferred Business" }), true, "首选业务→首选");
assert.equal(H.keyMatchesField("Most Preferred Business", "英文-基本信息", { label: "Please select your second most preferred Business" }), false, "首选业务→第二志愿应拒绝");
assert.equal(H.keyMatchesField("Second Most Preferred Business", "英文-基本信息", { label: "Please select your second most preferred Business" }), true, "第二志愿→第二志愿");
assert.equal(H.keyMatchesField("Second Most Preferred Business", "英文-基本信息", { label: "Please select your most preferred Business" }), false, "第二志愿→首选应拒绝");
assert.equal(H.keyMatchesField("Workplace", "英文-基本信息", { label: "Please select your most preferred workplace" }), true, "Workplace→workplace");
assert.equal(H.keyMatchesField("Legal First Name", "英文-基本信息", { label: "Legal First Name" }), true, "Legal First Name→自身");
assert.equal(H.keyMatchesField("Legal First Name", "英文-基本信息", { label: "Legal Last Name" }), false, "First Name→Last Name应拒绝");
assert.equal(H.keyMatchesField("Legal Last Name", "英文-基本信息", { label: "Legal Last Name" }), true, "Legal Last Name→自身");
assert.equal(H.keyMatchesField("Chinese Name", "英文-基本信息", { label: "Chinese Name" }), true, "Chinese Name→自身");
assert.equal(H.keyMatchesField("姓名", "基本信息", { label: "Legal First Name" }), false, "中文姓名→英文 First Name应拒绝");
assert.equal(H.keyMatchesField("Institution", "英文-教育（硕士）", { label: "Institution" }), true, "Institution→Institution");
assert.equal(H.keyMatchesField("Institution", "英文-教育（硕士）", { label: "Institution (Others)" }), false, "Institution→Others应拒绝");
assert.equal(H.keyMatchesField("Institution (Others)", "英文-教育（本科）", { label: "Institution (Others)" }), true, "Institution (Others)→自身");
assert.equal(H.keyMatchesField("Institution (Others)", "英文-教育（本科）", { label: "Institution" }), false, "Institution (Others)→下拉应拒绝");
assert.equal(H.keyMatchesField("Highest Level of Education", "英文-教育（硕士）", { label: "Highest Level of Education:" }), true, "Highest Level→自身");
assert.equal(H.keyMatchesField("Study Load", "英文-教育（硕士）", { label: "Study Load" }), true, "Study Load→自身");
assert.equal(H.keyMatchesField("Major", "英文-教育（硕士）", { label: "Major" }), true, "Major→Major");
assert.equal(H.keyMatchesField("GPA", "英文-教育（硕士）", { label: "GPA (e.g. 3.3 out of 4.0)" }), true, "GPA→GPA");
assert.equal(H.keyMatchesField("GPA Out Of", "英文-教育（硕士）", { label: "out of" }), true, "GPA Out Of→out of");
assert.equal(H.keyMatchesField("Phone", "英文-基本信息", { label: "Primary Contact Number:(e.g. +852 - 31231234)" }), true, "Phone→Primary Contact Number");
assert.equal(H.keyMatchesField("Citizenship", "英文-基本信息", { label: "Country/Territory/Region (Citizenship)1" }), true, "Citizenship→Region");
assert.equal(H.keyMatchesField("IELTS/TOEFL", "英文-文书", { label: "What did you score in IELTS or TOFEL?" }), true, "IELTS/TOEFL→IELTS or TOFEL");
assert.equal(H.keyMatchesField("Spoken English", "英文-文书", { label: "What is your proficiency of spoken English?" }), true, "Spoken English→proficiency");
assert.equal(H.keyMatchesField("Have you interned with CMB International before?", "英文-文书", { label: "Have you interned with CMB International before?" }), true, "CMB International intern→自身");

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