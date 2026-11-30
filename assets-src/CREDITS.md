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

## 화장실 (`public/models/bathroom.glb`, `bathroom_lightmap.png`, 원본 `assets-src/bathroom/bathroom.blend`)

- 기본 도형을 조합해 직접 만듦: 벽·바닥·천장, 문틀과 문짝, 방 쪽 불 스위치, 변기, 세면대, 김 서린 거울, 샤워기, 수건·휴지걸이 같은 소품 (2026-11-30, Claude Code + Blender 5.3 스크립트 `assets-src/bathroom/build_bathroom.py`). 외부 모델을 쓰지 않았다.
- 수건 모양(얇은 봉에 반 접어 건 흰 수건)은 사용자가 준 블로그 사진을 보고 참고만 했다. 사진은 게임과 레포에 넣지 않았다.
- 문틀, 문짝, 방 쪽 스위치는 방과 화장실 양쪽에서 보여서 조명을 굽지 않고 색만 칠했다.
- 타일 무늬는 `room.blend`의 `tex_tiles_ffffff`(벽, 타일 30cm), `tex_tiles_c9c7c2`(바닥, 타일 10cm)를 그대로 가져와 방과 톤을 맞췄다. 김 서린 거울 무늬(`tex_mirror_fog`)는 스크립트가 만든다.
- 배치는 평면도 사진의 화장실을 위아래로 뒤집어 참고했다(사진 자체는 쓰지 않았다). 방 동쪽 벽의 `bathroom_door` 뒤, `room.glb`와 같은 좌표에 놓인다.
- 조명은 천장등 하나로 Cycles에서 구웠다(두 번째 UV `Lightmap`). 구운 뒤 `post_lightmap.py`로 잔 얼룩을 부드럽게 하고, 밝기를 방의 구운 빛(가운데값 0.46)보다 조금 밝은 0.58에 맞췄다.

## 모기 잡기 손 사진 (`public/images/hand_*_raise_day.webp`, `hand_both_*_day.webp`)

- 왼손, 오른손, 맞닿기 직전, 박수, 모기 잡은 손바닥, 빈 손바닥 여섯 장(1600 x 1600, 투명 배경). Claude Design에서 Canva를 연결해 생성 (2026-11-30, 신협성).
- 여섯 장 모두 같은 화면 크기와 위치라, 겹치면 두 손이 가운데 세로선에서 맞물린다.
- 원본 PNG는 `assets-src/hands/`, 게임에는 WebP로 바꿔 넣었다.
- Canva로 만든 이미지의 상업 사용 조건은 아직 확인하지 않았다. 배포 전에 확인한다.

## 모기 그림 (`src/minigames/mosquito/MosquitoHunt.tsx`)

- 흰줄숲모기를 SVG 코드로 직접 그림 (2026-11-30, Claude Code). 외부 자료를 쓰지 않았다.

## 노트북 (`public/models/laptop.glb`, 원본 `assets-src/laptop/laptop.blend`)

- 기본 도형을 조합해 직접 만듦: 둥근 모서리 본체·덮개, 키보드(6줄), 터치패드, 힌지, 화면 베젤, 웹캠, 앞쪽 홈 (2026-11-26, Claude Code + Blender MCP). 외부 자료를 쓰지 않았다.
- 원점은 바닥면 가운데. 루트 이름은 `interact_laptop`이라 겨냥 판정이 그대로 된다.
- 화면(`laptop_screen`, 스스로 빛나는 면)의 방향·크기는 `room.glb`의 노트북과 같고, 가운데는 약 1mm 앞이다. 원점 기준 가운데 (0, 0.1240, -0.1097) m(glTF 좌표), 바라보는 방향 (0, 0.2571, 0.9664), 0.31 x 0.19 m.
- 조명을 굽지 않았다(두 번째 UV 없음). 게임에서는 `room.glb`의 `interact_laptop`을 감추고 그 자리(-1.3, 0.74, 0.489)에 그린다(`src/game/world/Laptop.tsx`). 조명을 다시 구울지는 원룸 담당과 정한다.

## 멀티탭, 플러그, 선풍기, 헤어 드라이어 (`public/models/props.glb`, 원본 `assets-src/props/props.blend`)

- 기본 도형을 조합해 직접 만듦 (2026-11-29, Claude Code + Blender MCP). 외부 자료를 쓰지 않았다.
  - `prop_fan`: 선풍기(받침과 단추, 기둥, 모터, 날개 3장, 살 달린 덮개)
  - `prop_dryer`: 헤어 드라이어(몸통, 바람 나오는 곳, 손잡이, 단추)
  - `prop_strip`: 6구 멀티탭(구멍 간격 0.1m, 전원 단추)
  - `prop_plug`: 플러그 하나(쇠막대 2개, 선이 옆으로 나감). 게임이 여섯 개로 복사해 색을 입힌다
- 원점은 각 물체의 바닥면 가운데(플러그는 구멍 윗면 가운데).
- 그늘 굽기: Blender 5.3 Cycles, AO, 96 샘플, 꼭짓점 색(`Col`)으로 구움. 바닥에 닿는 곳이 어두워지게 굽는 동안 바닥면을 두었고, 너무 짙지 않게 `0.4 + 0.6 x sqrt(AO)`로 옅게 했다.
- 방의 조명(`room_lightmap.png`)에는 굽지 않았다(옮길 수 있는 물건이라서). 대신 아래 "자리마다의 빛"을 놓인 자리에 맞춰 입힌다.
- 놓는 자리와 전선이 지나는 길은 `src/game/world/powerStrip.ts`에 있다. 전선은 코드로 만든다.

## 전선 정리 미니게임의 무대 (`public/models/cables.glb`, `cables_lightmap.png`, 원본 `assets-src/cables/cables.blend`)

- `assets-src/room/room.blend`에서 멀티탭 둘레(바닥, 서쪽 벽, 걸레받이, 책상, 의자, 콘센트, 공유기, 휴지통)를 가져와 x -2.1 ~ -0.2, z 0.05 ~ 3.05(게임 좌표)로 잘랐다 (2026-11-30, Claude Code + Blender MCP). 방과 같은 좌표를 쓴다. `room.blend`는 고치지 않았다. 외부 자료를 새로 쓰지 않았다(바닥과 책상의 그림은 방의 것 그대로다).
- 벽의 콘센트(`outlets`)는 방의 것(얇은 판 두 개)을 쓰지 않고 새로 만들었다: 공유기 옆의 것은 빼고, 책상 뒤의 것은 벽판에 플러그가 꽂혀 선이 아래로 나오는 모양이다. 멀티탭에서 오는 선이 여기서 끝난다.
- 의자는 책상에서 빼 둔 자리(+0.75, +0.25)에 있다. 멀티탭은 `props.blend`의 `prop_strip`을 방에 놓인 자리에 두었다.
- 플러그 두 가지를 기본 도형으로 새로 만들었다: `plug_basic`(둥근 몸통), `plug_adapter`(충전기 어댑터). 원점은 구멍 윗면 가운데이고 선은 +x로 나간다. 게임이 여섯 개로 복사해 선의 색을 입힌다.
- 카메라가 놓일 자리와 보는 곳은 `marker_camera`, `marker_target`이다.
- 조명: Blender 5.3 Cycles, Diffuse(Direct + Indirect, Color 끔), 192 샘플, 1024 x 1024, 두 번째 UV(`Lightmap`). 멀티탭은 게임에서 옮길 수 있어서 그늘과 되비침에서 빼고 구웠다(바닥에 멀티탭 그늘이 남지 않는다). 빛은 방의 `light_window`와 `light_desk_lamp` 그대로다. 잘라 온 무대에는 빛을 되비치는 다른 벽과 천장이 없어서, 사방에서 오는 옅은 빛(세기 0.55)을 더해 구웠다. 게임에서는 구운 값에 1.5를 곱한다(`CableGame.tsx`의 `STAGE_LIGHT`).
- 방 모델이나 조명을 바꾸면 다시 가져와 구워야 한다.

## 자리마다의 빛 (`src/game/world/roomProbes.ts`)

- 방의 조명을 구운 것과 같은 장면(main의 `assets-src/room/room.blend`, 빛은 `light_window`와 `light_desk_lamp`)에서 구웠다 (2026-11-29, Claude Code + Blender MCP).
- 3cm 상자 468개를 격자로 놓았다: x -1.9부터 0.475m 간격 9개, z -2.2부터 0.45m 간격 13개, 높이 0.06 / 0.45 / 0.85 / 1.3m(게임 좌표).
- Blender 5.3 Cycles, Diffuse(Direct + Indirect, Color 끔), 256 샘플, 꼭짓점 색으로 구워 상자마다 여섯 면의 값을 평균했다. 방 조명과 같은 설정이라 방의 밝기와 맞는다.
- 값은 제곱근을 씌워 0~255로 적었다. 게임은 물건의 꼭짓점마다 둘레 여덟 상자의 값을 섞어 쓴다(`src/game/world/roomLight.ts`).
- 방 모델이나 조명을 바꾸면 다시 구워야 한다. `room.blend`는 고치지 않았다.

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
- 휴대폰 SNS(온스타)의 포트폴리오 글에는 같은 다섯 장을 정사각형(800x800)으로 다시 그린 `portfolio_*_square.svg`를 쓴다 (2026-11-30, Claude Code). 원래 그림을 자르지 않고 그대로 넣고, 위에 쪽 번호와 제목만 달았다. 원래 그림을 고치면 이것도 다시 만들어야 한다.

## 휴대폰 SNS(온스타)의 일상 글 사진 (`public/images/sns_daily_0*.webp`)

- 위키미디어 공용에 올라 있는 언스플래시 사진 일곱 장. 모두 CC0(저작권 없음, 상업 사용 가능, 출처 표시 의무 없음)이다 (2026-11-30, Claude Code가 골라 내려받음).
- 가운데를 정사각형으로 잘라 800x800 WebP(품질 82)로 바꿨다. 사람 얼굴, 가게 이름, 상표가 보이는 사진은 고르지 않았다.
  - `sns_daily_01.webp`: Emile-Victor Portenart, "Streets of Seoul" — https://commons.wikimedia.org/wiki/File:Streets_of_Seoul_(Unsplash).jpg
  - `sns_daily_02.webp`: Drew Coffman, 라테 아트 — https://commons.wikimedia.org/wiki/File:Two_Hands_Cafe_latte_art_(Unsplash).jpg
  - `sns_daily_03.webp`: Daniel Kim, "Namsan Park, Seoul" — https://commons.wikimedia.org/wiki/File:Namsan_Park,_Seoul,_South_Korea_(Unsplash).jpg
  - `sns_daily_04.webp`: Stephanie McCabe, "Coffee and coffee cake" — https://commons.wikimedia.org/wiki/File:Coffee_and_coffee_cake_(Unsplash).jpg
  - `sns_daily_05.webp`: Emre Gencer, "Pink flowers on branches" — https://commons.wikimedia.org/wiki/File:Pink_flowers_on_branches_(Unsplash).jpg
  - `sns_daily_06.webp`: Mukesh Jain, "Furry alley cat" — https://commons.wikimedia.org/wiki/File:Furry_alley_cat_(Unsplash).jpg
  - `sns_daily_07.webp`: MontyLov, "Pink sunset over a river town" — https://commons.wikimedia.org/wiki/File:Pink_sunset_over_a_river_town_(Unsplash).jpg

## 모레온 로고 (`public/images/logo_moraeon.svg`)

- 둥근 사각형 두 장이 겹친 모양을 SVG 코드로 직접 그림 (2026-11-27, Claude Code). 외부 자료를 쓰지 않았다.
