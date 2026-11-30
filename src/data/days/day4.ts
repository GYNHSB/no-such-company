// 4일차 추리. 대본 v1-3(docs/261126_대본_v1-2.md)의 4일차 장면 1~6을 옮겼다. 모양은 day1.ts와 같다.
// 증거 카드와 빈칸 문장의 id는 메모장 견본(notebookSample.ts)과 같다.
// 면접 녹화, SNS 게시물, 블라블라 글, 항의 문자의 id는 휴대폰 견본(phoneContent.ts)과 같다.
import { laptopSignal } from '@/engine/laptopSignal'
import { phoneSignal } from '@/engine/phoneSignal'
import { choiceSignal } from '@/engine/story'
import { SUSPICION } from '../rules'
import type { DayScript, Message } from '../types'
import { readFirst, readId } from './leadMessage'
import { GIVEN } from './given'

const LEAD = '김아영 팀장'

const fromLead = (id: string, time: string, body: string): Message => ({
  id,
  channel: 'messenger',
  from: LEAD,
  time,
  body,
})
const sms = (id: string, from: string, time: string, body: string): Message => ({
  id,
  channel: 'sms',
  from,
  time,
  body,
})

/** 휴대폰 견본의 이름 */
const RECORDING = 'interview_recording'
/** 내 SNS의 포트폴리오 글(phoneContent.ts의 SNS_POSTS). 대본 v1-2의 2년 전 손글씨 글을 바꿨다(#247) */
const SNS_POST = 'sns_portfolio'
const BLABLA_POSTS = ['blabla_daon', 'blabla_hanbit']
/** 면접 때 들은 칭찬. 블라블라에서 이 말을 검색한다 */
const PRAISE = '남들이 안 보는 걸 보시더라고요'
const COMPLAINTS = ['d4-sms-victim-1', 'd4-sms-victim-2', 'd4-sms-victim-3']

/** 이 날의 사건 이름 */
const E = {
  wake: 'd4_wake',
  morning: 'd4_morning',
  workDone: 'd4_work_done',
  voiceRequest: 'd4_voice_request',
  voiceAnswered: 'd4_voice_answered',
  blink: 'd4_blink',
  sns: 'd4_sns',
  blabla: 'd4_blabla',
  complaints: 'd4_complaints',
  complaints2: 'd4_complaints_2',
  complaints3: 'd4_complaints_3',
  complaintsRead: 'd4_complaints_read',
  videoRequest: 'd4_video_request',
  videoAnswered: 'd4_video_answered',
} as const

/** 선택지 이름. 고른 뒤의 사건이 가리킨다 */
const VOICE = ['d4_voice_yes', 'd4_voice_later', 'd4_voice_ask'] as const
const VIDEO = ['d4_video_yes', 'd4_video_later', 'd4_video_ask'] as const

export const day4: DayScript = {
  info: { day: 4, week: 6, weekday: '화', title: '추리' },

  evidence: [
    {
      id: 'same_blink',
      title: '똑같은 깜빡임',
      detail: '하나, 둘, 셋, 넷, 다섯. 깜빡. 또 다섯. 깜빡.',
    },
    {
      id: 'my_sns_post',
      title: '내 SNS 게시물',
      detail: '포트폴리오 3페이지가 제일 잘 됐다고 쓴 내 SNS 게시물.',
    },
    {
      id: 'blabla_posts',
      title: '블라블라 게시글',
      detail: '"남들이 안 보는 걸 보시더라고요." 다른 회사, 같은 칭찬.',
    },
    {
      id: 'complaint_texts',
      title: '항의 문자',
      detail: '"세움파트너스 대표 {name} 씨 맞죠? 제 돈 돌려주세요."',
    },
  ],

  sentences: [
    {
      id: 's4_praise',
      day: 4,
      text: '면접에서 칭찬받은 내용은 포트폴리오가 아니라 [0]에 있었다',
      answers: ['my_sns_post'],
    },
    {
      id: 's4_others',
      day: 4,
      text: '같은 칭찬을 들은 사람이 [0]에 여럿 있다',
      answers: ['blabla_posts'],
    },
  ],

  events: [
    // 장면 1. 아침
    {
      id: E.wake,
      trigger: { type: 'dayStart' },
      effects: [
        { type: 'goal', text: '출근 시간입니다. 노트북을 켜세요.' },
        { type: 'laptop', screen: 'work' },
      ],
    },
    ...readFirst({
      id: E.morning,
      trigger: { type: 'interact', objectId: 'interact_laptop', after: E.wake },
      hint: '책상으로 가서 노트북을 클릭해 보세요.',
      effects: [
        {
          type: 'message',
          message: fromLead(
            'm_d4_morning',
            '09:02',
            // [이름] 줄은 메신저가 읽기만 하는 자료 카드로 그린다. 날마다 나오던 고객 이름(황보미진)이 장면 5의 항의 문자로 이어진다
            '{name} 씨, 오늘 업무도 부탁해요. 요즘 믿고 맡길 수 있어서 좋아요 :)\n[고객 명단] 황보미진, 변하늘, 황보미진, 마동현, 황보미진',
          ),
        },
        {
          type: 'monologue',
          lines: ['믿고 맡길 수 있어서 좋단다.', '저 다정한 말투가 이제는 무섭다.'],
        },
        {
          type: 'goal',
          text: '팀장이 오늘 업무를 보냈습니다. 메신저에서 업무 자료를 눌러 확인하세요.',
        },
      ],
    }),
    {
      id: E.workDone,
      // shortcut: 업무 자리가 비어 있어서(대본 v1-3) 업무 자료 카드를 눌러 본 것으로 업무를 마친 것으로 친다(#241).
      // 업무 게임이 들어오면 그 게임이 끝났다는 신호로 바꾼다. 그 게임이 고객 이름 황보미진을 보여 줘야 한다.
      trigger: {
        type: 'interact',
        objectId: laptopSignal.task('m_d4_morning'),
        after: readId(E.morning),
      },
      hint: '노트북의 메신저에서 팀장이 보낸 고객 명단을 눌러 보세요.',
      effects: [{ type: 'suspicion', delta: SUSPICION.delta.taskDone }],
    },

    // 요청 2. 음성 녹음. 응하면 넘김 기록(목소리)이 남는다
    ...readFirst({
      id: E.voiceRequest,
      trigger: { type: 'afterEvent', eventId: E.workDone, delaySec: 8 },
      effects: [
        {
          type: 'message',
          message: fromLead(
            'm_d4_voice',
            '09:10',
            '아, 그리고 보안 정책이 강화돼서 음성 본인 확인이 추가됐어요. 화면에 뜨는 문장을 소리 내어 읽어서 녹음해 주세요 :)',
          ),
        },
        { type: 'monologue', lines: ['이번에는 목소리다.', '얼굴 다음은 목소리.'] },
        {
          type: 'choice',
          prompt: '음성을 녹음해 보낼까',
          choices: [
            {
              // shortcut: 음성 녹음 화면은 없다. 선택지만으로 넘긴 것으로 친다. 플레이어의 진짜 마이크는 쓰지 않는다
              id: VOICE[0],
              label: '녹음해서 보낸다',
              effects: [
                {
                  type: 'message',
                  message: fromLead('m_d4_voice_yes', '09:11', '잘 받았어요. 고마워요 :)'),
                },
                { type: 'flag', key: GIVEN.voice, value: true },
                { type: 'suspicion', delta: SUSPICION.delta.taskDone },
              ],
            },
            {
              id: VOICE[1],
              label: '"감기 기운이 있어서요. 나으면 바로 할게요."',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d4_voice_later',
                    '09:11',
                    '어머, 몸조리 잘하세요. 그래도 이번 주 안에는 꼭 부탁해요 :)',
                  ),
                },
                { type: 'suspicion', delta: SUSPICION.delta.taskPostponed },
              ],
            },
            {
              id: VOICE[2],
              label: '"녹음한 음성은 어디에 저장되나요?"',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d4_voice_ask',
                    '09:11',
                    '회사 보안 서버에요. 본인 확인에만 쓰니까 걱정 마세요 :)',
                  ),
                },
                { type: 'suspicion', delta: SUSPICION.delta.probeRight },
              ],
            },
          ],
        },
      ],
    }),
    {
      id: E.voiceAnswered,
      trigger: {
        type: 'interact',
        objectId: VOICE.map(choiceSignal),
        after: readId(E.voiceRequest),
      },
      hint: '팀장이 메신저를 보냈어요. 노트북 앞에 앉아 선택지 가운데 하나를 골라 답해 보세요.',
      effects: [{ type: 'goal', text: '웹캠이 보지 않는 곳에서 면접 녹화를 다시 보세요.' }],
    },

    // 장면 2. 면접 녹화 다시 보기
    {
      id: E.blink,
      trigger: {
        type: 'interact',
        objectId: phoneSignal.endVideo(RECORDING),
        after: E.voiceAnswered,
      },
      note: '면접관이 5초마다 똑같이 깜빡인다. 만든 영상이라는 단서',
      hint: '침대나 현관 쪽에서 휴대폰(Q) 사진 앱의 면접 녹화를 끝까지 재생해 보세요.',
      effects: [
        { type: 'evidence', cardId: 'same_blink' },
        {
          type: 'monologue',
          lines: ['그땐 긴장돼서 몰랐는데…', '다시 보니 너무 이상하다…'],
        },
        { type: 'goal', text: '칭찬받은 "포트폴리오 세 번째 장"을 직접 확인해 보세요.' },
      ],
    },

    // 장면 3. 내 SNS
    {
      id: E.sns,
      // 포트폴리오 글은 세 번째 장(3/5)부터 보인다. 어느 장을 보든 게시물을 본 것으로 친다.
      // 면접관의 칭찬은 누구에게나 하는 말이고, "세 번째 장"만 내가 SNS에 쓴 "3페이지" 자랑에서 가져왔다
      trigger: {
        type: 'interact',
        objectId: [0, 1, 2, 3, 4].map((index) => phoneSignal.seePhoto(SNS_POST, index)),
        after: E.blink,
      },
      hint: '휴대폰 SNS 앱에서 내가 포트폴리오를 올린 게시물을 찾아보세요.',
      effects: [
        { type: 'evidence', cardId: 'my_sns_post' },
        {
          type: 'monologue',
          lines: [
            '3페이지가 제일 잘 됐다고, 내가 SNS에 썼었다.',
            '면접관이 말한 세 번째 장은 여기서 나온 거다.',
            '내 포트폴리오를 본 게 아니었다.',
            '나를 뒤진 거다.',
          ],
        },
        { type: 'goal', text: '같은 칭찬을 들은 사람이 또 있는지 블라블라에서 찾아보세요.' },
      ],
    },

    // 장면 4. 블라블라
    {
      id: E.blabla,
      // 같은 칭찬이 나오는 글 두 개 가운데 하나가 검색 결과에 뜨거나(검색어는 무엇이든. 결과에 문장이 다 보인다), 그 글을 읽으면 넘어간다
      trigger: {
        type: 'interact',
        objectId: [
          phoneSignal.search('blabla', PRAISE),
          ...BLABLA_POSTS.map(phoneSignal.found),
          ...BLABLA_POSTS.map(phoneSignal.readPost),
        ],
        after: E.sns,
      },
      hint: `블라블라 앱에서 면접 때 들은 칭찬 "${PRAISE}"를 검색해 보세요.`,
      effects: [
        { type: 'evidence', cardId: 'blabla_posts' },
        {
          type: 'monologue',
          lines: [
            '모레온 게시판에는 글이 하나도 없다.',
            '"남들이 안 보는 걸 보시더라고요."',
            '토씨 하나 안 틀리고 같다.',
            '나만을 위한 회사가 아니었다.',
          ],
        },
      ],
    },

    // 장면 5. 항의 문자
    {
      id: E.complaints,
      trigger: { type: 'afterEvent', eventId: E.blabla, delaySec: 6 },
      effects: [
        {
          type: 'message',
          message: sms(
            COMPLAINTS[0],
            '황보미진',
            '15:11',
            '세움파트너스 대표 {name} 씨 맞죠? 원금 보장이라면서요. 제 돈 돌려주세요.',
          ),
        },
        { type: 'goal', text: '문자가 계속 도착하고 있습니다.' },
      ],
    },
    // 나머지 두 통은 3초 간격으로 따로 온다. 올 때마다 휴대폰이 울린다
    {
      id: E.complaints2,
      trigger: { type: 'afterEvent', eventId: E.complaints, delaySec: 5 },
      effects: [
        {
          type: 'message',
          message: sms(
            COMPLAINTS[1],
            '모르는 번호',
            '15:13',
            '대표가 직접 운용한다면서요. {name} 대표님, 전화 좀 받으세요.',
          ),
        },
      ],
    },
    {
      id: E.complaints3,
      trigger: { type: 'afterEvent', eventId: E.complaints2, delaySec: 5 },
      effects: [
        {
          type: 'message',
          message: sms(
            COMPLAINTS[2],
            '모르는 번호',
            '15:14',
            '매월 8% 확정 수익이라더니 출금이 안 됩니다. 신고합니다.',
          ),
        },
      ],
    },
    {
      id: E.complaintsRead,
      // 알림을 누르든 문자 앱에서 읽든, 한 통만 읽어도 넘어간다
      trigger: {
        type: 'interact',
        objectId: [
          ...COMPLAINTS.map(phoneSignal.read),
          ...COMPLAINTS.map(phoneSignal.notification),
        ],
        after: E.complaints,
      },
      hint: '휴대폰 문자 앱에서 방금 온 문자들을 읽어 보세요.',
      effects: [
        { type: 'evidence', cardId: 'complaint_texts' },
        {
          type: 'monologue',
          lines: [
            '황보미진. 업무 자료에 매일 있던 그 이름이다.',
            '원금 보장, 매월 8%.',
            '내 손을 거친 문장이다.',
            '이 사람들한테 나는 사기꾼이다.',
          ],
        },
      ],
    },

    // 장면 6. 다시 온 요구. 요청 3. 응하면 넘김 기록(얼굴 영상)이 남는다
    ...readFirst({
      id: E.videoRequest,
      // 선택지는 노트북 앞에 앉아 있을 때만 보인다(StoryLayer). 휴대폰을 보던 중이면 안내를 보고 노트북으로 간다
      trigger: { type: 'afterEvent', eventId: E.complaintsRead, delaySec: 8 },
      effects: [
        {
          type: 'message',
          message: fromLead(
            'm_d4_face_again',
            '16:30',
            '{name} 씨, 보안 정책이 바뀌어서 본인 확인 영상을 다시 찍어 주셔야 해요. 오늘 안에 부탁해요 :)',
          ),
        },
        {
          type: 'monologue',
          lines: ['또 영상을 달라고 한다.', '지난번 영상이 어디에 쓰였는지 이제 안다.'],
        },
        { type: 'goal', text: '팀장이 메신저를 보냈습니다. 노트북에서 답하세요.' },
        {
          type: 'choice',
          prompt: '영상을 다시 찍어 보낼까',
          choices: [
            {
              id: VIDEO[0],
              label: '찍어서 보낸다',
              effects: [
                {
                  type: 'message',
                  message: fromLead('m_d4_video_yes', '16:31', '확인했어요. 역시 {name} 씨 :)'),
                },
                { type: 'flag', key: GIVEN.video, value: true },
                { type: 'suspicion', delta: SUSPICION.delta.taskDone },
                {
                  type: 'monologue',
                  lines: ['보내 버렸다.', '이 얼굴이 또 어디에 쓰일지 알면서.'],
                },
              ],
            },
            {
              id: VIDEO[1],
              label: '"웹캠이 고장 난 것 같아요. 내일 보내 드릴게요."',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d4_video_later',
                    '16:31',
                    '웹캠이요? 아까 화면에는 잘 나오던데… 그럼 내일 아침에 제일 먼저 부탁해요.',
                  ),
                },
                { type: 'suspicion', delta: SUSPICION.delta.taskPostponed },
              ],
            },
            {
              id: VIDEO[2],
              label: '"지난번에 보낸 영상으로는 안 되나요?"',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d4_video_ask',
                    '16:31',
                    '정책이 바뀌어서 새로 찍은 것만 돼요. 금방이잖아요 :)',
                  ),
                },
                { type: 'suspicion', delta: SUSPICION.delta.probeRight },
              ],
            },
          ],
        },
      ],
    }),
    {
      id: E.videoAnswered,
      trigger: {
        type: 'interact',
        objectId: VIDEO.map(choiceSignal),
        after: readId(E.videoRequest),
      },
      hint: '팀장이 메신저를 보냈어요. 노트북 앞에 앉아 선택지 가운데 하나를 골라 답해 보세요.',
      effects: [
        // 그날의 마지막 업무를 마치면 밤이 된다(#228)
        { type: 'dateCard', text: '그날 밤' },
        { type: 'night', on: true },
        { type: 'monologue', lines: ['내일은 끝내야 한다. 눈이라도 붙이자.'] },
        // 빈칸 문장은 하루를 끝내는 조건이 아니다. 맞추지 못해도 침대에 누우면 다음 날로 간다.
        // 하루가 끝난 뒤 화면 위 안내는 storyStore의 goalOf가 정한다(침대 안내, 맞출 문장이 남았으면 그 안내도).
        // 그래서 아래 문구는 화면에 보이지 않고 엔진 보기 패널에만 보인다
        { type: 'goal', text: '4일차가 끝났습니다.' },
        { type: 'dayEnd' },
      ],
    },
  ],
}
