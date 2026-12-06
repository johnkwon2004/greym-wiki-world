# 그레이엠 에이전시 위키 월드

그레이엠스튜디오의 업무 지식이 방마다 전시된 3D 사옥입니다. 걸어 다니며 위키 문서를 읽고, 방마다 도장을 모아 '그레이엠 패스'를 완성합니다.

- 기획서: [PRD.md](./PRD.md) · 프로젝트 규칙: [AGENTS.md](./AGENTS.md)
- 화면: three.js `WebGPURenderer`(안 되면 WebGL2 자동 전환, 주소 끝 `?renderer=webgl`로 강제) + Rapier 물리
- 서버: Cloudflare Worker 1개(정적 파일 + `/api/*`), DB는 Neon Postgres(싱가포르) ↔ Hyperdrive

## 조작

| | 컴퓨터 | 휴대폰 |
|---|---|---|
| 이동 | W A S D / 방향키, Shift 달리기 | 화면 왼쪽을 눌러 조이스틱 |
| 둘러보기 | 마우스 끌기, 휠로 거리 | 화면 오른쪽 끌기 |
| 읽기·열기 | E 또는 아래 버튼 | 아래 버튼 |
| 지도 | M | 오른쪽 위 미니맵 |

주소 끝에 `?debug=1`을 붙이면 FPS가 보입니다.

## 위키 문서 추가하는 방법

1. `content/wiki/<방 폴더>/` 안에 새 `.md` 파일을 만듭니다. 파일 이름은 영문 소문자·숫자·하이픈만 씁니다(예: `logo-usage.md`).

   | 방 | 폴더 |
   |---|---|
   | 브랜딩방 | `branding` |
   | 디자인방 | `design` |
   | 마케팅방 | `marketing` |
   | 콘텐츠/영상방 | `content-video` |
   | SEO·AEO·GEO방 | `seo-aeo-geo` |

2. 맨 위에 frontmatter를 쓰고, 그 아래에 본문(마크다운)을 씁니다.

   ```markdown
   ---
   title: 로고 사용 규칙            # 제목 (필수, 60자 이내)
   room: branding                  # 방 = 폴더 이름 (필수)
   tags: [로고, 가이드]             # 태그
   summary: 로고 여백과 최소 크기 기준을 정리합니다.   # 요약 (필수)
   related: [brand-voice-guide]    # 관련 문서의 파일 이름
   core: false                     # (선택) 핵심 문서면 true — 방마다 정확히 3개
   display: shelf                  # (선택) frame 액자 / shelf 책장 / desk 작업대
   order: 4                        # (선택) 배치 순서
   ---
   본문을 여기에 씁니다.
   ```

3. `npm run build`(또는 배포 `npm run deploy`)를 하면 방의 빈 자리에 전시물이 자동으로 생기고, 검색·지도에도 바로 나옵니다.
   - 틀린 곳(방 이름 불일치, 없는 관련 문서, 빠진 제목·요약, 핵심 문서 개수 등)이 있으면 빌드가 멈추고 이유를 알려 줍니다.
   - 방마다 자리는 최대 19개(SEO·AEO·GEO방은 15개)입니다.
   - 방 이름·색·소개는 `content/rooms.yaml`에서 바꿉니다.
   - 클라이언트 실명·견적·내부 자료는 넣지 마세요(공개 저장소·공개 사이트입니다).

## 개발

```bash
npm install
npm run db:migrate        # db/migrations/*.sql 적용 (.dev.vars 의 DATABASE_URL 사용)
npm start                 # 빌드 + wrangler dev → http://localhost:8787
npm run deploy            # 빌드 + wrangler deploy
```

`.dev.vars`(Git에 올리지 않음)에 필요한 값: `DATABASE_URL`, `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`, `IP_SALT`.
배포 환경의 `IP_SALT`는 `wrangler secret`으로만 둡니다.

## 방명록 숨기기

관리자 화면은 없습니다. 숨길 글은 DB에서 `UPDATE guestbook SET hidden = true WHERE id = <번호>;` 로 처리합니다.
