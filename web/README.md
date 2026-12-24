# reflex 웹판

뉴런을 이어 반사 신경을 만드는 퍼즐 게임. React + TypeScript + Vite 로 만들었고 서버가 없다.
진행은 브라우저의 localStorage(`reflex/v1`)에만 남는다.

## 실행

```
npm ci
npm run dev       # 개발 서버
npm run check     # 타입, 린트, 단위 테스트, 빌드
npm run e2e       # 빌드한 뒤 브라우저 테스트. 포트는 PORT=4182 처럼 바꾼다
npm run build     # dist/ 에 정적 파일을 만든다
npm run preview   # dist/ 를 띄워 본다
```

## 구조

```
src/core     엔진, 채점, 회로 부호화 (계약은 src/core/api.md)
src/levels   레벨 정의와 참조 해답
src/play     플레이 화면과 자유 편집 화면 (계약은 src/play/props.ts)
src/app      지도, 주소, 저장, 공유, 오류 처리
src/theme    색과 글꼴 (시각·글 규칙은 DESIGN.md)
e2e          브라우저 테스트
```

## 올리기

`npm run build` 로 나온 `dist/` 안의 파일을 정적 호스팅에 그대로 올린다.
상대 경로로 빌드하고 화면 이동은 `#` 뒤만 쓰므로, 하위 경로에 올려도 되고 서버 설정도 필요 없다.
파일을 더블클릭해 `file://` 로 열면 돌아가지 않는다.
https 가 아니면 브라우저가 공유 링크 자동 복사를 막을 수 있다. 그때는 링크를 직접 고르는 창이 뜬다.

글꼴 Song Myung, IBM Plex Sans KR 은 SIL Open Font License 1.1 을 따른다. 전문은 `public/licenses/` 에 있다.
