# 증량 운동 기록 앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 네 종목의 증량 규칙을 자동으로 계산하고, 세트 체크, 휴식 타이머, 달력 기록을 제공하는 아이폰용 웹앱을 만든다.

**Architecture:** 상태를 바꾸는 규칙은 모두 DOM을 쓰지 않는 순수 함수로 작성하고, 화면은 상태를 받아 그리기만 한다. `app.js`가 "동작 → 새 상태 → 저장 → 다시 그리기"를 한 곳에서 처리한다. 기록은 `localStorage`에 JSON 한 개로 저장한다.

**Tech Stack:** HTML, CSS, JavaScript(ES modules), `node --test`(Node 22), 이미 설치된 Playwright(Chromium)

**Spec:** [설계 문서](../specs/2026-12-23-strength-progression-app-design.md), [화면 시안](../specs/2026-12-23-strength-progression-app-mockup.png)

## Global Constraints

- 모든 앱 파일은 `workout-app/`에 둔다. 기존 `myPackage/`는 수정하지 않는다.
- 외부 라이브러리와 빌드 과정을 쓰지 않는다. `package.json`에는 `"type": "module"`과 테스트 스크립트만 둔다.
- 종목: 스쿼트, 벤치프레스, 데드리프트, 오버헤드프레스. 증량 폭은 모두 2.5kg이다.
- 휴식 기본값은 3분(180초)이다.
- GitHub Pages의 하위 경로에서 동작하도록 모든 URL을 상대 경로로 쓴다.
- 화면 문구는 한국어로 쓴다. 저장된 값은 `textContent`로만 출력한다.
- 날짜는 아이폰 현지 시간 기준 `YYYY-MM-DD`이다. `toISOString()`으로 날짜를 만들지 않는다.
- 버튼과 세트 행의 터치 영역은 44px 이상으로 한다.
- 배포는 이 계획에 포함하지 않는다. 사용자의 확인을 받은 뒤에 따로 진행한다.

## Review Focus

1. 운동 도중 새로고침하거나 앱이 종료된 경우: 체크한 세트와 타이머가 그대로 복원된다. (Task 5)
2. 저장된 데이터가 손상된 경우: 원본을 따로 보관하고 오류를 표시하며, 조용히 덮어쓰지 않는다. (Task 3)
3. "운동 완료"를 연속으로 두 번 누른 경우: 기록이 한 번만 저장되고 단계도 한 번만 바뀐다. (Task 2)
4. 저장 공간 오류로 저장에 실패한 경우: 화면에 오류를 표시하고 현재 화면의 기록은 유지한다. (Task 3, 4)
5. 자정을 넘겨 운동한 경우: 운동을 시작한 날짜에 기록된다. (Task 2)

## File Structure

| 파일 (`workout-app/`) | 책임 |
|---|---|
| `js/progression.js` | 종목 목록, 세트 구성, 성공 판정, 다음 단계, 시작 무게 |
| `js/dates.js` | 현지 날짜 문자열, 달력 격자 |
| `js/timer.js` | 종료 시각을 기준으로 남은 시간 계산 |
| `js/state.js` | 앱 상태와 상태 변경 함수 |
| `js/storage.js` | 저장, 불러오기, 백업 검사 |
| `js/dom.js` | 요소 생성 함수 `h(tag, props, ...children)` |
| `js/views/{home,workout,calendar,settings}.js` | 화면별 그리기 |
| `js/device.js` | 소리, 화면 꺼짐 방지, 파일 공유 |
| `js/app.js` | 화면 전환, 저장, 1초 간격 갱신 |
| `index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `icons/` | 앱 틀, 설치, 오프라인 |
| `tests/*.test.js` | 순수 함수 테스트 |
| `e2e/helpers.js`, `e2e/*.e2e.js` | 브라우저 테스트 |

---

### Task 1: 증량 규칙, 타이머, 날짜 계산

**Files:** Create `package.json`, `js/progression.js`, `js/timer.js`, `js/dates.js`; Test `tests/progression.test.js`, `tests/timer.test.js`, `tests/dates.test.js`

**Interfaces — Produces:**
- `LIFTS: {id, name}[]`, id는 `'squat' | 'bench' | 'deadlift' | 'ohp'`; `INCREMENT = 2.5`
- `Plan = {stage: 1|2, weight: number}`; `WorkoutSet = {weight, targetReps, actualReps: number|null}`
- `buildSets(plan): WorkoutSet[]`, 마지막 원소가 "마지막 세트"이다.
- `isSuccess(sets): boolean`; `nextPlan(plan, success): Plan`
- `startWeight(oneRm, percent): number`; `isValidWeight(n): boolean`(2.5의 배수, 2.5 이상 500 이하)
- `Rest = {endsAt: number}`(ms); `startRest(now, seconds): Rest`; `remainingSeconds(rest, now): number`(올림, 최소 0); `adjustRest(rest, deltaSeconds, now): Rest`(현재 시각보다 앞서지 않음); `formatTime(seconds): string`
- `localDate(date): string`; `monthGrid(year, month): {date, day, inMonth}[]`(month는 1~12, 일요일 시작, 7의 배수); `addMonth({year, month}, delta): {year, month}`

- [ ] **Step 1: 실패하는 테스트 작성**

```js
// progression
assert.deepEqual(buildSets({stage:1, weight:75}).map(s => [s.weight, s.targetReps]),
  [...Array(7).fill([75,3]), [75,5]]);
assert.deepEqual(buildSets({stage:2, weight:75}).map(s => [s.weight, s.targetReps]),
  [...Array(5).fill([75,5]), [77.5,3]]);
assert.deepEqual(nextPlan({stage:1, weight:75}, true),  {stage:2, weight:75});
assert.deepEqual(nextPlan({stage:1, weight:75}, false), {stage:1, weight:75});
assert.deepEqual(nextPlan({stage:2, weight:75}, true),  {stage:1, weight:77.5});
assert.deepEqual(nextPlan({stage:2, weight:75}, false), {stage:2, weight:75});
// isSuccess: 모두 달성 true, 초과 달성 true, 본 세트 하나 미달 false, 마지막 세트 미달 false, null 포함 false
assert.equal(startWeight(100, 75), 75);
assert.equal(startWeight(110, 70), 77.5);
assert.equal(startWeight(1, 70), 2.5);
// isValidWeight: 77.5 true; 0, -5, 76, 502.5, NaN false
// timer
const r = startRest(1000, 180);
assert.equal(remainingSeconds(r, 1000), 180);
assert.equal(remainingSeconds(r, 20000), 161);
assert.equal(remainingSeconds(r, 999999), 0);
assert.equal(remainingSeconds(adjustRest(r, 30, 1000), 1000), 210);
assert.equal(remainingSeconds(adjustRest(r, -300, 1000), 1000), 0);
assert.equal(formatTime(161), '2:41'); assert.equal(formatTime(5), '0:05');
// dates
assert.equal(localDate(new Date(2026, 11, 23, 0, 30)), '2026-12-23');
const g = monthGrid(2026, 12);
assert.equal(g.length, 35); assert.equal(g[0].date, '2026-11-29'); assert.equal(g[34].date, '2027-01-02');
assert.deepEqual(addMonth({year:2026, month:12}, 1), {year:2027, month:1});
```

- [ ] **Step 2:** `cd workout-app && node --test tests/` 실행. Expected: 모듈을 찾을 수 없어 FAIL
- [ ] **Step 3:** 위 시그니처대로 세 모듈을 구현한다. `package.json`의 `scripts.test`는 `node --test tests/`, `scripts.e2e`는 `node --test e2e/*.e2e.js`로 한다.
- [ ] **Step 4:** `npm test`와 `TZ=Asia/Seoul npm test` 실행. Expected: 모두 PASS
- [ ] **Step 5:** Commit `feat: 증량 규칙과 타이머, 날짜 계산 추가`

### Task 2: 앱 상태

**Files:** Create `js/state.js`; Test `tests/state.test.js`

**Interfaces — Consumes:** Task 1의 모든 함수
**Produces:** 모든 함수는 인자를 변경하지 않고 새 상태를 반환한다.
- `Progress = Plan & {sessionId: string|null}`. `sessionId`는 이 값을 만든 기록의 id이며, 직접 설정한 값이면 `null`이다.
- `Session = {id, lift, date, startedAt, plan: Plan, sets, success, before: Progress}`
- `Active = {id, lift, date, startedAt, plan: Plan, sets, before: Progress, rest: Rest|null}`
- `AppState = {version: 1, restSeconds, progress: {[liftId]: Progress|null}, history: Session[], active: Active|null}`
- `createState()`, `setPlan(state, lift, plan)`, `setRestSeconds(state, seconds)`(30~600, 벗어나면 `RangeError`)
- `startWorkout(state, lift, now: Date, id)`, `cancelWorkout(state)`, `completeWorkout(state)`
- `toggleSet(state, index, nowMs)`, `setReps(state, index, reps, nowMs)`, `changeRest(state, deltaSeconds, nowMs)`, `clearRest(state)`
- `deleteSession(state, id)`, `nextSetIndex(active): number`(첫 `null` 세트, 없으면 -1), `sessionsOn(state, date): Session[]`

동작 규칙:
- `toggleSet`은 `null`이면 목표 횟수로 채우고, 아니면 `null`로 되돌린다.
- 세트가 `null`에서 완료로 바뀌면 휴식을 시작한다. 단, 마지막 세트이거나 남은 세트가 없으면 `rest`를 `null`로 한다. 완료를 취소하면 `rest`를 `null`로 한다. 이미 완료된 세트의 횟수만 고치면 `rest`를 유지한다.
- `setReps`는 0~99의 정수만 허용하고, 벗어나면 `RangeError`를 던진다. 0회도 수행한 세트로 본다.
- `active`가 있으면 `startWorkout`은 상태를 그대로 반환한다. `active`인 종목에는 `setPlan`이 `Error`를 던진다.
- `active`가 없으면 `completeWorkout`은 상태를 그대로 반환한다.
- `deleteSession`은 `progress[lift].sessionId === id`일 때만 `before`로 되돌린다. 그 종목의 운동이 진행 중이면 최신 기록(`sessionId`가 가리키는 기록)의 삭제는 `Error`로 막는다.

- [ ] **Step 1: 실패하는 테스트 작성.** 공통 준비: `setPlan(createState(), 'squat', {stage:2, weight:75})`로 만든 상태에서 `new Date(2026,11,22,23,50)`에 id `'a'`로 운동을 시작한다.

| 테스트 이름 | 확인할 값 |
|---|---|
| 모두 성공하면 다음 단계로 간다 | `progress.squat`이 `{stage:1, weight:77.5, sessionId:'a'}`, `history.length` 1, `active` null |
| 본 세트 하나가 4회면 실패한다 | `success` false, 계획은 `{stage:2, weight:75}` 유지 |
| 체크하지 않은 세트가 있으면 실패한다 | `success` false |
| 완료를 두 번 호출해도 한 번만 적용된다 | 두 번째 결과가 첫 번째 결과와 `deepEqual` |
| 자정을 넘겨도 시작 날짜로 기록한다 | 다음 날 0시 10분에 세트를 체크하고 완료해도 `date`가 `'2026-12-22'` |
| 세트를 완료하면 휴식이 시작된다 | `rest.endsAt === now + 180000`, 마지막 세트 뒤에는 `rest` null |
| 취소하면 단계가 바뀌지 않는다 | `progress`가 시작 전과 `deepEqual`, `history` 비어 있음 |
| 최신 기록을 삭제하면 되돌린다 | `{stage:2, weight:75, sessionId:null}` |
| 두 기록을 최신순으로 삭제하면 처음으로 돌아간다 | 위와 같음 |
| 완료 뒤 직접 바꾼 값은 삭제해도 유지된다 | `setPlan`으로 바꾼 `{stage:1, weight:60}` 유지 |
| 이전 기록을 삭제해도 현재 단계는 유지된다 | `progress`가 삭제 전과 `deepEqual` |
| 종목별 진행이 독립적이다 | 스쿼트를 완료해도 `progress.bench` 변화 없음 |

- [ ] **Step 2:** `npm test` 실행. Expected: `state.test.js` FAIL
- [ ] **Step 3:** `js/state.js` 구현
- [ ] **Step 4:** `npm test` 실행. Expected: PASS
- [ ] **Step 5:** Commit `feat: 운동 진행 상태와 기록 관리 추가`

### Task 3: 저장과 백업

**Files:** Create `js/storage.js`; Test `tests/storage.test.js`

**Interfaces — Consumes:** `AppState`, `createState`
**Produces:**
- `KEY = 'workout-app'`, `CORRUPT_KEY = 'workout-app:corrupt'`
- `load(storage): {state: AppState, corrupt: boolean}`; `save(storage, state): boolean`(예외가 나면 `false`)
- `exportBackup(state): string`; `parseBackup(text): AppState`(올바르지 않으면 `Error('올바른 백업 파일이 아닙니다.')`)

검사 범위: 버전 1, 휴식 시간 범위, 네 종목의 `Progress`, 모든 기록과 진행 중인 운동의 필드 형식, 종목 id, 무게, 횟수, 실제로 존재하는 날짜, 중복 id. `load`도 같은 검사를 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - 저장 후 불러오면 `deepEqual`이다. 진행 중인 운동과 휴식도 포함한다.
  - 저장된 값이 없으면 `createState()`와 `corrupt: false`를 반환한다.
  - `'{깨짐'`이 저장되어 있으면 `corrupt: true`이고, `CORRUPT_KEY`에 원본 문자열이 남는다.
  - `setItem`이 예외를 던지면 `save`는 `false`이다.
  - `parseBackup`은 `''`, `'[]'`, 버전 2, 종목 `'curl'`, 무게 `"75"`, 날짜 `'2026-13-40'`을 모두 거부한다.
- [ ] **Step 2:** `npm test` 실행. Expected: `storage.test.js` FAIL
- [ ] **Step 3:** `js/storage.js` 구현
- [ ] **Step 4:** `npm test` 실행. Expected: PASS
- [ ] **Step 5:** Commit `feat: 기록 저장과 백업 검사 추가`

### Task 4: 앱 틀, 운동 선택 화면, 시작 무게 설정

**Files:** Create `index.html`, `styles.css`, `js/dom.js`, `js/app.js`, `js/views/home.js`, `js/views/settings.js`, `e2e/helpers.js`, `e2e/home.e2e.js`

**Interfaces — Consumes:** Task 1~3
**Produces:**
- `h(tag, props, ...children): HTMLElement`(`props`의 `on*`은 이벤트, 나머지는 속성, 문자열 자식은 텍스트 노드)
- 각 화면은 `render(state, ctx): HTMLElement`를 내보낸다.
- `ctx = {update(fn: AppState → AppState), go(route), route, now(): Date, ask({title, body, confirmLabel}): Promise<boolean>}`
- `route = {name: 'home'|'workout'|'calendar'|'settings'|'setup', lift?, date?, month?}`
- `update`는 저장에 실패하면 `role="alert"`로 "저장하지 못했습니다. 저장 공간을 확인해 주세요."를 표시하고, 새 상태는 화면에 유지한다.
- `e2e/helpers.js`: `openApp({state?, now?}): Promise<{page, context, close}>`. 임시 포트의 정적 서버를 열고 390×844 화면을 사용하며, `state`는 `localStorage`에 미리 넣고 `now`는 Playwright의 `page.clock`으로 정한다.

화면 내용:
- 하단 탭은 운동, 달력, 설정이다. 색상은 시안을 따른다: 글자 `#28323c`, 강조 `#3399ff`, 작은 파란 글자 `#1b7fe0`, 카드 `#f2f4f6`, 실패 `#d63c45`. 달력 탭은 Task 6 전까지 제목만 표시한다.
- `setup` 화면은 "1RM으로 계산"(1RM, 비율 70/75/80%, 기본 75%)과 "직접 입력"(무게, 1단계 또는 2단계)을 제공한다. 계산 결과는 무게 입력란에 채워서 수정할 수 있게 한다. 잘못된 무게에는 "2.5kg 단위로 입력해 주세요."를 표시한다.
- 설정 화면은 종목별 현재 무게와 단계(누르면 `setup`)와 휴식 시간(30초 단위, 30초~10분)을 보여준다. 진행 중인 종목은 바꿀 수 없다고 표시한다.

- [ ] **Step 1: 실패하는 브라우저 테스트 작성**
  - 처음 열면 "시작 무게 설정"이 4개 보인다.
  - 스쿼트 1RM에 `100`을 넣고 저장하면 카드에 "1단계", "75kg × 3회 × 7세트", "75kg × 5회"가 보이고, 새로고침해도 유지된다.
  - 2단계 75kg을 직접 입력하면 카드에 "77.5kg × 3회"가 보인다.
  - 무게 `76`은 저장되지 않고 오류 문구가 보인다.
  - `localStorage.setItem`이 예외를 던지게 하면 저장 오류 문구가 보인다.
  - 손상된 데이터로 열면 "저장된 기록을 읽지 못했습니다. 원본은 따로 보관했습니다."가 보인다.
- [ ] **Step 2:** `npm run e2e` 실행. Expected: FAIL
- [ ] **Step 3:** 위 파일을 구현한다. `playwright`는 `createRequire`로 불러온다.
- [ ] **Step 4:** `npm test && npm run e2e` 실행. Expected: PASS
- [ ] **Step 5:** Commit `feat: 운동 선택과 시작 무게 설정 화면 추가`

### Task 5: 운동 중 화면과 휴식 타이머

**Files:** Create `js/views/workout.js`, `js/device.js`, `e2e/workout.e2e.js`; Modify `js/app.js`, `js/views/home.js`, `styles.css`

**Interfaces — Consumes:** Task 2의 운동 함수, Task 4의 `ctx`
**Produces:** `unlockSound()`, `beep()`, `keepAwake(on: boolean): Promise<void>`. 지원하지 않는 기기에서는 예외 없이 아무 일도 하지 않는다.

동작 규칙:
- 세트 행을 누르면 `toggleSet`, 횟수를 누르면 숫자 입력 창을 열어 `setReps`를 호출한다. 행과 횟수는 서로 겹치지 않는 별도의 버튼으로 만든다.
- 아래쪽 영역은 휴식 중이면 타이머, 남은 세트가 없으면 "운동 완료", 그 밖에는 비워 둔다. 목록 맨 아래에는 "여기까지만 하고 완료"를 둔다.
- 남은 세트가 있으면 "체크하지 않은 세트가 있어 실패로 저장됩니다."를 확인받는다. 취소할 때는 "이 운동은 저장되지 않습니다."를 확인받는다.
- 완료하면 성공 또는 실패와 다음 단계, 무게를 보여주는 결과 화면을 표시한다.
- 휴식이 0초가 되면 전체 화면 알림을 표시하고 `beep()`를 휴식마다 한 번만 실행한다. "세트 시작"은 `clearRest`를 호출한다.
- `visibilitychange`로 화면에 돌아오면 남은 시간을 다시 계산하고 화면 꺼짐 방지를 다시 요청한다. 화면 꺼짐 방지는 운동 중에만 켠다.
- 1초마다 전체 화면을 다시 그리지 않고 타이머 글자만 바꾼다. 다음 세트가 바뀌면 `scrollIntoView({block:'center'})`를 호출한다.

- [ ] **Step 1: 실패하는 브라우저 테스트 작성.** 시작 상태는 스쿼트 2단계 75kg이다.
  - 첫 세트를 누르면 "3:00"이 보이고, 19초 뒤 "2:41"이 된다. `+30초`를 누르면 "3:11"이 된다.
  - 세트 두 개를 체크하고 새로고침한 뒤 "이어서 하기"를 누르면 두 세트가 체크되어 있고 타이머가 이어진다.
  - 180초가 지나면 "휴식 끝", "2세트", "75kg × 5회"가 보이고, "세트 시작"을 누르면 사라진다.
  - 6세트를 모두 체크하고 완료하면 성공과 "1단계", "77.5kg"이 보인다.
  - 3세트를 4회로 고치고 완료하면 실패와 "2단계", "75kg"이 보인다.
  - 한 세트만 체크하고 완료하면 확인 창이 나오고, 거절하면 운동이 계속된다.
  - 1단계(8세트)에서 5세트까지 체크하면 6세트 행이 타이머에 가려지지 않는다(행의 아래쪽 좌표 ≤ 타이머의 위쪽 좌표).
- [ ] **Step 2:** `npm run e2e` 실행. Expected: `workout.e2e.js` FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** `npm test && npm run e2e` 실행. Expected: PASS
- [ ] **Step 5:** Commit `feat: 세트 체크와 휴식 타이머 추가`

### Task 6: 달력과 기록 상세

**Files:** Create `js/views/calendar.js`, `e2e/calendar.e2e.js`; Modify `js/app.js`, `styles.css`

**Interfaces — Consumes:** `monthGrid`, `addMonth`, `sessionsOn`, `deleteSession`

- [ ] **Step 1: 실패하는 브라우저 테스트 작성.** 오늘은 2026-12-23이고, 22일에 스쿼트 2단계 75kg 성공과 벤치프레스 1단계 60kg 실패 기록이 있다.
  - 처음에는 23일이 선택되어 있고 "운동 기록이 없습니다."가 보인다.
  - 22일에만 파란 막대가 있고, 누르면 두 기록의 종목, 단계, 무게, 성공 여부가 보인다.
  - 스쿼트 기록을 누르면 6개 세트의 무게와 횟수가 보인다. 수행하지 않은 세트는 "안 함"으로 표시한다.
  - 확인을 거쳐 스쿼트 기록을 삭제하면 목록에서 사라지고, 운동 탭의 스쿼트가 2단계 75kg으로 돌아온다.
  - 다음 달로 이동하면 "2027년 1월"이 보이고, "오늘"을 누르면 "2026년 12월"의 23일로 돌아온다.
- [ ] **Step 2:** `npm run e2e` 실행. Expected: `calendar.e2e.js` FAIL
- [ ] **Step 3:** 구현. 진행 중인 종목의 최신 기록을 삭제하려 하면 "진행 중인 운동을 먼저 끝내 주세요."를 표시한다.
- [ ] **Step 4:** `npm test && npm run e2e` 실행. Expected: PASS
- [ ] **Step 5:** Commit `feat: 운동 달력과 기록 상세 추가`

### Task 7: 백업, 설치, 오프라인

**Files:** Create `manifest.webmanifest`, `sw.js`, `icons/icon-180.png`, `icons/icon-512.png`, `README.md`, `e2e/offline.e2e.js`; Modify `index.html`, `js/app.js`, `js/device.js`, `js/views/settings.js`

**Interfaces — Consumes:** `exportBackup`, `parseBackup`
**Produces:** `shareFile(name, text): Promise<void>`. 파일 공유를 지원하면 `navigator.share`, 아니면 다운로드를 사용한다. 사용자가 공유 창을 닫은 경우(`AbortError`)는 오류로 보지 않는다.

- 백업 파일 이름은 `workout-backup-YYYY-MM-DD.json`이다.
- 서비스 워커는 네트워크를 먼저 시도하고, 3초 안에 응답이 없거나 실패하면 캐시를 쓴다. 설치할 때 앱 파일을 모두 캐시한다.
- `manifest`는 `display: standalone`, `start_url`과 `scope`는 `./`로 한다. `apple-touch-icon`을 연결한다.
- 시작할 때 `navigator.storage.persist()`를 지원하면 호출한다.
- `README.md`에는 로컬 실행, 테스트, 아이폰 설치 방법, 백업 방법, 타이머의 제약을 쓴다.

- [ ] **Step 1: 실패하는 브라우저 테스트 작성**
  - 내보낸 파일을 빈 앱에서 불러오고 확인하면 기록과 단계가 같다.
  - 잘못된 파일을 불러오면 "올바른 백업 파일이 아닙니다."가 보이고 기존 기록이 유지된다.
  - 서비스 워커가 준비된 뒤 `context.setOffline(true)`로 새로고침해도 운동 화면이 열린다.
- [ ] **Step 2:** `npm run e2e` 실행. Expected: `offline.e2e.js` FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** `npm test && npm run e2e` 실행. Expected: PASS
- [ ] **Step 5:** 네 화면을 390×844로 캡처하여 승인된 시안과 비교하고, 다른 부분을 고친다.
- [ ] **Step 6:** Commit `feat: 백업과 오프라인 실행 추가`

## 완료 후 사용자 확인

배포 승인을 받은 뒤 실제 아이폰에서 홈 화면 추가, 화면 꺼짐 방지, 소리, 오프라인 실행, 백업 공유를 확인한다. 이 항목들은 Chromium 테스트로 보장할 수 없다.
