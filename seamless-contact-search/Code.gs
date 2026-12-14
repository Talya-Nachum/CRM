/**
 * חיפוש אנשי קשר B2B - כלי פנימי מעל ה-API הרשמי של Seamless.AI
 * (ר' https://docs.seamless.ai - Contact Search API + Contact Research API).
 *
 * זרימה: תיבת חיפוש חופשית בעברית בתבנית "<תפקיד> של <חברה>" (למשל
 * "CTO של תנובה") → חיפוש מועמדים (בלי פרטי קשר, רק רשימה) → בחירת מועמד
 * → "חשיפת פרטים" (צורכת קרדיטים אמיתיים מהחשבון) → אימייל + טלפון.
 *
 * בכוונה בלי בינה מלאכותית/API נוסף לפענוח השאילתה (בקשה מפורשת של הלקוחה,
 * 10/12 - לא רוצה חשבון/כרטיס אשראי נוסף) - הפענוח הוא חלוקה פשוטה לפי
 * המילה "של", עם טבלאות מיפוי עברית→אנגלית שהלקוחה עורכת ישירות בגיליון
 * (בדיוק כמו רשימת הסטטוסים/תבניות בדשבורדי הלידים).
 */

var SEAMLESS_SEARCH_URL = 'https://api.seamless.ai/api/client/v1/search/contacts';
var SEAMLESS_RESEARCH_SINGLE_URL = 'https://api.seamless.ai/api/client/v1/contacts/research/single';
var SEAMLESS_POLL_URL = 'https://api.seamless.ai/api/client/v1/contacts/research/poll';
// כל תוצאת חיפוש צורכת קרדיט - לא מציגים הכל בבת אחת (יכולות להיות מאות),
// אלא עמוד של 20 בכל פעם + כפתור "טען עוד" (ר' loadMoreContacts_, 14/12).
var SEARCH_RESULT_LIMIT = 20;

var COMPANY_MAP_SHEET_NAME = 'מיפוי חברות';
var ROLE_MAP_SHEET_NAME = 'מיפוי תפקידים';
var NAME_MAP_SHEET_NAME = 'מיפוי שמות';
var LOG_SHEET_NAME = 'יומן חיפושים';
var CACHE_SHEET_NAME = 'אנשי קשר שנחשפו';
var CACHE_FIELDS = ['searchResultId', 'fullName', 'jobTitle', 'companyName', 'email', 'emailConfidence', 'emailStatus', 'phone', 'phoneType', 'city', 'state', 'revealedAt'];

// ברירת מחדל לדוגמה - הלקוחה מוסיפה שורות בעצמה בגיליון בהמשך, בדיוק כמו
// רשימת הסטטוסים/תבניות בדשבורדי הלידים (אין כפתור ניהול בממשק בכוונה).
var DEFAULT_COMPANY_MAP = [
  ['תנובה', 'Tnuva'],
  ['טבע', 'Teva Pharmaceutical'],
  ['בנק הפועלים', 'Bank Hapoalim'],
  ['בנק לאומי', 'Bank Leumi']
];
var DEFAULT_ROLE_MAP = [
  ['מנכ"ל', 'CEO'],
  ['סמנכ"ל כספים', 'CFO'],
  ['סמנכ"ל שיווק', 'VP Marketing'],
  ['סמנכ"ל טכנולוגיות', 'CTO'],
  ['מנהל שיווק', 'Marketing Manager'],
  ['מנהל מכירות', 'Sales Manager']
];
// שורת דוגמה בלבד להמחשת הפורמט (למחוק/להחליף) - בניגוד למיפוי חברות/תפקידים,
// אין רשימת שמות "גנרית" הגיונית מראש; כל שם נוסף בפועל ע"י הצוות כשנתקלים
// בו לראשונה (למשל אחרי שמוצאים את האיות האנגלי הנכון ישירות בסימלס, 13/12).
var DEFAULT_NAME_MAP = [
  ['ישראל ישראלי', 'Israel Israeli']
];

// מילים/ביטויים שנגררים בסוף השאילתה ("עם נייד" וכו') ולא חלק משם החברה -
// מוסרים לפני החיפוש כדי שלא "יזהמו" את חיפוש שם החברה.
var TRAILING_NOISE = ['עם נייד', 'עם טלפון', 'עם מייל', 'עם אימייל', 'בבקשה', 'תודה'];

/* ============================== Web entry point ============================== */

function doGet() {
  ensureSheets_();
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('חיפוש אנשי קשר')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/* ============================== Sheets bootstrap ============================== */

function ensureSheets_() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    ensureSheetsLocked_();
  } finally {
    lock.releaseLock();
  }
}

function ensureSheetsLocked_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var companySheet = ss.getSheetByName(COMPANY_MAP_SHEET_NAME);
  if (!companySheet) {
    companySheet = ss.insertSheet(COMPANY_MAP_SHEET_NAME);
    companySheet.getRange(1, 1, 1, 2).setValues([['בעברית', 'שם ב-Seamless (אנגלית)']]).setFontWeight('bold');
    companySheet.getRange(2, 1, DEFAULT_COMPANY_MAP.length, 2).setValues(DEFAULT_COMPANY_MAP);
  }

  var roleSheet = ss.getSheetByName(ROLE_MAP_SHEET_NAME);
  if (!roleSheet) {
    roleSheet = ss.insertSheet(ROLE_MAP_SHEET_NAME);
    roleSheet.getRange(1, 1, 1, 2).setValues([['בעברית', 'תפקיד ב-Seamless (אנגלית)']]).setFontWeight('bold');
    roleSheet.getRange(2, 1, DEFAULT_ROLE_MAP.length, 2).setValues(DEFAULT_ROLE_MAP);
  }

  var nameSheet = ss.getSheetByName(NAME_MAP_SHEET_NAME);
  if (!nameSheet) {
    nameSheet = ss.insertSheet(NAME_MAP_SHEET_NAME);
    nameSheet.getRange(1, 1, 1, 2).setValues([['בעברית', 'שם מלא ב-Seamless (אנגלית)']]).setFontWeight('bold');
    nameSheet.getRange(2, 1, DEFAULT_NAME_MAP.length, 2).setValues(DEFAULT_NAME_MAP);
  }

  var logSheet = ss.getSheetByName(LOG_SHEET_NAME);
  if (!logSheet) {
    logSheet = ss.insertSheet(LOG_SHEET_NAME);
    logSheet.getRange(1, 1, 1, 5)
      .setValues([['תאריך', 'פעולה', 'שאילתה', 'שם שנמצא', 'תוצאות']])
      .setFontWeight('bold').setBackground('#181a2e').setFontColor('#ffffff');
    logSheet.setFrozenRows(1);
  }

  var cacheSheet = ss.getSheetByName(CACHE_SHEET_NAME);
  if (!cacheSheet) {
    cacheSheet = ss.insertSheet(CACHE_SHEET_NAME);
    cacheSheet.getRange(1, 1, 1, CACHE_FIELDS.length).setValues([CACHE_FIELDS]).setFontWeight('bold');
    cacheSheet.setFrozenRows(1);
  }
}

function getMapFromSheet_(sheetName) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  var lastRow = sheet.getLastRow();
  var map = {};
  if (lastRow < 2) return map;
  sheet.getRange(2, 1, lastRow - 1, 2).getValues().forEach(function (r) {
    var key = String(r[0] || '').trim();
    var value = String(r[1] || '').trim();
    if (key && value) map[key] = value;
  });
  return map;
}

/* ============================== Query parsing ============================== */

/**
 * מחלקת שאילתה חופשית לתבנית "<תפקיד> של <חברה>" - המילה "של" היא המפריד
 * היחיד (בכוונה, בלי בינה מלאכותית - ר' הערת הכותרת). אם "של" לא נמצא,
 * כל הטקסט מתפרש כשם איש קשר (חיפוש לפי שם מלא - ר' searchContacts),
 * כי בפועל כך משתמשים בזה כשאין הקשר של תפקיד/חברה ("ערן זרביאן", 13/12).
 */
function parseQuery_(text) {
  var clean = String(text || '').trim();
  var idx = clean.indexOf(' של ');
  var role = '', company = clean;
  var hasRoleSplit = idx !== -1;
  if (hasRoleSplit) {
    role = clean.slice(0, idx).trim();
    company = clean.slice(idx + 4).trim();
  }
  TRAILING_NOISE.forEach(function (phrase) {
    var re = new RegExp('\\s*' + phrase + '\\s*$');
    company = company.replace(re, '').trim();
  });
  return { role: role, company: company, hasRoleSplit: hasRoleSplit };
}

function mapRole_(role) {
  if (!role) return '';
  var map = getMapFromSheet_(ROLE_MAP_SHEET_NAME);
  return map[role] || role;
}

/**
 * מיפוי חברה עברית→אנגלית. קודם כל הטאב "מיפוי חברות" (תיקון ידני - גובר
 * תמיד), ואם אין שם - תרגום אוטומטי (ר' translateToEnglish_, 13/12).
 */
function mapCompany_(company) {
  if (!company) return '';
  var map = getMapFromSheet_(COMPANY_MAP_SHEET_NAME);
  if (map[company]) return map[company];
  return translateToEnglish_(company);
}

/**
 * מיפוי שם איש קשר עברית→אנגלית. קודם כל הטאב "מיפוי שמות" (תיקון ידני -
 * גובר תמיד, לשמות נדירים שהתרגום האוטומטי מפספס), ואם אין שם - תרגום
 * אוטומטי (ר' translateToEnglish_, 13/12).
 */
function mapName_(name) {
  if (!name) return '';
  var map = getMapFromSheet_(NAME_MAP_SHEET_NAME);
  if (map[name]) return map[name];
  return translateToEnglish_(name);
}

/**
 * תרגום אוטומטי עברית→אנגלית דרך LanguageApp (שירות Google Translate המובנה
 * ב-Apps Script, חינמי לגמרי, בלי חשבון/כרטיס נוסף - ר' הערת הכותרת של
 * הקובץ) - לא מושלם, אבל עובד הגיונית לרוב המקרים בלי שום פעולה ידנית,
 * בניגוד לתעתיק אות-באות שניסינו קודם וטעה בגסות (13/12). מנסים כמה קודי
 * שפת-מקור (ריק = זיהוי אוטומטי של גוגל, ואז שני הקודים ההיסטוריים לעברית)
 * כי לא היינו בטוחים איזה מהם ה-LanguageApp מכיר.
 */
function translateToEnglish_(text) {
  var sourceLangsToTry = ['', 'he', 'iw'];
  for (var i = 0; i < sourceLangsToTry.length; i++) {
    try {
      var translated = LanguageApp.translate(text, sourceLangsToTry[i], 'en');
      if (translated && translated !== text) return translated;
    } catch (e) {
      // הקוד הזה לא נתמך/נכשל - ממשיכים לנסות את הבא
    }
  }
  return text; // כל הניסיונות נכשלו - ממשיכים עם הטקסט המקורי במקום לקרוס
}

/* ============================== Seamless API ============================== */

function getSeamlessAuthHeader_() {
  var key = (PropertiesService.getScriptProperties().getProperty('SEAMLESS_API_KEY') || '').trim();
  if (!key) throw new Error('חסר מפתח SEAMLESS_API_KEY ב-Script Properties');
  return key;
}

function seamlessFetch_(url, payload) {
  var response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Token: getSeamlessAuthHeader_() },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  var body = response.getContentText();
  if (code >= 400) {
    throw new Error('שגיאה מ-Seamless (' + code + '): ' + body.slice(0, 300));
  }
  return JSON.parse(body);
}

/**
 * חיפוש מועמדים (שלב 1) - מחזיר עמוד ראשון (SEARCH_RESULT_LIMIT, ר' "טען
 * עוד" ב-loadMoreContacts) בלי אימייל/טלפון (אלה לא נחשפים בשלב הזה, ר'
 * Contact Search API). כל תוצאה שמוחזרת צורכת קרדיט אחד.
 *
 * שתי צורות שאילתה: "<תפקיד> של <חברה>" (jobTitle+companyName), או - בלי
 * "של" - לא ידוע מראש אם זו חברה ("מכללת רמת גן") או שם איש קשר ("ערן
 * זרביאן"), אז מנסים קודם כחברה (ברירת המחדל ההיסטורית) ורק אם לא נמצא
 * כלום - כשם איש קשר (fullName). שני המקרים עוברים דרך מיפוי עברית→אנגלית
 * (ידני קודם, אחרת תרגום אוטומטי - ר' mapCompany_/mapName_, 13/12).
 */
function searchContacts(freeText) {
  ensureSheets_();
  var parsed = parseQuery_(freeText);
  var role = '', company = '', fieldType = '';
  var page;

  if (parsed.hasRoleSplit) {
    role = mapRole_(parsed.role);
    company = mapCompany_(parsed.company);
    if (!company) throw new Error('לא זוהה שם חברה בשאילתה - צריך תבנית "תפקיד של חברה"');
    fieldType = 'companyName';
    var payload = { limit: SEARCH_RESULT_LIMIT, companyName: [company] };
    if (role) payload.jobTitle = [role];
    page = runSeamlessSearch_(payload);
  } else {
    var asCompany = mapCompany_(parsed.company);
    page = runSeamlessSearch_({ limit: SEARCH_RESULT_LIMIT, companyName: [asCompany] });
    if (page.candidates.length > 0) {
      company = asCompany;
      fieldType = 'companyName';
      saveMapping_(COMPANY_MAP_SHEET_NAME, parsed.company, asCompany);
    } else {
      var asName = mapName_(parsed.company);
      page = runSeamlessSearch_({ limit: SEARCH_RESULT_LIMIT, fullName: [asName] });
      company = asName;
      fieldType = 'fullName';
      // Google Translate לא תמיד עקבי לאותו קלט בדיוק (לפעמים "Eran Zarbian",
      // לפעמים "Eran Zariban") - ברגע שתרגום מסוים הוכח כמוצא תוצאות, שומרים
      // אותו כדי שחיפושים הבאים לאותו שם ישתמשו בו ישירות בלי להיות תלויים
      // שוב בניחוש של גוגל (13/12).
      if (page.candidates.length > 0) saveMapping_(NAME_MAP_SHEET_NAME, parsed.company, asName);
    }
  }

  logSearch_(freeText, role, company, page.candidates.length);
  return {
    candidates: page.candidates,
    roleUsed: role,
    companyUsed: company,
    fieldType: fieldType,
    nextToken: page.nextToken,
    total: page.total
  };
}

/**
 * "טען עוד תוצאות" - ממשיכה חיפוש קיים עם nextToken שהתקבל מהעמוד הקודם.
 * מקבלת את אותו fieldType/value/role שכבר הוכחו כמוצאים תוצאות (ר'
 * searchContacts) כדי לא לחזור על ניסיון חברה-מול-שם מחדש בכל עמוד, 14/12.
 */
function loadMoreContacts(fieldType, value, roleUsed, nextToken) {
  ensureSheets_();
  var payload = { limit: SEARCH_RESULT_LIMIT, nextToken: nextToken };
  payload[fieldType] = [value];
  if (fieldType === 'companyName' && roleUsed) payload.jobTitle = [roleUsed];

  var page = runSeamlessSearch_(payload);
  logSearch_('(טען עוד) ' + value, roleUsed, value, page.candidates.length);
  return { candidates: page.candidates, nextToken: page.nextToken, total: page.total };
}

function runSeamlessSearch_(payload) {
  var result = seamlessFetch_(SEAMLESS_SEARCH_URL, payload);
  var supplemental = result.supplementalData || {};
  return {
    candidates: (result.data || []).map(function (c) {
      return {
        searchResultId: c.searchResultId,
        fullName: c.fullName,
        jobTitle: c.jobTitle,
        companyName: c.companyName,
        city: c.city,
        state: c.state,
        country: c.country
      };
    }),
    nextToken: supplemental.isMore ? (supplemental.nextToken || null) : null,
    total: supplemental.total
  };
}

function saveMapping_(sheetName, hebrewText, englishText) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var existing = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < existing.length; i++) {
      if (String(existing[i][0]).trim() === hebrewText) return; // כבר קיים - לא כותבים כפול
    }
  }
  sheet.appendRow([hebrewText, englishText]);
}

/**
 * חשיפת פרטי קשר (שלב 2, "חשיפת פרטים" בממשק) - פנייה אסינכרונית: שולחים
 * searchResultId, מקבלים requestId, ואז פולינג (בדיקה חוזרת) עד שהסטטוס
 * "done" - לוקח בד"כ כמה שניות. צורכת קרדיטים אמיתיים (6 לכל איש קשר,
 * אימייל+טלפון) - לכן זה שלב נפרד ומכוון, לא אוטומטי על כל תוצאות החיפוש.
 */
function revealContact(searchResultId, displayLabel) {
  ensureSheets_();

  var cached = getCachedContact_(searchResultId);
  if (cached) return cached;

  var started = seamlessFetch_(SEAMLESS_RESEARCH_SINGLE_URL, { searchResultId: searchResultId });
  var requestId = started.requestId || (started.data && started.data[0] && started.data[0].requestId);
  if (!requestId) throw new Error('לא התקבל מזהה בקשה מ-Seamless');

  var attempts = 0;
  var maxAttempts = 15; // עד כ-30 שניות (2 שניות בין ניסיונות)
  while (attempts < maxAttempts) {
    Utilities.sleep(2000);
    attempts++;
    var pollResult = seamlessPoll_(requestId);
    var entry = pollResult.data && pollResult.data[0];
    if (!entry) continue;

    if (entry.status === 'done' || (entry.status === 'duplicate' && entry.contact)) {
      var fields = contactToFields_(entry.contact);
      logReveal_(displayLabel);
      cacheContact_(searchResultId, fields);
      return fields;
    }
    if (entry.status === 'not found' || entry.status === 'missing' || entry.status === 'error' || entry.status === 'duplicate') {
      // 'duplicate' בלי contact מצורף אומר שסימלס כבר חקרו את איש הקשר הזה
      // בעבר (אולי דרך חיפוש קודם שלנו) אבל לא שלחו הפעם את הפרטים עצמם -
      // אם היה לנו קאש היינו כבר חוזרים ממנו למעלה, אז זו באמת תקלה/חוסר מידע.
      throw new Error('לא נמצאו פרטי קשר (סטטוס: ' + entry.status + ')');
    }
    // 'queued' / 'researching' - ממשיכים לנסות
  }
  throw new Error('החשיפה לוקחת יותר זמן מהרגיל - נסי שוב בעוד רגע');
}

function seamlessPoll_(requestId) {
  var response = UrlFetchApp.fetch(
    SEAMLESS_POLL_URL + '?requestIds=' + encodeURIComponent(requestId),
    { method: 'get', headers: { Token: getSeamlessAuthHeader_() }, muteHttpExceptions: true }
  );
  var code = response.getResponseCode();
  var body = response.getContentText();
  if (code >= 400) throw new Error('שגיאת פולינג מ-Seamless (' + code + '): ' + body.slice(0, 300));
  return JSON.parse(body);
}

/**
 * קאש מקומי של פרטים שכבר נחשפו (לפי searchResultId) - נבדק *לפני* כל פנייה
 * לסימלס ב-revealContact. פותר שני דברים: (1) לא תלויים בהתנהגות הלא-עקבית
 * של סימלס בבקשת חשיפה חוזרת לאותו איש קשר (לפעמים מחזירים "לא נמצא" בפעם
 * השנייה), (2) חוסך קרדיטים אמיתיים - חשיפה חוזרת לאותו איש קשר היא בחינם.
 */
function getCachedContact_(searchResultId) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CACHE_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(searchResultId)) {
      var row = sheet.getRange(i + 2, 1, 1, CACHE_FIELDS.length).getValues()[0];
      var fields = {};
      CACHE_FIELDS.forEach(function (key, idx) { fields[key] = row[idx]; });
      delete fields.searchResultId;
      delete fields.revealedAt;
      return fields;
    }
  }
  return null;
}

function cacheContact_(searchResultId, fields) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CACHE_SHEET_NAME);
  var row = CACHE_FIELDS.map(function (key) {
    if (key === 'searchResultId') return searchResultId;
    if (key === 'revealedAt') return new Date();
    return fields[key] || '';
  });
  sheet.appendRow(row);
}

function contactToFields_(contact) {
  contact = contact || {};
  var loc = contact.contactLocation || {};
  return {
    fullName: contact.fullName || '',
    jobTitle: contact.jobTitle || '',
    companyName: contact.companyName || '',
    email: contact.email || '',
    emailConfidence: contact.email1TotalAI || '',
    emailStatus: contact.email1EmailAI || '',
    phone: contact.contactPhone1 || '',
    phoneType: contact.contactPhone1DataType || '',
    city: loc.city || '',
    state: loc.stateAbbr || loc.state || ''
  };
}

/* ============================== Usage log + stats ============================== */

function logSearch_(query, role, company, resultCount) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOG_SHEET_NAME);
  sheet.appendRow([new Date(), 'חיפוש', query, role + ' / ' + company, resultCount]);
}

function logReveal_(displayLabel) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOG_SHEET_NAME);
  sheet.appendRow([new Date(), 'חשיפה', displayLabel || '', '', '']);
}

/**
 * סטטיסטיקות שימוש אמיתיות (לא "יתרת קרדיטים" - אין ל-Seamless API endpoint
 * מתועד לכך, אז לא מציגים מספר שלא בטוח שנכון). "קרדיטים משוערים" הוא
 * חישוב משוער בלבד (לא יתרה אמיתית מהחשבון): חיפוש=קרדיט לכל תוצאה שהוחזרה,
 * חשיפה=6 קרדיטים.
 */
function getStats() {
  ensureSheets_();
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOG_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { searchesThisMonth: 0, revealsThisMonth: 0, revealsToday: 0, estimatedCreditsThisMonth: 0 };
  }

  var rows = sheet.getRange(2, 1, lastRow - 1, 5).getValues();
  var now = new Date();
  var todayStr = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM-dd');

  var searchesThisMonth = 0, revealsThisMonth = 0, revealsToday = 0, estimatedCredits = 0;
  rows.forEach(function (r) {
    var date = r[0];
    if (!(date instanceof Date)) return;
    var sameMonth = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    if (!sameMonth) return;

    if (r[1] === 'חיפוש') {
      searchesThisMonth++;
      estimatedCredits += Number(r[4]) || 0;
    } else if (r[1] === 'חשיפה') {
      revealsThisMonth++;
      estimatedCredits += 6;
      var dateStr = Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      if (dateStr === todayStr) revealsToday++;
    }
  });

  return {
    searchesThisMonth: searchesThisMonth,
    revealsThisMonth: revealsThisMonth,
    revealsToday: revealsToday,
    estimatedCreditsThisMonth: estimatedCredits
  };
}
