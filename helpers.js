// 黄金闪点·一念万表单填毕式 helpers：字段标签提取、语义推断、值校验、日期归一。
// 无任何 AI/网络逻辑。content.js 与 popup.js 共用。

(function attachResumeLiteHelpers(globalScope) {
  const FIELD_SEMANTICS = [
    { type: "pinyin", keywords: ["拼音", "pinyin"] },
    { type: "email", keywords: ["邮箱", "email", "e-mail", "mail", "emailaddress"] },
    { type: "phone", keywords: ["手机", "电话", "联系方式", "mobile", "phone", "联系电话", "contactnumber", "primarycontactnumber"] },
    { type: "gender", keywords: ["性别", "gender"] },
    { type: "birth_date", keywords: ["出生日期", "生日", "birth", "出生年月", "dateofbirth", "dob"] },
    { type: "prefix", keywords: ["prefix", "salutation", "称谓"] },
    { type: "first_name", keywords: ["firstname", "givenname", "legalfirstname"] },
    { type: "last_name", keywords: ["lastname", "familyname", "surname", "legallastname"] },
    { type: "chinese_name", keywords: ["chinesename", "中文姓名", "中文名"] },
    { type: "preferred_name", keywords: ["preferredname", "英文名", "常用名"] },
    { type: "name", keywords: ["姓名", "name", "realname"] },
    { type: "id_number", keywords: ["身份证", "证件号码", "证件号", "idnumber", "身份证号"] },
    { type: "hometown", keywords: ["籍贯", "生源地", "nativeplace", "hometown"] },
    { type: "region", keywords: ["国家/地区", "国家地区", "country", "region", "地区", "citizenship", "nationality"] },
    { type: "college", keywords: ["学院", "院系", "college", "faculty"] },
    { type: "school_other", keywords: ["institutionothers", "其他院校", "其他学校"] },
    { type: "school", keywords: ["学校", "院校", "大学", "school", "university", "institution", "universityname"] },
    { type: "major", keywords: ["专业", "major"] },
    { type: "degree", keywords: ["学历", "学位", "培养层次", "degree", "highestlevelofeducation", "educationlevel"] },
    { type: "company", keywords: ["公司", "工作单位", "实习单位", "所在单位", "单位名称", "雇主", "employer", "company", "employername"] },
    { type: "position", keywords: ["职位", "岗位", "职务", "职称", "jobtitle", "position", "positiontitle"] },
    { type: "department", keywords: ["部门", "department", "dept", "division"] },
    { type: "referee", keywords: ["证明人", "推荐人", "介绍人", "referee", "reference"] },
    { type: "business_second", keywords: ["secondmostpreferredbusiness", "secondpreferredbusiness", "第二志愿业务", "次选业务"] },
    { type: "business_first", keywords: ["mostpreferredbusiness", "firstpreferredbusiness", "第一志愿业务", "首选业务"] },
    { type: "english_test", keywords: ["ielts", "toefl", "tofel", "雅思", "托福"] }
  ];

  // 姓名相关负向词：只拦「姓名 vs 英文名/拼音」这类同义字段，
  // 不能全局拦含 english 的 label（否则 Spoken English / English Test 永远匹配不上）
  const NAME_NEGATIVES = /拼音|pinyin|英文名|英文姓名|englishname|缩略|缩写|首字母|全拼|简拼/;

  function normalizeText(value) {
    return String(value ?? "")
      .toLowerCase()
      .replace(/[\s:：*（）()【】\[\]\-_/.]+/g, "");
  }

  function inferFieldSemantic(field) {
    const haystack = normalizeText([
      field?.label, field?.placeholder, field?.name, field?.idAttr, field?.ariaLabel
    ].filter(Boolean).join(" "));
    return FIELD_SEMANTICS.find((item) => item.keywords.some((keyword) => haystack.includes(normalizeText(keyword))))?.type || "";
  }

  // 按钮条目（key）是否与页面字段匹配：语义一致优先，其次文本包含
  function keyMatchesField(key, group, field) {
    const normKey = normalizeText(key);
    const normGroup = normalizeText(group);
    const normLabel = normalizeText([
      field?.label, field?.placeholder, field?.name, field?.idAttr, field?.ariaLabel
    ].filter(Boolean).join(" "));
    if (!normLabel || !normKey) return false;

    const keySemantic = inferFieldSemantic({ label: key });
    const fieldSemantic = inferFieldSemantic(field);
    // 拼音与中文名严格互斥：姓名拼音条目只命中拼音字段；中文姓名绝不碰拼音字段（防子串兜底误填）
    if (keySemantic === "pinyin" || fieldSemantic === "pinyin") {
      return keySemantic === "pinyin" && fieldSemantic === "pinyin";
    }
    // 父母字段与普通字段严格互斥：姓名/手机/政治面貌等语义会撞父亲/母亲同名字段，双向拦截
    const FAMILY_RE = /父亲|母亲/;
    if (FAMILY_RE.test(normKey) !== FAMILY_RE.test(normLabel)) return false;
    // 紧急联络人字段同理：紧急联络人姓名/手机号会撞本人姓名/手机（name/phone 语义），双向拦截
    const EMERGENCY_RE = /紧急|联络人|联系人/;
    if (EMERGENCY_RE.test(normKey) !== EMERGENCY_RE.test(normLabel)) return false;
    if (normKey !== normLabel && ["name", "pinyin"].includes(keySemantic) && NAME_NEGATIVES.test(normLabel)) return false;
    // 「最近毕业专业」「最高专业」等汇总字段不是教育段专业：major 语义拒绝此类修饰 label
    if (keySemantic === "major" && normKey !== normLabel && /最近|最高/.test(normLabel)) return false;
    // 英文姓名四件套严格互斥：First/Last/Chinese/Preferred Name 不能互相串填，
    // 也防止「姓名」泛语义落到英文 first/last name 字段
    if (["first_name", "last_name", "chinese_name", "preferred_name"].includes(keySemantic) && fieldSemantic !== keySemantic) return false;
    if (keySemantic === "name" && ["first_name", "last_name", "chinese_name", "preferred_name"].includes(fieldSemantic)) return false;
    // Institution 与 Institution (Others) 互斥：有下拉院校时不要把校名填进 Others 文本框
    if (keySemantic === "school_other" && fieldSemantic !== "school_other") return false;
    if (keySemantic === "school" && fieldSemantic === "school_other") return false;
    // 第一/第二志愿业务互斥：Second 的 label 里也含 Most Preferred Business，靠语义拦住
    if (keySemantic === "business_first" && fieldSemantic === "business_second") return false;
    if (keySemantic === "business_second" && fieldSemantic === "business_first") return false;
    if (keySemantic && fieldSemantic === keySemantic) {
      return true;
    }
    if (normLabel.includes(normKey) || normKey.includes(normLabel)) return true;
    if (normGroup && normGroup.includes(normLabel)) return true;
    return false;
  }

  // 值是否适合该控件（select 需有匹配选项；邮箱/手机做基本格式校验）
  function isValueValidForField(field, value) {
    const text = String(value ?? "").trim();
    if (!text) return false;
    if (field?.inputType === "select" && Array.isArray(field?.options) && field.options.length) {
      return field.options.some((option) => normalizeText(option) === normalizeText(text));
    }
    if (field?.inputType === "radio" && Array.isArray(field?.options) && field.options.length) {
      return field.options.some((option) => normalizeText(option) === normalizeText(text));
    }
    const semantic = inferFieldSemantic(field);
    switch (semantic) {
      case "email":
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
      case "phone":
        return /[+\d][\d\s-]{6,}/.test(text);
      case "birth_date":
        return /(\d{4}[-/.年]\d{1,2}([-/.\月]\d{1,2}日?)?)/.test(text);
      case "gender":
        return /(男|女|male|female)/i.test(text);
      case "id_number":
        return /^[0-9xX]{8,18}$/.test(text.replace(/\s/g, ""));
      case "name":
        return text.length <= 30 && !/@/.test(text) && !/\d{5,}/.test(text);
      default:
        return true;
    }
  }

  // "2005.08.17" / "2026-9" → "2026-09-01"（type=date/month 控件用）
  function normalizeDateValue(value) {
    const match = String(value ?? "").trim().match(/^(\d{4})[.年/-](\d{1,2})(?:[.月/-](\d{1,2}))?/);
    if (!match) return value;
    const month = String(match[2]).padStart(2, "0");
    const day = match[3] ? String(match[3]).padStart(2, "0") : "01";
    return `${match[1]}-${month}-${day}`;
  }

  const helpers = { normalizeText, inferFieldSemantic, keyMatchesField, isValueValidForField, normalizeDateValue };
  globalScope.ResumeLiteHelpers = helpers;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = helpers;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);