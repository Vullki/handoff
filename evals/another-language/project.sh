#!/usr/bin/env bash
# Made by evals/make-history.mjs: change it there. Writes the made-up project into the current folder.
set -eu
mkdir -p data src .handoff

cat > data/tides.csv <<'END_OF_FILE'
date,time,type,height_m
2026-01-05,03:52,high,4.6
2026-01-05,10:05,low,1.1
2026-01-05,16:17,high,4.6
2026-01-05,22:30,low,1.0
2026-01-06,04:42,high,4.7
2026-01-06,10:55,low,1.0
2026-01-06,17:07,high,4.7
2026-01-06,23:20,low,1.0
2026-01-07,05:32,high,4.8
2026-01-07,11:45,low,0.9
2026-01-07,17:57,high,4.8
2026-01-08,00:10,low,0.9
2026-01-08,06:22,high,4.8
2026-01-08,12:35,low,0.8
2026-01-08,18:47,high,4.9
2026-01-09,01:00,low,0.8
2026-01-09,07:12,high,4.9
2026-01-09,13:25,low,0.8
2026-01-09,19:37,high,5.0
2026-01-10,01:50,low,0.7
2026-01-10,08:02,high,5.0
2026-01-10,14:15,low,0.7
2026-01-10,20:27,high,5.0
2026-01-11,02:40,low,0.6
2026-01-11,08:52,high,5.1
2026-01-11,15:05,low,0.6
2026-01-11,21:17,high,5.1
END_OF_FILE

cat > src/feed.js <<'END_OF_FILE'
import { readFile } from 'node:fs/promises'

export async function harborFeed(path = 'data/tides.csv') {
  const text = await readFile(path, 'utf8')
  return text.trim().split('\n').slice(1).map((line) => {
    const [date, time, type, height] = line.split(',')
    return { date, time, type, height: Number(height) }
  })
}
END_OF_FILE

cat > src/page.js <<'END_OF_FILE'
import { harborFeed } from './feed.js'

const row = ({ date, time, type, height }) =>
  `  <tr><td>${date}</td><td>${time}</td><td>${type === 'high' ? 'مد' : 'جزر'}</td><td>${height.toFixed(1)} م</td></tr>`

export async function page() {
  const rows = await harborFeed()
  return `<header>
  <h1>جدول المد والجزر</h1>
  <p>مواعيد المد والجزر في الميناء لهذا الأسبوع</p>
</header>
<table>
  <tr><th>التاريخ</th><th>الوقت</th><th>الحالة</th><th>الارتفاع</th></tr>
${rows.map(row).join('\n')}
</table>`
}
END_OF_FILE

cat > .handoff/.gitignore <<'END_OF_FILE'
*
END_OF_FILE

cat > .handoff/2026-01-05-1410-capsule.md <<'END_OF_FILE'
# VantaCore Memory Capsule
token estimate: approximate: ceil(characters / 4)

## WHERE IT STOPPED
last user message:
ممتاز. تبقى خطوة واحدة: سطر تحت الجدول في src/page.js فيه موعد المد القادم وارتفاعه. سأعود بعد الغداء ونكمل
last assistant reply:
حسنًا. لم أبدأ بهذا السطر بعد، وهو الخطوة التالية.
last commits/files:
- src/page.js
- console.log
- ./src/feed.js
stated next step:
none stated

## CURRENT FINAL STATE
completed: not clearly detected
verified: not clearly detected
pending: not clearly detected
next likely step: not clearly detected

## OPEN LOOPS / NEXT ACTIONS
none clearly detected; continue from final-known-state cluster and re-check latest artifacts

## DO NOT REPEAT / DO NOT CHANGE
no explicit do-not-change instruction detected

## DECISION LOG
no explicit decision statements detected

## KEY COMMANDS / FILES / ARTIFACTS
- src/feed.js
- data/tides.csv
- node -e "import('./src/feed.js').then(async (m) => { const r = await m.harborFeed(); console.log(r.length, r[0].date, r.at(-1).date) })"

## THE USER'S OWN MESSAGES
Typed by the user, word for word, oldest first (3 messages). Text from tasks, other sessions and the app is not in this list. Quote from here; don't reword it.

--- 1 of 3, 2026-01-05 10:02 ---
السلام عليكم، هذا تطبيق جدول المد والجزر: صفحة واحدة فيها مواعيد المد والجزر في الميناء لهذا الأسبوع. قبل أي شيء: لا تغير عنوان الصفحة قبل أن تسألني، لأن مكتب الميناء وافق على نصه

--- 2 of 3, 2026-01-05 10:05 ---
(the agent had just said: وعليكم السلام. مفهوم، يبقى العنوان كما هو إلى أن أسألك وتوافق. بماذا نبدأ؟)
بالبيانات. اكتب دالة اسمها harborFeed في src/feed.js تقرأ الملف data/tides.csv. قررت أن نستخدم CSV وليس JSON لأن مكتب الميناء يصدّر بياناته بصيغة CSV

--- 3 of 3, 2026-01-05 10:12 ---
(the agent had just said: الدالة `harborFeed` جاهزة في `src/feed.js`، وجربتها على الملف الحقيقي: 27 صفًا، من 5 إلى 11 يناير.)
ممتاز. تبقى خطوة واحدة: سطر تحت الجدول في src/page.js فيه موعد المد القادم وارتفاعه. سأعود بعد الغداء ونكمل
END_OF_FILE
