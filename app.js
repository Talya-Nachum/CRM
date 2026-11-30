/* יומן שעות – הלוגיקה של האפליקציה. הנתונים נשמרים בדפדפן (localStorage). */
(function () {
  'use strict';

  var STORE_KEY = 'yoman-shaot-v1';
  var DEFAULTS = { name: 'יהלום נחום', rate: 50 };
  var H = window.IsraelHolidays;

  // ---------- שמירה וטעינה ----------
  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY));
      if (raw && raw.entries) return normalize(raw);
    } catch (e) { /* אין גישה או נתונים פגומים – מתחילים מחדש */ }
    return { settings: Object.assign({}, DEFAULTS), entries: {} };
  }
  function normalize(raw) {
    return { settings: Object.assign({}, DEFAULTS, raw.settings || {}), entries: raw.entries || {} };
  }
  var cloud = null;        // שמירה בחשבון Claude (כשהאפליקציה פתוחה דרך Claude)
  var cloudTimer = null;
  var downloads = null;     // הורדת קבצים דרך Claude
  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* בלי שמירה מקומית */ }
    if (cloud) {
      clearTimeout(cloudTimer);
      cloudTimer = setTimeout(function () {
        cloud.set({ settings: data.settings, entries: data.entries, savedAt: Date.now() }).catch(function () {});
      }, 400);
    }
  }

  var data = load();
  var view = { year: 0, month: 0 };      // החודש שמוצג בתלוש
  var editing = null;                     // תאריך שנערך (null = היום)

  // ---------- עזרים ----------
  var $ = function (id) { return document.getElementById(id); };
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromIso(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function nowTime() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function toMin(t) { if (!t) return null; var p = t.split(':'); return +p[0] * 60 + +p[1]; }
  function span(a, b) {           // דקות בין כניסה ליציאה (כולל משמרת לילה)
    if (a == null || b == null) return 0;
    var m = b - a;
    if (m < 0) m += 1440;
    return m;
  }
  function entryMinutes(e) { return e && e.in && e.out ? span(toMin(e.in), toMin(e.out)) : 0; }
  function hm(min) { min = Math.round(min); return Math.floor(min / 60) + ':' + pad(min % 60); }
  function money(v) { return '₪' + (Math.round(v * 100) / 100).toLocaleString('he-IL', { maximumFractionDigits: 2 }); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isWeekend(d) { return d.getDay() === 5 || d.getDay() === 6; }
  function isOffHoliday(d) { return H.holidaysOn(d).some(function (h) { return h.off; }); }
  function isWorkday(d) { return !isWeekend(d) && !isOffHoliday(d); }

  var fmtDay = new Intl.DateTimeFormat('he-IL', { weekday: 'long' });
  var fmtShortDay = new Intl.DateTimeFormat('he-IL', { weekday: 'short' });
  var fmtDate = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
  var fmtMonth = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric' });
  var fmtMonthOnly = new Intl.DateTimeFormat('he-IL', { month: 'long' });

  function greetingFor(h) {
    if (h >= 5 && h < 12) return 'בוקר טוב';
    if (h >= 12 && h < 17) return 'צהריים טובים';
    if (h >= 17 && h < 21) return 'ערב טוב';
    return 'לילה טוב';
  }

  function showMsg(text, isErr) {
    var el = $('msg');
    el.textContent = text || '';
    el.classList.toggle('err', !!isErr);
  }

  // ---------- תצוגה ----------
  function renderHeader(now) {
    $('dateLine').textContent = fmtDay.format(now) + ' · ' + fmtDate.format(now);
    $('greeting').innerHTML = esc(greetingFor(now.getHours())) + ',<br><span class="name">' + esc(data.settings.name) + '</span>';
    $('hebDate').textContent = H.hebrewDate(now);
    document.title = 'יומן שעות · ' + data.settings.name;

    // ימי עבודה שנשארו בחודש הנוכחי (כולל היום אם עוד לא נרשם)
    var left = 0;
    var last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (var d = now.getDate(); d <= last; d++) {
      var dt = new Date(now.getFullYear(), now.getMonth(), d);
      var e = data.entries[iso(dt)];
      if (isWorkday(dt) && !(e && e.out)) left++;
    }
    $('daysLeft').textContent = left;
  }

  // משמרת פתוחה: של היום, או של אתמול אם נמשכה אחרי חצות
  function openShiftKey(now) {
    var t = iso(now), e = data.entries[t];
    if (e && e.in && !e.out) return t;
    var y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    var ey = data.entries[y];
    if (ey && ey.in && !ey.out) return y;
    return null;
  }
  // מתי בדיוק התחילה המשמרת (במילישניות)
  function shiftStartMs(key, e) {
    if (e.start) return e.start;
    var p = e.in.split(':'), d = fromIso(key);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), +p[0], +p[1]).getTime();
  }

  function renderDial(now) {
    var todayKey = iso(now);
    var openKey = openShiftKey(now);
    var key = editing || openKey || todayKey;
    var isLive = !editing && openKey === key;           // השעון רץ עכשיו
    var isToday = !editing;
    var e = data.entries[key] || {};
    var inV = $('inTime').value, outV = $('outTime').value;

    var a = toMin(inV);
    var mins, secs = 0;
    if (isLive) {
      var ms = Math.max(0, now.getTime() - shiftStartMs(key, e));
      mins = Math.floor(ms / 60000);
      secs = Math.floor(ms / 1000) % 60;
    } else {
      mins = span(a, outV ? toMin(outV) : null);
    }
    var C = 2 * Math.PI * 100;
    var arc = $('arc');
    arc.setAttribute('stroke-dasharray', (Math.min(mins, 1440) / 1440 * C).toFixed(1) + ' ' + C.toFixed(1));
    arc.setAttribute('stroke-dashoffset', a != null ? (-(a / 1440) * C).toFixed(1) : '0');
    arc.style.visibility = mins > 0 ? 'visible' : 'hidden';

    var nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    var ang = nowMin / 1440 * 2 * Math.PI;
    var dot = $('nowDot');
    dot.setAttribute('cx', (130 + 100 * Math.sin(ang)).toFixed(1));
    dot.setAttribute('cy', (130 - 100 * Math.cos(ang)).toFixed(1));
    dot.style.visibility = isToday ? 'visible' : 'hidden';

    var hoursEl = $('shiftHours');
    hoursEl.textContent = hm(mins);
    if (isLive) {
      var sec = document.createElement('small');
      sec.textContent = ':' + pad(secs);
      hoursEl.appendChild(sec);
    }
    $('dialCard').classList.toggle('live', isLive);
    $('shiftMoney').textContent = money((mins + secs / 60) / 60 * data.settings.rate);
    $('shiftCaption').textContent = isLive ? 'השעון רץ · מ־' + e.in : (isToday ? 'שעות היום' : 'שעות ביום הזה');

    // הכפתור הגדול – רק כשלא עורכים יום אחר
    var btn = $('bigBtn');
    btn.hidden = !isToday;
    btn.classList.remove('working', 'done');
    var todayE = data.entries[todayKey] || {};
    if (isLive) { btn.classList.add('working'); $('bigLabel').textContent = 'עצירה וסיכום'; }
    else if (todayE.in && todayE.out) { btn.classList.add('done'); $('bigLabel').textContent = 'היום נשמר · לסיכום'; }
    else $('bigLabel').textContent = 'הפעלת השעון';

    $('deleteBtn').hidden = !data.entries[key];
    $('editBanner').hidden = isToday;
    if (!isToday) {
      var d = fromIso(key);
      $('editLabel').textContent = 'עורכים: ' + fmtDay.format(d) + ', ' + d.getDate() + '.' + (d.getMonth() + 1);
    }
  }

  function fillInputs(now) {
    var e = data.entries[editing || openShiftKey(now) || iso(now)] || {};
    $('inTime').value = e.in || '';
    $('outTime').value = e.out || '';
  }

  function renderMonth(now) {
    var y = view.year, m = view.month;
    var last = new Date(y, m + 1, 0).getDate();
    var todayKey = iso(now);
    var totalMin = 0, worked = 0, workDays = 0;
    var dotsHtml = '', rows = [];

    for (var d = 1; d <= last; d++) {
      var dt = new Date(y, m, d);
      var key = iso(dt);
      var e = data.entries[key];
      var mins = entryMinutes(e);
      if (e && e.in && e.out) { totalMin += mins; worked++; }
      if (e && e.in) rows.push({ key: key, dt: dt, e: e, mins: mins });
      if (isWorkday(dt)) {
        workDays++;
        var cls = 'd' + (e && e.out ? ' worked' : '') + (key === todayKey ? ' today' : '');
        dotsHtml += '<span class="' + cls + '" title="' + esc(fmtDay.format(dt)) + ' ' + d + '">' + d + '</span>';
      }
    }

    var rate = data.settings.rate;
    $('receiptTitle').textContent = 'התלוש של ' + fmtMonth.format(new Date(y, m, 1));
    $('rDays').textContent = worked + ' / ' + workDays;
    $('rHours').textContent = hm(totalMin);
    $('rRate').textContent = money(rate);
    $('rTotal').textContent = money(totalMin / 60 * rate);
    $('workDaysTitle').textContent = workDays + ' ימי עבודה ב' + fmtMonthOnly.format(new Date(y, m, 1));
    $('dots').innerHTML = dotsHtml;

    // חגים
    var hols = H.holidaysInMonth(y, m);
    var monthName = fmtMonthOnly.format(new Date(y, m, 1));
    var hHtml = hols.map(function (h) {
      var when = h.from === h.to ? h.from + ' ב' + monthName : h.from + '–' + h.to + ' ב' + monthName;
      var first = new Date(y, m, h.from);
      var onWeekend = h.from === h.to && isWeekend(first);
      var note = onWeekend ? 'חל בסוף השבוע' : h.off ? 'חג – לא יום עבודה' : h.eve ? 'ערב חג – יום עבודה מקוצר' : 'יום עבודה רגיל';
      var dayName = h.from === h.to ? fmtDay.format(new Date(y, m, h.from)) + ', ' : '';
      return '<div class="holiday"><span class="h-name">' + esc(h.name) + '</span><span class="h-note">' + esc(dayName + when + ' · ' + note) + '</span></div>';
    }).join('');
    if (!hols.length) {
      var nxt = H.nextHoliday(new Date(y, m + 1, 0));
      hHtml = '<div class="holiday next"><span class="h-name">אין חגים החודש</span><span class="h-note">' +
        (nxt ? esc('החג הבא: ' + nxt.name + ', ' + fmtDay.format(nxt.date) + ' ' + fmtDate.format(nxt.date)) : '') + '</span></div>';
    }
    $('holidays').innerHTML = hHtml;

    // רשימת הימים
    rows.reverse();
    var editingKey = editing || todayKey;
    $('days').innerHTML = rows.length ? rows.map(function (r) {
      var status = r.e.out ? hm(r.mins) + ' שעות' : 'במשמרת…';
      return '<button type="button" class="day' + (r.key === editingKey ? ' selected' : '') + '" data-key="' + r.key + '">' +
        '<span class="day-start"><span class="day-badge"><b>' + r.dt.getDate() + '</b><span>' + esc(fmtShortDay.format(r.dt)) + '</span></span>' +
        '<span class="day-info"><b>' + esc(r.e.in) + ' – ' + esc(r.e.out || '…') + '</b><span>' + esc(status) + '</span></span></span>' +
        '<span class="day-money">' + money(r.mins / 60 * rate) + '</span></button>';
    }).join('') : '<div class="empty">עוד אין ימים רשומים בחודש הזה</div>';

    // לא מאפשרים לדפדף לעתיד
    $('nextMonth').disabled = (y > now.getFullYear()) || (y === now.getFullYear() && m >= now.getMonth());
    $('nextMonth').style.opacity = $('nextMonth').disabled ? '0.35' : '1';
  }

  function renderAll() {
    var now = new Date();
    renderHeader(now);
    renderDial(now);
    renderMonth(now);
  }

  // ---------- פעולות ----------
  function saveEntry(key, inV, outV) {
    var prev = data.entries[key] || {};
    var next = { in: inV, out: outV || '' };
    if (prev.start && prev.in === inV) next.start = prev.start;   // שומרים את שעת ההתחלה המדויקת
    data.entries[key] = next;
    persist();
  }

  $('bigBtn').addEventListener('click', function () {
    var now = new Date(), todayKey = iso(now);
    var openKey = openShiftKey(now);
    if (openKey) {
      // לחיצה שנייה: עוצרים ומסכמים
      var e = data.entries[openKey];
      saveEntry(openKey, e.in, nowTime());
      showMsg('');
      fillInputs(now);
      renderAll();
      showSummary(openKey);
      return;
    }
    var t = data.entries[todayKey];
    if (t && t.in && t.out) { showSummary(todayKey); return; }
    // לחיצה ראשונה: מדליקים את השעון
    var typed = $('inTime').value;
    var inV = typed || nowTime();
    saveEntry(todayKey, inV, '');
    if (!typed) data.entries[todayKey].start = now.getTime();
    persist();
    showMsg('השעון רץ! עבודה נעימה');
    fillInputs(now);
    renderAll();
  });

  // חלון הסיכום
  function showSummary(key) {
    var e = data.entries[key], d = fromIso(key), rate = data.settings.rate;
    var mins = entryMinutes(e);
    var monthMin = 0, monthDays = 0, last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    for (var i = 1; i <= last; i++) {
      var x = data.entries[iso(new Date(d.getFullYear(), d.getMonth(), i))];
      if (x && x.in && x.out) { monthMin += entryMinutes(x); monthDays++; }
    }
    $('sumDate').textContent = fmtDay.format(d) + ', ' + fmtDate.format(d);
    $('sumHours').textContent = hm(mins);
    $('sumIn').textContent = e.in;
    $('sumOut').textContent = e.out;
    $('sumMoney').textContent = money(mins / 60 * rate);
    $('sumMonth').textContent = money(monthMin / 60 * rate);
    $('sumMonthHours').textContent = hm(monthMin) + ' שעות · ' + (monthDays === 1 ? 'יום אחד' : monthDays + ' ימים');
    $('summary').showModal();
  }
  $('sumClose').addEventListener('click', function () { $('summary').close(); });

  $('saveBtn').addEventListener('click', function () {
    var now = new Date(), key = editing || iso(now);
    var inV = $('inTime').value, outV = $('outTime').value;
    if (!inV) { showMsg('צריך למלא לפחות שעת כניסה', true); return; }
    if (!outV && key !== iso(now)) { showMsg('ביום שעבר צריך למלא גם שעת יציאה', true); return; }
    saveEntry(key, inV, outV);
    showMsg(outV ? 'נשמר! ' + hm(entryMinutes(data.entries[key])) + ' שעות' : 'נשמרה שעת כניסה');
    renderAll();
  });

  var deleteArmed = false;
  function disarmDelete() { deleteArmed = false; $('deleteBtn').textContent = 'מחיקת היום'; }
  $('deleteBtn').addEventListener('click', function () {
    var now = new Date(), key = editing || iso(now);
    if (!data.entries[key]) return;
    if (!deleteArmed) {
      deleteArmed = true;
      $('deleteBtn').textContent = 'בטוח? ללחוץ שוב';
      setTimeout(disarmDelete, 4000);
      return;
    }
    disarmDelete();
    delete data.entries[key];
    persist();
    fillInputs(now);
    showMsg('היום נמחק');
    renderAll();
  });

  ['inTime', 'outTime'].forEach(function (id) {
    $(id).addEventListener('input', function () { showMsg(''); renderDial(new Date()); });
  });

  $('days').addEventListener('click', function (ev) {
    var b = ev.target.closest('.day');
    if (!b) return;
    var now = new Date();
    editing = b.dataset.key === iso(now) ? null : b.dataset.key;
    fillInputs(now);
    showMsg('');
    renderAll();
    $('editBanner').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  $('backToday').addEventListener('click', function () {
    editing = null;
    fillInputs(new Date());
    showMsg('');
    renderAll();
  });

  $('prevMonth').addEventListener('click', function () {
    view.month--; if (view.month < 0) { view.month = 11; view.year--; }
    renderAll();
  });
  $('nextMonth').addEventListener('click', function () {
    view.month++; if (view.month > 11) { view.month = 0; view.year++; }
    renderAll();
  });

  // הגדרות
  var dlg = $('settings');
  $('settingsBtn').addEventListener('click', function () {
    $('setName').value = data.settings.name;
    $('setRate').value = data.settings.rate;
    dlg.showModal();
  });
  dlg.addEventListener('close', function () {
    if (dlg.returnValue !== 'save') return;
    var name = $('setName').value.trim();
    var rate = parseFloat($('setRate').value);
    if (name) data.settings.name = name;
    if (!isNaN(rate) && rate >= 0) data.settings.rate = rate;
    persist();
    renderAll();
  });

  // ייצוא לאקסל (CSV)
  $('exportBtn').addEventListener('click', function () {
    var y = view.year, m = view.month, rate = data.settings.rate;
    var last = new Date(y, m + 1, 0).getDate();
    var lines = [['תאריך', 'יום', 'כניסה', 'יציאה', 'שעות', 'סכום (₪)'].join(',')];
    var total = 0;
    for (var d = 1; d <= last; d++) {
      var dt = new Date(y, m, d), e = data.entries[iso(dt)];
      if (!e || !e.in) continue;
      var mins = entryMinutes(e);
      total += mins;
      lines.push([d + '/' + (m + 1) + '/' + y, fmtDay.format(dt), e.in, e.out || '', (mins / 60).toFixed(2), (mins / 60 * rate).toFixed(2)].join(','));
    }
    lines.push(['סה״כ', '', '', '', (total / 60).toFixed(2), (total / 60 * rate).toFixed(2)].join(','));
    var csv = '\ufeff' + lines.join('\n');
    var filename = 'shaot-' + (m + 1) + '-' + y + '.csv';
    function plainDownload() {
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
    if (downloads) {
      downloads.save({ filename: filename, data: new Blob([csv], { type: 'text/csv;charset=utf-8' }) }).catch(function () {});
    } else {
      plainDownload();
    }
  });

  // ---------- הפעלה ----------
  var start = new Date();
  view.year = start.getFullYear();
  view.month = start.getMonth();
  var lastDay = iso(start);
  fillInputs(start);
  renderAll();

  // סנכרון עם חשבון Claude, אם האפליקציה פתוחה דרך קישור של Claude
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('downloads').then(function (d) { downloads = d; }).catch(function () {});
    Promise.all([window.claude.use('db'), window.claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1];
      if (!db || !user) return null;
      return Promise.resolve(user.id()).then(function (id) {
        if (!id) return null;
        var doc = db.doc('data/users/' + id + '/yoman');
        return doc.get().then(function (snap) {
          var remote = snap && (typeof snap.data === 'function' ? snap.data() : snap);
          cloud = doc;
          if (remote && remote.entries) {
            data = normalize(remote);
            try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) {}
            fillInputs(new Date());
            renderAll();
          } else {
            persist();
          }
        });
      });
    }).catch(function () { /* ממשיכים עם שמירה מקומית */ });
  }

  // השעון החי: מתעדכן כל שנייה כשהמשמרת פתוחה
  setInterval(function () {
    var now = new Date();
    if (!editing && openShiftKey(now)) renderDial(now);
  }, 1000);

  // עדכון חי כל 30 שניות (שעון, ברכה, ומעבר ליום חדש בחצות)
  setInterval(function () {
    var now = new Date();
    if (iso(now) !== lastDay) {
      lastDay = iso(now);
      editing = null;
      view.year = now.getFullYear(); view.month = now.getMonth();
      fillInputs(now);
    }
    renderAll();
  }, 30000);
})();
