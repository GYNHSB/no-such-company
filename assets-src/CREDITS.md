# 외부 자료와 생성 기록

## 원룸 (`public/models/room.glb`, 원본 `assets-src/room/room.blend`)

### 실사 텍스처 (Poly Haven, CC0)

| 쓰인 곳            | 자료                              | 만든 사람                         | 주소                                      |
| ------------------ | --------------------------------- | --------------------------------- | ----------------------------------------- |
| 바닥 장판          | Laminate Floor 03 (1k, 색 그림만) | Charlotte Baglioni, Dario Barresi | https://polyhaven.com/a/laminate_floor_03 |
| 침대 틀, 책상 상판 | Oak Veneer 05 (1k, 색 그림만)     | Jenelle van Heerden               | https://polyhaven.com/a/oak_veneer_05     |
| 이불               | Cotton Jersey (1k, 색 그림만)     | Rico Cilliers, colormass          | https://polyhaven.com/a/cotton_jersey     |

### 직접 만든 텍스처

- 줄무늬 벽지, 흰 타일: 코드로 그린 512px 그림 (2026-11-26, Claude Code로 생성).

### 모델

- 벽, 문, 가구, 소품: 기본 도형을 조합해 직접 만듦 (2026-11-26, Claude Code + Blender MCP).
- 외부 모델은 쓰지 않았다.

### 조명 굽기

- Blender 5.3 Cycles, Diffuse(Direct + Indirect, Color 끔), 1024px, 512 샘플, 여백 2px(Extend), 2026-11-26.
- 빛: 창 안쪽 Area Light(차가운 낮빛), 책상 스탠드 Point Light(따뜻한 빛).

## 시작 화면 (`public/videos/title_sign_night.mp4`, `public/images/title_sign_night.webp`)

- 영상: 펜이 "sign"을 쓰고 제목이 나오는 18초 영상(1920 x 1080). Claude Design으로 생성 (2026-11-27, 신협성).
- 그림: 왼쪽 제목 "sign"과 손글씨 부제, 오른쪽 서명하는 손. Claude Design으로 생성 (2026-11-27, 신협성). 원본 PNG는 `assets-src/title/title_sign_night.png`, 게임에는 WebP(품질 86)로 바꿔 넣었다.
- 그림 안에 플레이어 이름은 없다. 게임은 영상 12.95초에서 멈추고 이 그림으로 바꾼다(영상의 부제 대신 그림의 손글씨 부제를 쓰려고).

## 노트북 (`public/models/laptop.glb`, 원본 `assets-src/laptop/laptop.blend`)

- 기본 도형을 조합해 직접 만듦: 둥근 모서리 본체·덮개, 키보드(6줄), 터치패드, 힌지, 화면 베젤, 웹캠, 앞쪽 홈 (2026-11-26, Claude Code + Blender MCP). 외부 자료를 쓰지 않았다.
- 원점은 바닥면 가운데. 루트 이름은 `interact_laptop`이라 겨냥 판정이 그대로 된다.
- 화면(`laptop_screen`, 스스로 빛나는 면)의 방향·크기는 `room.glb`의 노트북과 같고, 가운데는 약 1mm 앞이다. 원점 기준 가운데 (0, 0.1240, -0.1097) m(glTF 좌표), 바라보는 방향 (0, 0.2571, 0.9664), 0.31 x 0.19 m.
- 조명을 굽지 않았다(두 번째 UV 없음). 게임에서는 `room.glb`의 `interact_laptop`을 감추고 그 자리(-1.3, 0.74, 0.489)에 그린다(`src/game/world/Laptop.tsx`). 조명을 다시 구울지는 원룸 담당과 정한다.

## 화상 면접 영상 (`public/videos/interview_laptop_talk.mp4`, `interview_laptop_listen.mp4`)

- 원본은 `interview_full_v3style_cropped.mp4`(1236 x 720, 24fps, 47.88초, 26MB)이고 레포에는 넣지 않았다. 원본을 만든 도구와 날짜는 만든 사람이 적는다.
- `interview_laptop_talk.mp4`: 원본 전체를 가볍게 다시 인코딩한 것(H.264 CRF 27, 0.5초마다 키프레임, AAC 96k, 약 5MB). 2026-11-29, ffmpeg.
- 글리치 구간(원본의 437~448번째 프레임, 0.5초)을 네 배로 느리게 늘려 2초로 만들었다. 그 구간은 소리가 없어서 소리에는 1.5초의 빈 구간을 넣었다. 그래서 영상 길이는 49.38초이고, 글리치 뒤의 시각은 타임코드 파일보다 1.5초씩 늦다.
- `interview_laptop_listen.mp4`: 원본의 24.5 ~ 28.333초(면접관이 고개를 끄덕이며 듣는 모습)를 소리 없이 자른 것. 첫 장면(정면을 보는 모습)과 끝 장면이 거의 같아서(SSIM 0.99) 이어 붙여도 튀지 않는다. 게임은 첫 장면에 멈춰 두었다가 한 번씩 트는 것을 불규칙하게 되풀이한다. 타임코드 파일의 듣는 구간(24.49 ~ 28.99초)보다 짧게 잘랐다.
- 대사와 구간의 시각은 `assets-src/interview/interview_v3style_timecodes.json`과 같은 내용의 자막 파일 `.srt`에 있다. 게임이 쓰는 값은 `src/ui/screens/laptop/videoScript.ts`에 옮겨 적었다.
- 영상 안에 플레이어 이름은 없다.

## 채용 사이트 공고의 회사 사진 (`public/images/jobsite_*.webp`)

- 여덟 장이다. 원본은 PNG(1672 x 941, 두 장은 1376 x 768)이고 레포에는 넣지 않았다. 원본을 만든 도구와 날짜는 만든 사람이 적는다.

| 파일                             | 원본                                    |
| -------------------------------- | --------------------------------------- |
| `jobsite_office_day.webp`        | Gemini_Generated_Image_rw5iiarw5iiarw5i |
| `jobsite_meeting_room_day.webp`  | 햇살 가득한 모던 회의실                 |
| `jobsite_office_night.webp`      | 도시 야경이 비치는 따뜻한 오피스        |
| `jobsite_whiteboard_night.webp`  | Gemini_Generated_Image_4y6u6f4y6u6f4y6u |
| `jobsite_meeting_night.webp`     | 도시의 밤, 열띤 아이디어 회의           |
| `jobsite_desk_night.webp`        | 따뜻한 램프가 비추는 밤의 책상          |
| `jobsite_lounge_talk_night.webp` | 도심 야경 속 따뜻한 오피스 라운지 모임  |
| `jobsite_lounge_night.webp`      | 밤의 아늑한 오피스 라운지               |

- 가운데를 4:3으로 잘라 800 x 600 WebP(품질 80, 한 장에 30 ~ 63KB)로 바꿨다. 2026-11-30, ffmpeg.
- 공고 24건에 위 표의 차례대로 돌려 쓴다(`jobSiteSample.ts`의 `PHOTOS`). 밝은 낮 사진 두 장이 목록의 첫 줄에 오게 맨 앞에 두었다. 공고 상세의 사진 넘겨 보기에도 쓴다.
- 사진 안에 플레이어 이름과 실제 브랜드는 없다. 사진 속 사람은 실제 인물이 아니다(만든 사람이 확인한다).

## 채용 사이트 포트폴리오의 작품 그림 (`public/images/portfolio_*.svg`)

- 다섯 장을 SVG로 직접 그렸다 (2026-11-30, Claude Code). 외부 자료를 쓰지 않았다.
  - `portfolio_bakery.svg`: 동네 빵집 브랜드 리뉴얼(포장 상자, 로고, 색)
  - `portfolio_library.svg`: 구립 도서관 안내 표지판(층별 안내판, 픽토그램)
  - `portfolio_fair.svg`: 청년 창업 박람회 포스터 3종. 도형만으로 만들었고 손글씨는 넣지 않았다(4일차 대본이 "세 번째 장에는 이런 게 없다"고 한다)
  - `portfolio_banchan.svg`: 반찬 가게 모바일 주문 화면(홈, 상세, 장바구니)
  - `portfolio_poetry.svg`: 독립 출판 시집 표지와 내지
- 가게, 도서관, 출판사 이름은 모두 지어낸 것이다(밀담, 새봄구립도서관, 찬찬, 물결출판).
- 글자는 글꼴 파일을 넣지 않고 보는 컴퓨터의 글꼴로 그린다. 직접 만든 이미지로 바꿀 때는 `jobSiteSample.ts`의 `image`만 바꾸면 된다.

## 모레온 로고 (`public/images/logo_moraeon.svg`)

- 둥근 사각형 두 장이 겹친 모양을 SVG 코드로 직접 그림 (2026-11-27, Claude Code). 외부 자료를 쓰지 않았다.
