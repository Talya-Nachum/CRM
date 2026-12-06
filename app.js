/* יומן שעות – הלוגיקה של האפליקציה. הנתונים נשמרים בדפדפן (localStorage).
 * כל יום מחזיק רשימת משמרות: { sessions: [{ in: '08:00', out: '11:00', start: ms }, ...] }
 * הזמן שבין משמרות (הפסקות) לא נספר. ביום חדש השעון מתחיל מאפס. */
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
  // ממיר גם את הפורמט הישן (כניסה ויציאה אחת ליום) לרשימת משמרות
  function normalize(raw) {
    var entries = {};
    Object.keys(raw.entries || {}).forEach(function (k) {
      var e = raw.entries[k];
      if (!e) return;
      var list = Array.isArray(e.sessions) ? e.sessions : (e.in ? [{ in: e.in, out: e.out || '', start: e.start }] : []);
      list = list.filter(function (s) { return s && s.in; }).map(function (s) {
        var o = { in: s.in, out: s.out || '' };
        if (s.start) o.start = s.start;
        return o;
      });
      if (list.length) entries[k] = e.closed ? { sessions: list, closed: true } : { sessions: list };
    });
    return { settings: Object.assign({}, DEFAULTS, raw.settings || {}), entries: entries };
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
  var draft = [];                         // המשמרות שמוצגות בעורך (לפני שמירה)
  var draftKey = null;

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
  function sessionsOf(key) { var e = data.entries[key]; return e && e.sessions ? e.sessions : []; }
  function sessMinutes(s) { return s.in && s.out ? span(toMin(s.in), toMin(s.out)) : 0; }
  function listMinutes(list) { return list.reduce(function (t, s) { return t + sessMinutes(s); }, 0); }
  function dayMinutes(key) { return listMinutes(sessionsOf(key)); }
  function hasOpen(list) { return list.some(function (s) { return s.in && !s.out; }); }
  function hm(min) { min = Math.round(min); return Math.floor(min / 60) + ':' + pad(min % 60); }
  function money(v) { return '₪' + (Math.round(v * 100) / 100).toLocaleString('he-IL', { maximumFractionDigits: 2 }); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isWeekend(d) { return d.getDay() === 5 || d.getDay() === 6; }
  function isOffHoliday(d) { return H.holidaysOn(d).some(function (h) { return h.off; }); }
  function isWorkday(d) { return !isWeekend(d) && !isOffHoliday(d); }
  function isClosed(key) { var e = data.entries[key]; return !!(e && e.closed); }
  // closed: true = היום הסתיים, false = פתוח, לא נשלח = נשאר כמו שהיה
  function setSessions(key, list, closed) {
    if (closed === undefined) closed = isClosed(key);
    if (list.length) data.entries[key] = closed ? { sessions: list, closed: true } : { sessions: list };
    else delete data.entries[key];
    persist();
  }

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

  // משמרת פתוחה: של היום, או של אתמול אם נמשכה אחרי חצות
  function openShiftKey(now) {
    var t = iso(now);
    if (hasOpen(sessionsOf(t))) return t;
    var y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    if (hasOpen(sessionsOf(y))) return y;
    return null;
  }
  // מתי בדיוק התחילה משמרת (במילישניות)
  function startMs(key, s) {
    if (s.start) return s.start;
    var p = s.in.split(':'), d = fromIso(key);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), +p[0], +p[1]).getTime();
  }
  // היום שמוצג בעורך
  function currentKey(now) { return editing || openShiftKey(now) || iso(now); }

  // ---------- תצוגה ----------
  function renderHeader(now) {
    $('dateLine').textContent = fmtDay.format(now) + ' · ' + fmtDate.format(now);
    $('greeting').innerHTML = esc(greetingFor(now.getHours())) + ',<br><span class="name">' + esc(data.settings.name) + '</span>';
    $('hebDate').textContent = H.hebrewDate(now);
    document.title = 'יומן שעות · ' + data.settings.name;

    // ימי עבודה שנשארו בחודש הנוכחי (כולל היום אם עוד לא עבדו בו)
    var left = 0;
    var last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (var d = now.getDate(); d <= last; d++) {
      var dt = new Date(now.getFullYear(), now.getMonth(), d);
      if (isWorkday(dt) && !dayMinutes(iso(dt))) left++;
    }
    $('daysLeft').textContent = left;
  }

  var SVGNS = 'http://www.w3.org/2000/svg';
  function renderDial(now) {
    var todayKey = iso(now);
    var key = currentKey(now);
    var openKey = openShiftKey(now);
    var isLive = !editing && openKey === key;           // השעון רץ עכשיו
    var isToday = !editing;
    var C = 2 * Math.PI * 100;

    // סכום כל המשמרות (מהעורך), והמשמרת הפתוחה נספרת עד עכשיו
    var totalMs = 0, liveIdx = -1;
    var arcs = $('arcs');
    while (arcs.firstChild) arcs.removeChild(arcs.firstChild);
    draft.forEach(function (s, i) {
      var a = toMin(s.in);
      if (a == null) return;
      var mins;
      if (s.out) { mins = span(a, toMin(s.out)); totalMs += mins * 60000; }
      else if (isLive) {
        var ms = Math.max(0, now.getTime() - startMs(key, s));
        totalMs += ms; mins = ms / 60000; liveIdx = i;
      } else return;
      if (mins <= 0) return;
      var c = document.createElementNS(SVGNS, 'circle');
      c.setAttribute('cx', '130'); c.setAttribute('cy', '130'); c.setAttribute('r', '100');
      c.setAttribute('fill', 'none');
      c.setAttribute('stroke', s.out ? 'var(--accent)' : 'var(--orange)');
      c.setAttribute('stroke-width', '26');
      c.setAttribute('stroke-linecap', 'round');
      // שעון רגיל של 12 שעות: 12 למעלה, 3 בצד, 6 למטה
      c.setAttribute('stroke-dasharray', (Math.min(mins, 720) / 720 * C).toFixed(1) + ' ' + C.toFixed(1));
      c.setAttribute('stroke-dashoffset', (-((a % 720) / 720) * C).toFixed(1));
      c.setAttribute('transform', 'rotate(-90 130 130)');
      arcs.appendChild(c);
    });

    var nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    var ang = (nowMin % 720) / 720 * 2 * Math.PI;   // כמו מחוג השעות בשעון קיר
    var dot = $('nowDot');
    dot.setAttribute('cx', (130 + 100 * Math.sin(ang)).toFixed(1));
    dot.setAttribute('cy', (130 - 100 * Math.cos(ang)).toFixed(1));
    dot.style.visibility = isToday ? 'visible' : 'hidden';

    var totalMin = Math.floor(totalMs / 60000);
    var hoursEl = $('shiftHours');
    hoursEl.textContent = hm(totalMin);
    if (isLive) {
      var sec = document.createElement('small');
      sec.textContent = ':' + pad(Math.floor(totalMs / 1000) % 60);
      hoursEl.appendChild(sec);
    }
    $('dialCard').classList.toggle('live', isLive);
    $('shiftMoney').textContent = money(totalMs / 3600000 * data.settings.rate);
    if (isLive) {
      $('shiftCaption').textContent = 'השעון רץ · ' + (draft.length > 1 ? 'משמרת ' + (liveIdx + 1) + ' ' : '') + 'מ־' + draft[liveIdx].in;
    } else {
      $('shiftCaption').textContent = isToday ? 'סה״כ היום' : 'סה״כ ביום הזה';
    }

    // הכפתור הגדול – רק כשלא עורכים יום אחר
    var btn = $('bigBtn');
    btn.hidden = !isToday;
    btn.classList.remove('working', 'done', 'again');
    var todayWorked = dayMinutes(todayKey) > 0;
    var todayClosed = isClosed(todayKey);
    if (isLive) { btn.classList.add('working'); $('bigLabel').textContent = 'עצירת השעון'; }
    else if (todayClosed) { btn.classList.add('done'); $('bigLabel').textContent = 'היום הסתיים · לסיכום'; }
    else if (todayWorked) { btn.classList.add('again'); $('bigLabel').textContent = 'חזרתי מהפסקה'; }
    else $('bigLabel').textContent = 'הפעלת השעון';
    $('summaryBtn').hidden = !isToday || isLive || !todayWorked || todayClosed;
    $('summaryBtn').textContent = 'סיום היום וסיכום';

    $('deleteBtn').hidden = !data.entries[key];
    $('editBanner').hidden = isToday;
    $('sessionsTitle').textContent = isToday && key === todayKey ? 'המשמרות של היום' : 'המשמרות ביום הזה';
    if (!isToday) {
      var d = fromIso(key);
      $('editLabel').textContent = 'עורכים: ' + fmtDay.format(d) + ', ' + d.getDate() + '.' + (d.getMonth() + 1);
    }
  }

  // טוען את המשמרות של היום הנוכחי לעורך
  function loadDraft(now) {
    draftKey = currentKey(now);
    draft = sessionsOf(draftKey).map(function (s) { return Object.assign({}, s); });
    renderSessions();
  }

  function renderSessions() {
    var box = $('sessions');
    if (!draft.length) {
      box.innerHTML = '<div class="empty-sessions">עוד אין משמרות. לוחצים על הכפתור כדי להתחיל.</div>';
      return;
    }
    var html = '';
    draft.forEach(function (s, i) {
      if (i > 0 && draft[i - 1].out && s.in) {
        var gap = span(toMin(draft[i - 1].out), toMin(s.in));
        if (gap > 0) html += '<div class="gap-note">הפסקה של ' + hm(gap) + ' שעות · לא נספרת</div>';
      }
      var open = s.in && !s.out;
      html += '<div class="session' + (open ? ' open' : '') + '">' +
        '<span class="num">משמרת ' + (i + 1) + (open ? ' · רצה עכשיו' : ' · ' + hm(sessMinutes(s)) + ' שעות') + '</span>' +
        '<div class="field"><label for="in-' + i + '">נכנסתי</label><input id="in-' + i + '" type="time" data-i="' + i + '" data-f="in" value="' + esc(s.in || '') + '"></div>' +
        '<div class="field"><label for="out-' + i + '">יצאתי</label><input id="out-' + i + '" type="time" data-i="' + i + '" data-f="out" value="' + esc(s.out || '') + '"></div>' +
        '<button type="button" class="remove-btn" data-remove="' + i + '" aria-label="הסרת משמרת ' + (i + 1) + '">×</button>' +
        '</div>';
    });
    box.innerHTML = html;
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
      var list = sessionsOf(key);
      var mins = listMinutes(list);
      if (mins > 0) { totalMin += mins; worked++; }
      if (list.length) rows.push({ key: key, dt: dt, list: list, mins: mins });
      if (isWorkday(dt)) {
        workDays++;
        var cls = 'd' + (mins > 0 ? ' worked' : '') + (key === todayKey ? ' today' : '');
        dotsHtml += '<button type="button" class="' + cls + '" data-key="' + key + '" aria-label="' + esc(fmtDay.format(dt) + ' ' + d + ' – פירוט') + '">' + d + '</button>';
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
    var editingKey = currentKey(now);
    $('days').innerHTML = rows.length ? rows.map(function (r) {
      var times = r.list.map(function (s) { return s.in + '–' + (s.out || '…'); }).join(' · ');
      var status = hasOpen(r.list) ? 'במשמרת עכשיו' : hm(r.mins) + ' שעות' + (r.list.length > 1 ? ' · ' + r.list.length + ' משמרות' : '');
      return '<button type="button" class="day' + (r.key === editingKey ? ' selected' : '') + '" data-key="' + r.key + '">' +
        '<span class="day-start"><span class="day-badge"><b>' + r.dt.getDate() + '</b><span>' + esc(fmtShortDay.format(r.dt)) + '</span></span>' +
        '<span class="day-info"><b>' + esc(times) + '</b><span>' + esc(status) + '</span></span></span>' +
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
  function reloadAll() { loadDraft(new Date()); renderAll(); }

  // ---------- פעולות ----------
  // עוצר את המשמרת הפתוחה בשעה מסוימת
  function stopOpen(key, at, closeDay) {
    var list = sessionsOf(key).map(function (s) { return Object.assign({}, s); });
    list.forEach(function (s) { if (s.in && !s.out) s.out = at; });
    setSessions(key, list, closeDay ? true : undefined);
  }

  var pendingStop = null;   // { key, at } – העצירה שמחכה לתשובה
  $('bigBtn').addEventListener('click', function () {
    var now = new Date(), todayKey = iso(now);
    var openKey = openShiftKey(now);
    if (openKey) {
      // שואלים: הפסקה או סיום היום?
      pendingStop = { key: openKey, at: nowTime() };
      $('stopTime').textContent = pendingStop.at;
      $('stopAsk').showModal();
      return;
    }
    if (isClosed(todayKey)) { showSummary(todayKey); return; }
    // מדליקים משמרת (אחרי הפסקה – השעות ממשיכות להצטבר)
    var list = sessionsOf(todayKey).map(function (s) { return Object.assign({}, s); });
    list.push({ in: nowTime(), out: '', start: now.getTime() });
    setSessions(todayKey, list);
    showMsg(list.length > 1 ? 'חזרנו! השעות ממשיכות להצטבר' : 'השעון רץ! עבודה נעימה');
    reloadAll();
  });

  $('stopBreak').addEventListener('click', function () {
    $('stopAsk').close();
    if (!pendingStop) return;
    stopOpen(pendingStop.key, pendingStop.at, false);
    pendingStop = null;
    showMsg('הפסקה נעימה! כשחוזרים לוחצים "חזרתי מהפסקה"');
    reloadAll();
  });
  $('stopEnd').addEventListener('click', function () {
    $('stopAsk').close();
    if (!pendingStop) return;
    var key = pendingStop.key;
    stopOpen(key, pendingStop.at, true);
    pendingStop = null;
    showMsg('');
    reloadAll();
    showSummary(key);
  });
  $('stopCancel').addEventListener('click', function () { pendingStop = null; $('stopAsk').close(); });

  // סיום היום בלי משמרת פתוחה (למשל אחרי הפסקה שלא חזרו ממנה)
  $('summaryBtn').addEventListener('click', function () {
    var key = iso(new Date());
    setSessions(key, sessionsOf(key), true);
    reloadAll();
    showSummary(key);
  });

  // פתיחת היום מחדש, אם סגרו בטעות
  $('sumReopen').addEventListener('click', function () {
    var key = $('sumReopen').dataset.key;
    $('summary').close();
    if (!key) return;
    setSessions(key, sessionsOf(key), false);
    showMsg('היום נפתח מחדש. אפשר להמשיך לעבוד');
    reloadAll();
  });

  // חלון הסיכום
  function showSummary(key) {
    var list = sessionsOf(key), d = fromIso(key), rate = data.settings.rate;
    var mins = listMinutes(list);
    var monthMin = 0, monthDays = 0, last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    for (var i = 1; i <= last; i++) {
      var x = dayMinutes(iso(new Date(d.getFullYear(), d.getMonth(), i)));
      if (x > 0) { monthMin += x; monthDays++; }
    }
    var todayKey = iso(new Date());
    var isTodayKey = key === todayKey;
    var isFuture = key > todayKey;
    var breaks = 0, html = '';
    list.forEach(function (s, j) {
      if (j > 0 && list[j - 1].out) breaks += span(toMin(list[j - 1].out), toMin(s.in));
      html += '<div class="line"><span>' + (list.length > 1 ? 'משמרת ' + (j + 1) : 'משמרת') + '</span><span class="leader"></span>' +
        '<span class="val">' + esc(s.in) + '–' + esc(s.out || '…') + ' · ' + hm(sessMinutes(s)) + '</span></div>';
    });
    if (breaks > 0) html += '<div class="sum-break">הפסקות: ' + hm(breaks) + ' שעות (לא נספרו)</div>';
    if (!list.length) html = '<div class="sum-empty">' + (isFuture ? 'היום הזה עוד לא הגיע' : 'אין שעות רשומות ביום הזה') + '</div>';
    var hol = H.holidaysOn(d);
    $('sumHoliday').hidden = !hol.length;
    $('sumHoliday').textContent = hol.length ? hol.map(function (h) { return h.name; }).join(' · ') : '';
    $('sumTitle').textContent = isTodayKey ? 'סיכום היום' : 'פירוט יום עבודה';
    $('sumMoneyLabel').textContent = isTodayKey ? 'הרווחת היום' : 'הרווחת ביום הזה';
    $('sumMonthLabel').textContent = 'סה״כ ' + fmtMonth.format(d);
    $('sumEdit').hidden = isFuture;
    $('sumEdit').textContent = list.length ? 'תיקון השעות של היום הזה' : 'הוספת שעות ליום הזה';
    $('sumEdit').dataset.key = key;
    $('sumDate').textContent = fmtDay.format(d) + ', ' + fmtDate.format(d);
    $('sumHours').textContent = hm(mins);
    $('sumSessions').innerHTML = html;
    $('sumMoney').textContent = money(mins / 60 * rate);
    $('sumMonth').textContent = money(monthMin / 60 * rate);
    $('sumMonthHours').textContent = hm(monthMin) + ' שעות · ' + (monthDays === 1 ? 'יום אחד' : monthDays + ' ימים');
    var canReopen = key === iso(new Date()) && isClosed(key);
    $('sumReopen').hidden = !canReopen;
    $('sumReopen').dataset.key = canReopen ? key : '';
    $('summary').showModal();
  }
  $('sumClose').addEventListener('click', function () { $('summary').close(); });
  // מעבר לעריכת היום מתוך הפירוט
  $('sumEdit').addEventListener('click', function () {
    var key = $('sumEdit').dataset.key, now = new Date();
    $('summary').close();
    editing = (key === iso(now) || key === openShiftKey(now)) ? null : key;
    showMsg('');
    reloadAll();
    $('dialCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  // לחיצה על עיגול של יום פותחת את הפירוט שלו
  $('dots').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-key]');
    if (b) showSummary(b.dataset.key);
  });

  // עריכה ידנית של משמרות
  $('sessions').addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t.dataset || t.dataset.i == null) return;
    var s = draft[+t.dataset.i];
    s[t.dataset.f] = t.value;
    if (t.dataset.f === 'in') delete s.start;   // שינו את שעת הכניסה – כבר לא לפי השעון
    showMsg('');
    renderDial(new Date());
  });
  $('sessions').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-remove]');
    if (!b) return;
    draft.splice(+b.dataset.remove, 1);
    renderSessions();
    renderDial(new Date());
    showMsg('המשמרת הוסרה. לוחצים "שמירת השעות" כדי לשמור');
  });
  $('addSession').addEventListener('click', function () {
    draft.push({ in: '', out: '' });
    renderSessions();
    var inputs = $('sessions').querySelectorAll('input');
    if (inputs.length) inputs[inputs.length - 2].focus();
  });

  $('saveBtn').addEventListener('click', function () {
    var now = new Date(), key = draftKey || currentKey(now);
    var canBeOpen = !editing;   // רק משמרת של היום (או אחת שרצה עכשיו) יכולה להישאר פתוחה
    var list = draft.filter(function (s) { return s.in || s.out; });
    for (var i = 0; i < list.length; i++) {
      if (!list[i].in) { showMsg('במשמרת ' + (i + 1) + ' חסרה שעת כניסה', true); return; }
      var isLast = i === list.length - 1;
      if (!list[i].out && !(isLast && canBeOpen)) { showMsg('במשמרת ' + (i + 1) + ' חסרה שעת יציאה', true); return; }
    }
    list = list.map(function (s) {
      var o = { in: s.in, out: s.out || '' };
      if (s.start) o.start = s.start;
      return o;
    });
    setSessions(key, list);
    showMsg(list.length ? 'נשמר! סה״כ ' + hm(listMinutes(list)) + ' שעות' : 'היום נוקה');
    reloadAll();
  });

  var deleteArmed = false;
  function disarmDelete() { deleteArmed = false; $('deleteBtn').textContent = 'מחיקת היום'; }
  $('deleteBtn').addEventListener('click', function () {
    var now = new Date(), key = currentKey(now);
    if (!data.entries[key]) return;
    if (!deleteArmed) {
      deleteArmed = true;
      $('deleteBtn').textContent = 'בטוח? ללחוץ שוב';
      setTimeout(disarmDelete, 4000);
      return;
    }
    disarmDelete();
    setSessions(key, []);
    showMsg('היום נמחק');
    reloadAll();
  });

  $('days').addEventListener('click', function (ev) {
    var b = ev.target.closest('.day');
    if (!b) return;
    var now = new Date();
    var k = b.dataset.key;
    editing = (k === iso(now) || k === openShiftKey(now)) ? null : k;
    showMsg('');
    reloadAll();
    $('dialCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('backToday').addEventListener('click', function () {
    editing = null;
    showMsg('');
    reloadAll();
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

  // ייצוא לאקסל (CSV) – שורה לכל משמרת
  $('exportBtn').addEventListener('click', function () {
    var y = view.year, m = view.month, rate = data.settings.rate;
    var last = new Date(y, m + 1, 0).getDate();
    var lines = [['תאריך', 'יום', 'משמרת', 'כניסה', 'יציאה', 'שעות', 'סכום (₪)'].join(',')];
    var total = 0;
    for (var d = 1; d <= last; d++) {
      var dt = new Date(y, m, d);
      sessionsOf(iso(dt)).forEach(function (s, i) {
        var mins = sessMinutes(s);
        total += mins;
        lines.push([d + '/' + (m + 1) + '/' + y, fmtDay.format(dt), i + 1, s.in, s.out || '', (mins / 60).toFixed(2), (mins / 60 * rate).toFixed(2)].join(','));
      });
    }
    lines.push(['סה״כ', '', '', '', '', (total / 60).toFixed(2), (total / 60 * rate).toFixed(2)].join(','));
    var csv = '﻿' + lines.join('\n');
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
  persist();          // שומר בפורמט החדש
  reloadAll();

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
            reloadAll();
          } else {
            persist();
          }
        });
      });
    }).catch(function () { /* ממשיכים עם שמירה מקומית */ });
  }

  // השעון החי: מתעדכן כל שנייה כשמשמרת פתוחה
  setInterval(function () {
    var now = new Date();
    if (!editing && openShiftKey(now)) renderDial(now);
  }, 1000);

  // עדכון כל 30 שניות; ביום חדש השעון מתאפס (חוץ ממשמרת לילה שעוד רצה)
  setInterval(function () {
    var now = new Date();
    if (iso(now) !== lastDay) {
      lastDay = iso(now);
      editing = null;
      view.year = now.getFullYear(); view.month = now.getMonth();
      reloadAll();
      return;
    }
    renderAll();
  }, 30000);
})();

// תזכורות לטלפון
(function () {
  var d = document.getElementById('reminders');
  document.getElementById('remBtn').addEventListener('click', function () { d.showModal(); });
  document.getElementById('remClose').addEventListener('click', function () { d.close(); });
})();
