# 프로젝트 규칙 (모든 에이전트 공통)

이 파일이 규칙의 유일한 원본입니다. Claude Code는 `CLAUDE.md`의 `@AGENTS.md`로, Codex 등은 이 파일을 직접 읽습니다.

## 유형과 모듈
- 유형: **3D 월드** (three.js + Rapier, Vite)
- 모듈
  | 모듈 | 상태 |
  |---|---|
  | DB | **on** |
  | 3D 에셋 | **on** |
  | 실시간 | off |
  | 업로드 | off |
  | 영상 | off |
  | 비공개 미디어 | off |
- 켠 모듈의 규칙만 지킨다. **꺼진 모듈의 리소스(코드, 바인딩, 버킷, 큐, Durable Object, 테이블, 설정 등)는 만들지 않는다.** 필요해 보이면 만들기 전에 사람에게 묻는다.

## 배포 구조
- Cloudflare **Worker 1개**가 화면 정적 파일(`dist`, Workers Static Assets)과 `/api/*`를 함께 제공한다. Worker를 더 만들지 않는다.
- Worker placement region: **`aws:ap-southeast-1`**
- DB: **Neon Postgres (`aws-ap-southeast-1`)**, Worker에서는 **Hyperdrive** 바인딩으로만 접속한다.

## 비밀값
- 비밀값(DB 연결 문자열, API 키, 토큰)은 **`wrangler secret`**(배포)과 **`.dev.vars`**(로컬)에만 둔다.
- 코드, `wrangler` 설정 파일, `.env`, 커밋, 로그, 채팅에 비밀값을 쓰지 않는다. `.dev.vars`는 Git에 올리지 않는다.

## 빌드와 캐시
- 빌드 파일은 **해시가 들어간 파일 이름**으로 만들고, `Cache-Control: public, max-age=31536000, immutable`(1년)로 제공한다. `index.html`처럼 이름이 고정된 파일은 캐시하지 않거나 짧게 둔다.
- 에셋 주소는 **`mediaUrl()` 함수 하나**로만 만든다. 코드에 에셋 경로나 도메인을 직접 쓰지 않는다.

## 3D 에셋
- 모델은 **GLB**(Meshopt 또는 Draco 압축), 텍스처는 **KTX2**.
- **첫 화면에 받는 데이터는 합계 10MB 이내.** 나머지는 필요할 때 나눠 불러온다.
- 품질은 **3단계**(낮음·보통·높음)를 두고, 기기 성능에 맞춰 고른다.
- 목표 프레임: **모바일 30fps, 데스크톱 60fps.** 못 맞추면 품질 단계를 자동으로 낮춘다.
- 글꼴은 **Pretendard**.

## DB 사용
- 오래 남길 데이터(계정 설정, 저장 상태, 진행도 등)만 DB에 쓴다.
- **위치·움직임·입력 같은 순간 상태는 DB에 쓰지 않는다.**
