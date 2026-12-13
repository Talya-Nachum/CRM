/**
 * שליחת וואטסאפ אישית לכל אנשת צוות - קישור נפרד לכל אחת (?user=מפתח),
 * פרויקט Apps Script אחד משותף לכולן (לא 5 פרויקטים נפרדים - בקשה מפורשת
 * של הלקוחה, 08/12). כל אחת רואה רק את התבניות והתשובות שלה; טליה (מפתח
 * ADMIN_KEY) רואה הכל, מכולן יחד.
 *
 * בכוונה בלי טבלת "לידים" - זה לא CRM, רק כלי שליחה + תיעוד תשובות קצר
 * ("אני רוצה שיהיה רק מקום להכניס מספר טלפון ושם איש קשר, ולבחור תבנית").
 *
 * שליחת הוואטסאפ משתמשת ב-API של אינפוריו (capi.inforu.co.il) - אותו
 * חשבון/מספר כמו שאר המערכות של מיטוב (ר' README.md).
 */

// === התאמה - שמות הצוות וההתאמה שלהן למפתח שמופיע ב-URL (?user=...) ===
// TODO(client): לעדכן אם מתווספת/יורדת אנשת צוות - המפתח (באנגלית, משמאל)
// הוא זה שמופיע בקישור שכל אחת מקבלת, השם (מימין) הוא מה שמוצג בממשק.
var TEAM_MEMBERS = {
  chagit: 'חגית',
  shirly: 'שירלי',
  edna: 'עדנה',
  pinczi: 'פינצי'
};
var ADMIN_KEY = 'talya'; // קישור טליה - רואה את כל השליחות/תשובות של כולן יחד
var ADMIN_DISPLAY_NAME = 'טליה (ניהול)';

// --- אינפוריו (וואטסאפ) - אותו endpoint ואותו פורמט כמו שאר המערכות ---
var INFORU_ENDPOINT = 'https://capi.inforu.co.il/api/v2/WhatsApp/SendWhatsApp';
// שליחת טקסט חופשי (לא תבנית) - רק בתוך חלון 24 השעות מהתשובה האחרונה של
// איש הקשר (מדיניות WhatsApp Business, לא רק אינפוריו). מאושר מול תמיכת
// אינפוריו, 13/12: {"Data":{"Message":"...","Phone":"..."}}, אותו Basic Auth.
var INFORU_CHAT_ENDPOINT = 'https://capi.inforu.co.il/api/v2/WhatsApp/SendWhatsAppChat';
var REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

var TEMPLATES_SHEET_NAME = 'תבניות';
var LOG_SHEET_NAME = 'שליחות';
var MSG_SHEET_NAME = 'הודעות';

// כל הודעה (יוצאת/נכנסת) בנפרד - בשביל "כל השיחה", לא רק התשובה האחרונה
// (ר' LOG_FIELDS.replyText/replyAt למעלה - אלה נשארים כ"תצוגה מקדימה"
// מהירה ברשימה הראשית, אבל ההיסטוריה המלאה חיה כאן).
var MSG_FIELDS = [
  { key: 'id', label: 'מזהה' },
  { key: 'entryId', label: 'מזהה שליחה' },
  { key: 'direction', label: 'כיוון' }, // 'out' (יצאה מאיתנו) / 'in' (הגיעה מאיש הקשר)
  { key: 'text', label: 'טקסט' },
  { key: 'sentAt', label: 'תאריך' }
];

// ברירת מחדל לדוגמה בלבד - כל אחת מוסיפה/מעדכנת את התבניות שלה ישירות
// בגיליון (טאב "תבניות"), בדיוק כמו רשימת הסטטוסים בדשבורדי הלידים - אין
// כפתור ניהול בממשק בכוונה, הגישה לגיליון עצמו היא ההרשאה היחידה.
var DEFAULT_TEMPLATES = [
  ['תזכורת פגישה', 'להשלים', 'חגית'],
  ['הצעת מחיר - מעקב', 'להשלים', 'חגית'],
  ['תזכורת פגישה', 'להשלים', 'שירלי'],
  ['תודה על הפנייה', 'להשלים', 'שירלי'],
  ['תזכורת פגישה', 'להשלים', 'עדנה'],
  ['תזכורת פגישה', 'להשלים', 'פינצי']
];

// סדר העמודות בגיליון "שליחות" - מקור אמת יחיד לכל הקוד וה-UI
var LOG_FIELDS = [
  { key: 'id', label: 'מזהה' },
  { key: 'sentAt', label: 'תאריך שליחה' },
  { key: 'sentBy', label: 'נשלח על ידי' },
  { key: 'contactName', label: 'שם איש קשר' },
  { key: 'phone', label: 'טלפון' },
  { key: 'templateName', label: 'תבנית' },
  { key: 'replyText', label: 'תשובה' },
  { key: 'replyAt', label: 'תאריך תשובה' },
  // סטטוס: 'ממתין' (ברירת מחדל אחרי שליחה) / 'נשמר' (אחרי לחיצה על "שמירה",
  // יוצא מהרשימה הפעילה אבל נשאר בגיליון לתיעוד). "מחיקה" מוחקת את השורה
  // ממש, לא רק משנה סטטוס - בקשה מפורשת ("שימחק כדי שירד מהרשימה").
  { key: 'status', label: 'סטטוס' }
];

/* ============================== Web entry points ============================== */

function doGet(e) {
  ensureSheets_();
  var userKey = (e && e.parameter && e.parameter.user) || '';
  var template = HtmlService.createTemplateFromFile('Index');
  template.userKey = userKey;
  return template.evaluate()
    .setTitle('שליחת וואטסאפ אישית')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * תשובות נכנסות מוואטסאפ (webhook של אינפוריו, מגיע דרך הרילה של המערכת
 * הראשית - ר' BUILD-GUIDE.md של templates/client-leads-page, "חיבור
 * ה-Webhook של תשובות"). אותו מבנה JSON בדיוק כמו בכל שאר המערכות:
 * { "Data": [ { "Value": "<טלפון>", "Message": "<תשובה>" } ] }
 */
function doPost(e) {
  try {
    ensureSheets_();
    var payload = parseIncomingPayload_(e);
    if (payload && Array.isArray(payload.Data)) {
      handleInforuReply_(payload.Data);
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function parseIncomingPayload_(e) {
  if (e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (err) {
      return {};
    }
  }
  return {};
}

/* ============================== Person identity ============================== */

/**
 * מאמתת את מפתח המשתמשת מה-URL (?user=...) מול TEAM_MEMBERS/ADMIN_KEY.
 * כל שאר הפונקציות (getTemplates/getEntries/sendPersonalWhatsApp וכו')
 * מקבלות userKey כפרמטר מהלקוח ובודקות דרך הפונקציה הזו - אין "זיכרון"
 * התחברות בצד שרת, הזיהוי הוא כל כולו לפי הקישור שלחצו עליו.
 */
function getPersonInfo(userKey) {
  var isAdmin = userKey === ADMIN_KEY;
  var displayName = isAdmin ? ADMIN_DISPLAY_NAME : (TEAM_MEMBERS[userKey] || '');
  return {
    valid: isAdmin || !!TEAM_MEMBERS[userKey],
    userKey: userKey,
    displayName: displayName,
    isAdmin: isAdmin
  };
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

  var templatesSheet = ss.getSheetByName(TEMPLATES_SHEET_NAME);
  if (!templatesSheet) {
    templatesSheet = ss.insertSheet(TEMPLATES_SHEET_NAME);
    templatesSheet.getRange(1, 1, 1, 3).setValues([['שם תבנית', 'מספר תבנית', 'שם']]).setFontWeight('bold');
    templatesSheet.getRange(2, 1, DEFAULT_TEMPLATES.length, 3).setValues(DEFAULT_TEMPLATES);
  }

  var headers = LOG_FIELDS.map(function (f) { return f.label; });
  var logSheet = ss.getSheetByName(LOG_SHEET_NAME);
  if (!logSheet) {
    logSheet = ss.insertSheet(LOG_SHEET_NAME);
    logSheet.getRange(1, 1, 1, headers.length)
      .setValues([headers])
      .setFontWeight('bold')
      .setBackground('#16213a')
      .setFontColor('#ffffff');
    logSheet.setFrozenRows(1);
    logSheet.autoResizeColumns(1, headers.length);
  }

  var msgHeaders = MSG_FIELDS.map(function (f) { return f.label; });
  var msgSheet = ss.getSheetByName(MSG_SHEET_NAME);
  if (!msgSheet) {
    msgSheet = ss.insertSheet(MSG_SHEET_NAME);
    msgSheet.getRange(1, 1, 1, msgHeaders.length)
      .setValues([msgHeaders])
      .setFontWeight('bold')
      .setBackground('#16213a')
      .setFontColor('#ffffff');
    msgSheet.setFrozenRows(1);
  }
}

function getTemplatesSheet_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TEMPLATES_SHEET_NAME);
}

function getLogSheet_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOG_SHEET_NAME);
}

function logFieldIndex_(key) {
  return LOG_FIELDS.map(function (f) { return f.key; }).indexOf(key);
}

/* ============================== Templates (per person) ============================== */

/**
 * מחזירה רק את התבניות ששויכו לאותה אנשת צוות (עמודה "שם" בטאב "תבניות",
 * שוות לשם התצוגה שלה בדיוק) - כל אחת רואה רק את שלה. טליה (admin) רואה
 * את כל התבניות של כולן יחד (לא נשלחת בעצמה דרך הממשק הזה בדרך כלל, אבל
 * אין סיבה לחסום).
 */
function getTemplates(userKey) {
  ensureSheets_();
  var info = getPersonInfo(userKey);
  if (!info.valid) return [];

  var sheet = getTemplatesSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var rows = sheet.getRange(2, 1, lastRow - 1, 3).getValues();

  return rows
    .filter(function (r) { return r[0] && (info.isAdmin || String(r[2]).trim() === info.displayName); })
    .map(function (r) { return { name: String(r[0]), templateId: String(r[1] || ''), person: String(r[2] || '') }; });
}

/* ============================== Send + log ============================== */

function getInforuAuthHeader_() {
  var props = PropertiesService.getScriptProperties();
  var username = (props.getProperty('INFORU_USERNAME') || '').trim();
  var token = (props.getProperty('INFORU_TOKEN') || '').trim();
  return 'Basic ' + Utilities.base64Encode(username + ':' + token);
}

/**
 * שליחה בודדת (לא מרובת-נמענים כמו בדשבורדי הלידים - כאן זה תמיד איש קשר
 * אחד בכל פעם) + רישום שורה בטאב "שליחות" עם סטטוס "ממתין" לתשובה.
 */
function sendPersonalWhatsApp(userKey, contactName, phone, templateId) {
  ensureSheets_();
  var info = getPersonInfo(userKey);
  if (!info.valid) throw new Error('קישור לא מזוהה');

  var digits = onlyDigits_(phone);
  if (!digits) throw new Error('מספר טלפון לא תקין');
  if (!templateId || templateId === 'להשלים') {
    throw new Error('לתבנית הזו עדיין אין מספר אמיתי - להשלים בטאב "תבניות" בגיליון');
  }

  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('INFORU_USERNAME') || !props.getProperty('INFORU_TOKEN')) {
    throw new Error('חסרים פרטי חיבור לאינפוריו ב-Script Properties (INFORU_USERNAME / INFORU_TOKEN)');
  }

  var payload = {
    Data: {
      TemplateId: templateId,
      TemplateParameters: [
        { Name: '[#1#]', Type: 'Contact', Value: 'FirstName' }
      ],
      Recipients: [{ Phone: digits, FirstName: contactName || '' }]
    }
  };

  var response = UrlFetchApp.fetch(INFORU_ENDPOINT, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: getInforuAuthHeader_() },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var result = JSON.parse(response.getContentText());
  if (result.StatusId !== 1) {
    throw new Error('שליחה נכשלה: ' + (result.StatusDescription || 'שגיאה לא ידועה מאינפוריו'));
  }

  var templates = getTemplates(userKey);
  var templateName = '';
  templates.forEach(function (t) { if (t.templateId === templateId) templateName = t.name; });

  var sheet = getLogSheet_();
  var id = Utilities.getUuid();
  var row = LOG_FIELDS.map(function (f) {
    if (f.key === 'id') return id;
    if (f.key === 'sentAt') return new Date();
    if (f.key === 'sentBy') return info.displayName;
    if (f.key === 'contactName') return contactName || '';
    if (f.key === 'phone') return digits;
    if (f.key === 'templateName') return templateName;
    if (f.key === 'status') return 'ממתין';
    return '';
  });
  sheet.appendRow(row);
  appendMessage_(id, 'out', 'תבנית: ' + templateName);

  return { ok: true };
}

/**
 * מענה בטקסט חופשי (לא תבנית) בתוך שיחה קיימת - רק אם עדיין פתוח חלון 24
 * השעות מהתשובה האחרונה של איש הקשר (מדיניות WhatsApp Business - לא ניתן
 * לעקוף, גם לא מצד אינפוריו). endpoint נפרד מאושר מול תמיכת אינפוריו, 13/12.
 */
function sendReply(userKey, entryId, text) {
  ensureSheets_();
  var info = getPersonInfo(userKey);
  if (!info.valid) throw new Error('קישור לא מזוהה');

  var clean = String(text || '').trim();
  if (!clean) throw new Error('אי אפשר לשלוח הודעה ריקה');

  var logSheet = getLogSheet_();
  var rowIndex = findLogRow_(logSheet, entryId);
  if (rowIndex === -1) throw new Error('שיחה לא נמצאה');
  var entry = rowToEntry_(logSheet.getRange(rowIndex, 1, 1, LOG_FIELDS.length).getValues()[0]);
  if (!info.isAdmin && entry.sentBy !== info.displayName) throw new Error('אין הרשאה לשיחה הזו');

  var lastInboundAt = getLastInboundAt_(entryId);
  if (!lastInboundAt || (new Date() - lastInboundAt) >= REPLY_WINDOW_MS) {
    throw new Error('חלון 24 השעות מתשובת איש הקשר נסגר - אי אפשר לשלוח טקסט חופשי, רק תבנית מאושרת חדשה');
  }

  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('INFORU_USERNAME') || !props.getProperty('INFORU_TOKEN')) {
    throw new Error('חסרים פרטי חיבור לאינפוריו ב-Script Properties (INFORU_USERNAME / INFORU_TOKEN)');
  }

  var response = UrlFetchApp.fetch(INFORU_CHAT_ENDPOINT, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: getInforuAuthHeader_() },
    payload: JSON.stringify({ Data: { Message: clean, Phone: entry.phone } }),
    muteHttpExceptions: true
  });

  var result = JSON.parse(response.getContentText());
  if (result.StatusId !== 1) {
    throw new Error('שליחה נכשלה: ' + (result.StatusDescription || 'שגיאה לא ידועה מאינפוריו'));
  }

  appendMessage_(entryId, 'out', clean);
  return { ok: true };
}

/**
 * כל ההודעות (יוצאות+נכנסות) של שיחה אחת, ממוינות מהישנה לחדשה, + מצב חלון
 * 24 השעות - בשביל תצוגת "השיחה" המלאה (ר' getEntries לתצוגה המקדימה ברשימה).
 */
function getConversation(userKey, entryId) {
  ensureSheets_();
  var info = getPersonInfo(userKey);
  if (!info.valid) throw new Error('קישור לא מזוהה');

  var logSheet = getLogSheet_();
  var rowIndex = findLogRow_(logSheet, entryId);
  if (rowIndex === -1) throw new Error('שיחה לא נמצאה');
  var entry = rowToEntry_(logSheet.getRange(rowIndex, 1, 1, LOG_FIELDS.length).getValues()[0]);
  if (!info.isAdmin && entry.sentBy !== info.displayName) throw new Error('אין הרשאה לשיחה הזו');

  var messages = getAllMessages_()
    .filter(function (m) { return String(m.entryId) === String(entryId); })
    .sort(function (a, b) { return new Date(a.sentAt) - new Date(b.sentAt); })
    .map(function (m) { return { direction: m.direction, text: m.text, at: formatDate_(m.sentAt) }; });

  var lastInboundAt = getLastInboundAt_(entryId);
  return {
    entry: entry,
    messages: messages,
    windowOpen: !!lastInboundAt && (new Date() - lastInboundAt) < REPLY_WINDOW_MS
  };
}

/* ============================== Message history (per entry) ============================== */

function appendMessage_(entryId, direction, text) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MSG_SHEET_NAME);
  sheet.appendRow([Utilities.getUuid(), entryId, direction, text, new Date()]);
}

function getAllMessages_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MSG_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, MSG_FIELDS.length).getValues().map(function (row) {
    var obj = {};
    MSG_FIELDS.forEach(function (f, i) { obj[f.key] = row[i]; });
    return obj;
  });
}

function getLastInboundAt_(entryId) {
  var inbound = getAllMessages_().filter(function (m) {
    return String(m.entryId) === String(entryId) && m.direction === 'in';
  });
  if (!inbound.length) return null;
  inbound.sort(function (a, b) { return new Date(b.sentAt) - new Date(a.sentAt); });
  var at = inbound[0].sentAt;
  return at instanceof Date ? at : new Date(at);
}

/**
 * רשימת השליחות/תשובות - כל אחת רואה רק את שלה (לפי "נשלח על ידי"), טליה
 * רואה הכל. מציגה רק שורות שעוד לא "נשמרו" (סטטוס "ממתין") - "שמירה"
 * מוציאה מהרשימה הפעילה בלי למחוק (ר' archiveEntry), "מחיקה" מוחקת לגמרי.
 */
function getEntries(userKey) {
  ensureSheets_();
  var info = getPersonInfo(userKey);
  if (!info.valid) return [];

  var sheet = getLogSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, LOG_FIELDS.length).getValues();

  var sentByIdx = logFieldIndex_('sentBy');
  var statusIdx = logFieldIndex_('status');

  var messagesByEntry = {};
  getAllMessages_().forEach(function (m) {
    (messagesByEntry[m.entryId] = messagesByEntry[m.entryId] || []).push(m);
  });

  var entries = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var id = row[logFieldIndex_('id')];
    if (!id) continue;
    if (String(row[statusIdx]) === 'נשמר') continue;
    if (!info.isAdmin && String(row[sentByIdx]) !== info.displayName) continue;

    var entry = rowToEntry_(row);
    var msgs = (messagesByEntry[id] || []).slice().sort(function (a, b) { return new Date(a.sentAt) - new Date(b.sentAt); });
    var last = msgs[msgs.length - 1];
    entry.lastMessageText = last ? last.text : '';
    entry.lastMessageAt = last ? formatDate_(last.sentAt) : entry.sentAt;
    entry.lastDirection = last ? last.direction : 'out';
    entry.unread = !!last && last.direction === 'in';
    entries.push(entry);
  }
  return entries.reverse();
}

function rowToEntry_(row) {
  var obj = {};
  LOG_FIELDS.forEach(function (f, i) {
    var value = row[i];
    obj[f.key] = value instanceof Date ? formatDate_(value) : value;
  });
  return obj;
}

function formatDate_(d) {
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm');
}

function findLogRow_(sheet, id) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) return i + 2;
  }
  return -1;
}

/** "שמירה" - מסמנת כ"נשמר" (יוצאת מהרשימה הפעילה, נשארת בגיליון לתיעוד). */
function archiveEntry(id) {
  ensureSheets_();
  var sheet = getLogSheet_();
  var rowIndex = findLogRow_(sheet, id);
  if (rowIndex === -1) throw new Error('רשומה לא נמצאה');
  sheet.getRange(rowIndex, logFieldIndex_('status') + 1).setValue('נשמר');
  return true;
}

/** "מחיקה" - מוחקת את השורה ממש, לא רק משנה סטטוס. */
function deleteEntry(id) {
  ensureSheets_();
  var sheet = getLogSheet_();
  var rowIndex = findLogRow_(sheet, id);
  if (rowIndex === -1) throw new Error('רשומה לא נמצאה');
  sheet.deleteRow(rowIndex);
  return true;
}

/* ============================== Inforu replies ============================== */

/**
 * מאתרת את הרשומה הפעילה ("ממתין") האחרונה עם אותו מספר טלפון (9 ספרות
 * אחרונות) וכותבת אליה את התשובה. אם יש כפתור בתבנית (AdditionalInfo.ButtonPayload)
 * - הטקסט של הכפתור נכתב כתשובה בדיוק כמו טקסט חופשי (אין כאן "סטטוס ליד"
 * להזיז, זה לא CRM - רק תיעוד תשובה).
 */
function handleInforuReply_(entries) {
  var sheet = getLogSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;

  var values = sheet.getRange(2, 1, lastRow - 1, LOG_FIELDS.length).getValues();
  var idIdx = logFieldIndex_('id');
  var phoneIdx = logFieldIndex_('phone');
  var statusIdx = logFieldIndex_('status');
  var replyIdx = logFieldIndex_('replyText');
  var replyAtIdx = logFieldIndex_('replyAt');
  var now = new Date();

  entries.forEach(function (entry) {
    var phone = entry && entry.Value;
    if (!phone) return;
    var suffix = onlyDigits_(phone).slice(-9);
    if (!suffix) return;

    var message = extractReplyMessage_(entry);
    if (!message) return;

    // מהסוף להתחלה - תופסת את השליחה "הממתינה" האחרונה לאותו טלפון
    for (var i = values.length - 1; i >= 0; i--) {
      var row = values[i];
      if (onlyDigits_(row[phoneIdx]).slice(-9) !== suffix) continue;
      if (String(row[statusIdx]) !== 'ממתין') continue;
      sheet.getRange(i + 2, replyIdx + 1).setValue(message);
      sheet.getRange(i + 2, replyAtIdx + 1).setValue(now);
      appendMessage_(row[idIdx], 'in', message);
      return;
    }
  });
}

function extractReplyMessage_(entry) {
  try {
    var info = JSON.parse((entry && entry.AdditionalInfo) || '{}');
    if (info.ButtonPayload) return String(info.ButtonPayload).trim();
  } catch (e) {
    // לא JSON תקין / אין AdditionalInfo - ממשיכה לטקסט החופשי
  }
  return entry && entry.Message ? String(entry.Message) : '';
}

function onlyDigits_(value) {
  return String(value || '').replace(/\D/g, '');
}
