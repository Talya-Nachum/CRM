/*
 * חגי ישראל – חישוב אוטומטי לכל שנה, לפי הלוח העברי של הדפדפן.
 * off: true  = יום חג שבו לא עובדים (לא נספר כיום עבודה)
 * eve: true  = ערב חג (יום עבודה מקוצר, נספר כיום עבודה)
 */
(function (global) {
  'use strict';

  var hebFmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' });

  var MONTHS = {
    tishri: 'tishri', tishrei: 'tishri',
    heshvan: 'heshvan', cheshvan: 'heshvan', marcheshvan: 'heshvan',
    kislev: 'kislev', tevet: 'tevet', shevat: 'shevat',
    adar: 'adar', 'adar i': 'adar1', 'adar ii': 'adar',
    nisan: 'nisan', iyar: 'iyar', sivan: 'sivan',
    tamuz: 'tamuz', tammuz: 'tamuz', av: 'av', elul: 'elul'
  };

  function hebParts(date) {
    var parts = hebFmt.formatToParts(date);
    var day = 0, month = '', year = 0;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === 'day') day = parseInt(parts[i].value, 10);
      if (parts[i].type === 'month') month = parts[i].value.toLowerCase();
      if (parts[i].type === 'year') year = parseInt(parts[i].value, 10);
    }
    return { day: day, month: MONTHS[month] || month, rawMonth: month, year: year };
  }

  // מספר באותיות עבריות (גימטריה), למשל 20 -> כ׳, 787 -> תשפ״ז
  function gematria(n) {
    var ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
    var tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
    var hundreds = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];
    var s = hundreds[Math.floor(n / 100)];
    var rest = n % 100;
    if (rest === 15) s += 'טו';
    else if (rest === 16) s += 'טז';
    else s += tens[Math.floor(rest / 10)] + ones[rest % 10];
    if (s.length === 1) return s + '׳';
    return s.slice(0, -1) + '״' + s.slice(-1);
  }

  var HEB_MONTH_NAMES = {
    tishri: 'תשרי', heshvan: 'חשוון', kislev: 'כסלו', tevet: 'טבת', shevat: 'שבט',
    adar1: 'אדר א׳', nisan: 'ניסן', iyar: 'אייר', sivan: 'סיוון', tamuz: 'תמוז', av: 'אב', elul: 'אלול'
  };

  // תאריך עברי מלא, למשל: כ׳ בכסלו תשפ״ז
  function hebrewDate(date) {
    var p = hebParts(date);
    var monthName = p.month === 'adar' ? (p.rawMonth === 'adar ii' ? 'אדר ב׳' : 'אדר') : HEB_MONTH_NAMES[p.month];
    return gematria(p.day) + ' ב' + monthName + ' ' + gematria(p.year % 1000);
  }

  // כל החגים של יום מסוים (בדרך כלל אחד או אף אחד)
  function holidaysOn(date) {
    var h = hebParts(date);
    var dow = date.getDay(); // 0 = ראשון ... 6 = שבת
    var m = h.month, d = h.day;
    var out = [];
    function add(name, off, eve) { out.push({ name: name, off: !!off, eve: !!eve }); }

    if (m === 'elul' && d === 29) add('ערב ראש השנה', false, true);
    if (m === 'tishri') {
      if (d === 1 || d === 2) add('ראש השנה', true);
      if (d === 9) add('ערב יום כיפור', false, true);
      if (d === 10) add('יום כיפור', true);
      if (d === 14) add('ערב סוכות', false, true);
      if (d === 15) add('סוכות', true);
      if (d >= 16 && d <= 20) add('חול המועד סוכות');
      if (d === 21) add('הושענא רבה', false, true);
      if (d === 22) add('שמחת תורה', true);
    }
    // חנוכה: 25 בכסלו ועוד 7 ימים
    if (m === 'kislev' && d >= 25) add('חנוכה');
    if (m === 'tevet') {
      var prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - d);
      var kislevLen = hebParts(prev).day; // 29 או 30
      var hanukkahDay = kislevLen - 24 + d;
      if (hanukkahDay <= 8) add('חנוכה');
    }
    if (m === 'tevet' && d === 10) add('צום עשרה בטבת');
    if (m === 'shevat' && d === 15) add('ט״ו בשבט');
    if (m === 'adar') {
      if (d === 14) add('פורים');
      if (d === 15) add('שושן פורים (ירושלים)');
    }
    if (m === 'nisan') {
      if (d === 14) add('ערב פסח', false, true);
      if (d === 15) add('פסח', true);
      if (d >= 16 && d <= 19) add('חול המועד פסח');
      if (d === 20) add('ערב שביעי של פסח', false, true);
      if (d === 21) add('שביעי של פסח', true);
      // יום השואה: 27 בניסן, מוזז כשנופל ליד שבת
      if ((d === 27 && dow !== 5 && dow !== 0) || (d === 26 && dow === 4) || (d === 28 && dow === 1)) add('יום השואה');
    }
    if (m === 'iyar') {
      // יום העצמאות: 5 באייר, ומוזז כשהוא נופל ביום שישי, שבת או שני
      var atzmaut = (d === 5 && dow === 3) || (d === 4 && dow === 4) || (d === 3 && dow === 4) || (d === 6 && dow === 2);
      if (atzmaut) add('יום העצמאות', true);
      // יום הזיכרון: תמיד יום לפני יום העצמאות
      var zikaron = (d === 4 && dow === 2) || (d === 3 && dow === 3) || (d === 2 && dow === 3) || (d === 5 && dow === 1);
      if (zikaron) add('יום הזיכרון', false, true);
      if (d === 18) add('ל״ג בעומר');
      if (d === 28) add('יום ירושלים');
    }
    if (m === 'sivan') {
      if (d === 5) add('ערב שבועות', false, true);
      if (d === 6) add('שבועות', true);
    }
    if (m === 'tamuz' && ((d === 17 && dow !== 6) || (d === 18 && dow === 0))) add('צום י״ז בתמוז');
    if (m === 'av') {
      if ((d === 9 && dow !== 6) || (d === 10 && dow === 0)) add('תשעה באב');
      if (d === 15) add('ט״ו באב');
    }
    return out;
  }

  // רשימת חגים לחודש לועזי: מאחדת ימים רצופים עם אותו שם לטווח אחד
  function holidaysInMonth(year, month) {
    var last = new Date(year, month + 1, 0).getDate();
    var list = [];
    for (var day = 1; day <= last; day++) {
      var dt = new Date(year, month, day);
      var hs = holidaysOn(dt);
      for (var i = 0; i < hs.length; i++) {
        var prev = list[list.length - 1];
        var baseName = hs[i].name;
        if (prev && prev.name === baseName && prev.to === day - 1) { prev.to = day; continue; }
        list.push({ name: baseName, from: day, to: day, off: hs[i].off, eve: hs[i].eve });
      }
    }
    return list;
  }

  // יום החג הבא החל מתאריך מסוים (לחיפוש קדימה עד שנה)
  function nextHoliday(from) {
    for (var i = 1; i < 370; i++) {
      var dt = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
      var hs = holidaysOn(dt);
      if (hs.length) return { date: dt, name: hs[0].name, off: hs[0].off };
    }
    return null;
  }

  var api = { holidaysOn: holidaysOn, holidaysInMonth: holidaysInMonth, nextHoliday: nextHoliday, hebParts: hebParts, hebrewDate: hebrewDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.IsraelHolidays = api;
})(this);
