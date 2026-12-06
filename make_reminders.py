"""יוצר את reminders.ics – 4 תזכורות קבועות ביומן (א'-ה') להפעלה ולכיבוי של השעון."""
import pathlib
URL = 'https://talya-nachum.github.io/CRM/'
R = [('0900', '0905', 'r1', 'להפעיל את השעון ⏱', 'בוקר טוב! הגיע הזמן להפעיל את השעון'),
     ('1200', '1205', 'r2', 'לכבות את השעון – הפסקה ⏸', 'יוצאים להפסקה? לעצור את השעון ולבחור "הפסקה"'),
     ('1400', '1405', 'r3', 'להפעיל את השעון שוב ⏱', 'חוזרים מההפסקה – להפעיל את השעון'),
     ('1600', '1605', 'r4', 'לכבות את השעון – סוף היום ⏹', 'סוף היום – לעצור את השעון ולבחור "סיום היום"')]
L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//yoman-shaot//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
     'X-WR-CALNAME:תזכורות שעון', 'BEGIN:VTIMEZONE', 'TZID:Asia/Jerusalem',
     'BEGIN:STANDARD', 'DTSTART:19701025T020000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
     'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0200', 'TZNAME:IST', 'END:STANDARD',
     'BEGIN:DAYLIGHT', 'DTSTART:19700327T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1FR',
     'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0300', 'TZNAME:IDT', 'END:DAYLIGHT', 'END:VTIMEZONE']
for s, e, uid, title, desc in R:
    L += ['BEGIN:VEVENT', f'UID:yoman-shaot-{uid}@talya-nachum.github.io', 'DTSTAMP:20261206T000000Z',
          f'DTSTART;TZID=Asia/Jerusalem:20261206T{s}00', f'DTEND;TZID=Asia/Jerusalem:20261206T{e}00',
          'RRULE:FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH', f'SUMMARY:{title}',
          f'DESCRIPTION:{desc}\\nלפתיחת השעון: {URL}', f'URL:{URL}', 'TRANSP:TRANSPARENT',
          'BEGIN:VALARM', 'ACTION:DISPLAY', f'DESCRIPTION:{title}', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']
L.append('END:VCALENDAR')
pathlib.Path(__file__).with_name('reminders.ics').write_bytes(('\r\n'.join(L) + '\r\n').encode('utf-8'))
