// 5일차 결단. 대본 v1-3(docs/261126_대본_v1-2.md)의 5일차를 옮겼다. 모양은 day1.ts와 같다.
// 아침에 두 갈래로 나뉜다. 3·4일차의 요청 세 가지에 모두 응했으면 등기 우편이 오고 그 자리에서 공범 엔딩이다.
// 하나라도 응하지 않았으면 출석 요구서 → 취임식 → (원격 초기화) → 마지막 증거 → 신고로 간다.
// 갈림은 사건의 조건(when)으로 적는다. 엔딩은 ending 효과로 가고, 엔딩을 적지 않으면 엔진이 기록을 보고 판정한다.
import { mailSignal } from '@/engine/mail'
import { phoneSignal } from '@/engine/phoneSignal'
import { phoneUnlock } from '@/engine/phoneUnlock'
import { ALL_SOLVED, LAST_SLEEP_SIGNAL, choiceSignal } from '@/engine/story'
import { PLUGS, PLUG_IDS, plugObject } from '../plugs'
import { SUSPICION } from '../rules'
import type { DayScript, Effect, GameEvent, Message } from '../types'
import { GIVEN, RECORD } from './given'

const LEAD = '김아영 팀장'
const ALL_GIVEN = Object.values(GIVEN)

const fromLead = (id: string, time: string, body: string): Message => ({
  id,
  channel: 'messenger',
  from: LEAD,
  time,
  body,
})

/** 신고처 전화가 연결됐다는 신호 */
const REPORT_CALLS = [phoneSignal.callConnected('112'), phoneSignal.callConnected('1332')]
const REPORT_HINT = '휴대폰(Q) 전화 앱에서 신고할 수 있어요. 번호는 112나 1332예요.'
/** 신고가 됐을 때 일어나는 일. 엔딩은 엔진이 기록으로 판정한다 */
const REPORT: Effect[] = [
  { type: 'flag', key: RECORD.reported, value: true },
  {
    type: 'monologue',
    lines: [
      '여보세요. 신고할 게 있습니다.',
      '제 이름으로 된 회사가 있는데, 저는 그 회사를 모릅니다.',
    ],
  },
  { type: 'ending' },
]

/** 이 날의 사건 이름 */
const E = {
  wakeGiven: 'd5_wake_given',
  registry: 'd5_registry',
  registryRead: 'd5_registry_read',
  wake: 'd5_wake',
  summons: 'd5_summons',
  summonsRead: 'd5_summons_read',
  invite: 'd5_invite',
  ceremony: 'd5_ceremony',
  signDeclined: 'd5_sign_declined',
  readRequest: 'd5_read_request',
  wipe: 'd5_wipe',
  noWipe: 'd5_no_wipe',
  wipeStopped: 'd5_wipe_stopped',
  wiped: 'd5_wiped',
  lastEvidence: 'd5_last_evidence',
  closing: 'd5_closing',
  report: 'd5_report',
  reportAnyway: 'd5_report_anyway',
  reportEarly: 'd5_report_early',
  noReport: 'd5_no_report',
} as const

/** 선택지 이름. 고른 뒤의 사건이 가리킨다 */
const SIGN = ['d5_sign_yes', 'd5_sign_later', 'd5_sign_why'] as const
const READ = ['d5_read_yes', 'd5_read_water', 'd5_read_mic'] as const

/** 이 날 안에서만 쓰는 기록의 이름 */
const NOTE = {
  /** 취임식이 끝났다. 마지막 증거를 찾을 차례다 */
  ceremonyOver: 'd5:ceremony_over',
  /** 공유기 전원을 뽑아 원격 초기화를 멈췄다 */
  wipeStopped: 'd5:wipe_stopped',
  /** 원격 초기화가 진행되는 중이다(시작됐고, 멈추지도 다 지워지지도 않았다). 이 동안에만 플러그를 뽑을 수 있다 */
  wiping: 'd5:wiping',
} as const

/** 우편 메시지의 이름. 겉봉(src/data/mail.ts)과 짝이다 */
const REGISTRY_MAIL = 'd5-post-registry'
const SUMMONS_MAIL = 'd5-post-summons'

/** 화면이 엔진에 보내는 신호 */
// 방의 멀티탭에서 공유기 플러그를 골랐다. 플러그는 여섯 개이고 선이 얽혀 있어 선을 따라가 찾아야 한다(src/data/plugs.ts)
const ROUTER = plugObject('router')
/** 공유기 것이 아닌 플러그 */
const WRONG_PLUGS = PLUG_IDS.filter((id) => id !== 'router')
const WIPE_HINT = 'Esc로 일어나 책상 옆 바닥의 멀티탭에서 공유기 선을 따라가 그 플러그를 뽑으세요!'
/** 원격 초기화가 다 지우기까지 걸리는 시간(초). 엔진이 잰다. 화면(LaptopDisplay)의 진행 막대도 이 시간으로 찬다 */
export const WIPE_SEC = 30

/** 취임식이 끝난 뒤 공통으로 이어지는 일: 휴대폰에 원격 관리 페이지가 생기고, 마지막 증거를 찾으라고 안내한다 */
const toLastEvidence: Effect[] = [
  { type: 'flag', key: NOTE.ceremonyOver, value: true },
  { type: 'flag', key: phoneUnlock('remote_admin'), value: true },
  { type: 'goal', text: '웹캠이 보지 않는 곳에서 휴대폰을 여세요.' },
]

export const day5: DayScript = {
  info: { day: 5, week: 8, weekday: '목', title: '결단' },

  evidence: [
    {
      id: 'summons',
      title: '출석 요구서',
      detail: '투자 사기 사건의 피의자로 내일 오후 2시까지 출석.',
    },
    {
      id: 'inauguration_mail',
      title: '취임식 초대 메일',
      detail: '보낸 주소가 팀장 주소가 아니다.',
    },
    {
      id: 'admin_account',
      title: '원격 관리 프로그램 관리자 계정',
      detail: '초대 메일을 보낸 그 주소다.',
    },
  ],

  sentences: [
    {
      id: 's5_same_person',
      day: 5,
      text: '모레온 팀장과 세움파트너스를 움직인 건 같은 사람이었다. 그 증거는 [0]이다',
      answers: ['admin_account'],
    },
  ],

  events: [
    // ── 갈래 가. 요청 세 가지에 모두 응했을 때: 취임식 없이 등기 우편이 온다 ──

    // 장면 1-가. 등기 우편
    {
      id: E.wakeGiven,
      trigger: { type: 'dayStart' },
      when: { hasAll: ALL_GIVEN },
      effects: [
        { type: 'goal', text: '현관에 우편물이 도착했습니다.' },
        { type: 'laptop', screen: 'work' },
        // 우편(channel: post)이 도착해 있어야 현관 바닥에 우편물이 보인다
        {
          type: 'message',
          message: {
            id: REGISTRY_MAIL,
            channel: 'post',
            from: '법인등기 안내',
            time: '08:30',
            body: '임원 변경 등기가 완료되었음을 알려 드립니다.\n상호: 주식회사 세움파트너스\n대표이사: {name}',
          },
        },
      ],
    },
    {
      id: E.registry,
      trigger: { type: 'interact', objectId: 'interact_mail', after: E.wakeGiven },
      hint: '현관문 앞 바닥의 우편물에 커서를 올리고 클릭해 보세요.',
      effects: [{ type: 'monologue', lines: ['등기 우편? 내 앞으로?'] }],
    },
    {
      id: E.registryRead,
      trigger: { type: 'interact', objectId: mailSignal.read(REGISTRY_MAIL), after: E.registry },
      note: '등기 우편은 이 갈래에서만 나온다. 승낙에 필요한 것을 다 넘겼으니 사기꾼이 바로 등기했다',
      hint: '우편물을 집어 들고 "열어 보기"를 눌러 속 서류를 확인해 보세요.',
      effects: [
        {
          type: 'monologue',
          lines: [
            '주식회사 세움파트너스. 대표이사 {name}.',
            '나는 취임식에 간 적도 없다.',
            '서명도, 목소리도, 얼굴도. 전부 내가 보냈다.',
            '이제 "몰랐다"는 말은 아무도 믿지 않는다.',
          ],
        },
        { type: 'ending', ending: 'accomplice' },
      ],
    },

    // ── 갈래 나. 요청에 하나라도 응하지 않았을 때: 취임식이 열린다 ──

    // 장면 1. 출석 요구서
    {
      id: E.wake,
      trigger: { type: 'dayStart' },
      when: { lacksAny: ALL_GIVEN },
      effects: [
        { type: 'goal', text: '현관에 우편물이 도착했습니다.' },
        { type: 'laptop', screen: 'work' },
        {
          type: 'message',
          message: {
            id: SUMMONS_MAIL,
            channel: 'post',
            from: '경찰서 수사과',
            time: '08:30',
            body: '출석 요구서\n{name} 님은 주식회사 세움파트너스 투자 사기 사건의 피의자로 내일 오후 2시까지 출석해 주시기 바랍니다.',
          },
        },
      ],
    },
    {
      id: E.summons,
      trigger: { type: 'interact', objectId: 'interact_mail', after: E.wake },
      hint: '현관문 앞 바닥의 우편물에 커서를 올리고 클릭해 보세요.',
      effects: [{ type: 'monologue', lines: ['또 우편물이다.'] }],
    },
    {
      id: E.summonsRead,
      trigger: { type: 'interact', objectId: mailSignal.read(SUMMONS_MAIL), after: E.summons },
      hint: '우편물을 집어 들고 "열어 보기"를 눌러 속 서류를 확인해 보세요.',
      effects: [
        { type: 'evidence', cardId: 'summons' },
        {
          type: 'monologue',
          lines: [
            '출석 요구서. 피의자 {name}.',
            '내 명의 계좌로 돈이 들어갔고, 안내문에는 내가 대표로 적혀 있다.',
            '내일 오후 두 시.',
          ],
        },
        { type: 'goal', text: '출근 시간입니다. 노트북을 켜세요.' },
      ],
    },

    // 장면 2. 취임식 초대
    {
      id: E.invite,
      trigger: { type: 'interact', objectId: 'interact_laptop', after: E.summonsRead },
      hint: '책상으로 가서 노트북을 클릭해 보세요.',
      effects: [
        {
          type: 'message',
          message: {
            id: 'm_d5_invite',
            channel: 'mail',
            from: '세움파트너스 운영지원',
            time: '09:10',
            body: '{name} 님, 그동안의 성과를 인정받아 대표이사로 모시게 되었습니다. 오전 10시, 화상으로 취임식을 진행합니다.',
          },
        },
        { type: 'evidence', cardId: 'inauguration_mail' },
        {
          type: 'monologue',
          lines: [
            '대표이사 취임식이란다.',
            '안내문에는 벌써 내가 대표로 적혀 있다.',
            '이제 서류로도 그렇게 만들려는 거다.',
            '보낸 주소가 팀장 주소가 아니다.',
            '서명하면 끝이다. 그 전에 맞춰야 한다.',
          ],
        },
        { type: 'goal', text: '오전 10시입니다. 노트북에서 취임식에 접속하세요.' },
      ],
    },

    // 장면 3. 화상 취임식
    {
      id: E.ceremony,
      // shortcut: 초대 메일의 접속 버튼이 아직 없어서, 초대 메일을 읽을 시간을 준 뒤 취임식이 시작된다
      trigger: { type: 'afterEvent', eventId: E.invite, delaySec: 12 },
      note: '세 번째 사인. 서명하면 그 자리에서 공범 엔딩이다',
      effects: [
        { type: 'laptop', screen: 'inauguration' },
        { type: 'webcam', on: true },
        {
          type: 'message',
          message: fromLead(
            'm_d5_sign',
            '10:01',
            '{name} 대표님, 축하드려요! 화면에 띄운 취임 승낙서랑 인감 위임장에 전자 서명 부탁드릴게요 :)',
          ),
        },
        { type: 'monologue', lines: ['웃자. 평소처럼.', '서명란에 내 이름이 미리 적혀 있다.'] },
        {
          type: 'choice',
          prompt: '취임 승낙서에 서명할까',
          choices: [
            {
              id: SIGN[0],
              label: '서명한다',
              effects: [
                { type: 'flag', key: RECORD.signed, value: true },
                {
                  type: 'monologue',
                  lines: ['해 버렸다.', '저쪽에서 누군가 웃는 소리가 들린 것 같다.'],
                },
                { type: 'ending', ending: 'accomplice' },
              ],
            },
            {
              id: SIGN[1],
              label: '"서류를 천천히 읽어 보고 서명할게요."',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d5_sign_later',
                    '10:02',
                    '네, 천천히 보세요. 형식적인 서류예요 :)',
                  ),
                },
                { type: 'suspicion', delta: SUSPICION.delta.taskPostponed },
              ],
            },
            {
              id: SIGN[2],
              label: '"제가 왜 대표가 되는 거죠?"',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d5_sign_why',
                    '10:02',
                    '형식적인 절차예요. {name} 씨를 그만큼 믿는다는 뜻이고요 :)',
                  ),
                },
                { type: 'suspicion', delta: SUSPICION.delta.probeWrong },
              ],
            },
          ],
        },
      ],
    },
    {
      id: E.signDeclined,
      trigger: {
        type: 'interact',
        objectId: [SIGN[1], SIGN[2]].map(choiceSignal),
        after: E.ceremony,
      },
      hint: '노트북 앞에 앉아 선택지 가운데 하나를 골라 팀장에게 답해 보세요.',
      effects: [],
    },
    {
      id: E.readRequest,
      trigger: { type: 'afterEvent', eventId: E.signDeclined, delaySec: 20 },
      effects: [
        {
          type: 'message',
          message: fromLead(
            'm_d5_read',
            '10:03',
            '그럼 먼저 카메라 보면서 승낙문을 소리 내어 읽어 주세요. 기록용이라서요. 저희 서로 믿어야죠.',
          ),
        },
        { type: 'monologue', lines: ['얼굴이랑 목소리를 또 가져가려는 거다.'] },
        {
          type: 'choice',
          prompt: '카메라를 보고 승낙문을 읽을까',
          choices: [
            {
              id: READ[0],
              label: '카메라를 보고 읽는다',
              effects: [
                { type: 'flag', key: RECORD.readOath, value: true },
                {
                  type: 'monologue',
                  lines: ['해 버렸다.', '저쪽에서 누군가 웃는 소리가 들린 것 같다.'],
                },
                { type: 'ending', ending: 'accomplice' },
              ],
            },
            {
              id: READ[1],
              label: '"목이 잠겨서요. 물 좀 가져올게요."',
              effects: [
                {
                  type: 'message',
                  message: fromLead('m_d5_read_water', '10:04', '네, 기다릴게요 :)'),
                },
                { type: 'suspicion', delta: SUSPICION.delta.taskPostponed },
              ],
            },
            {
              id: READ[2],
              label: '"마이크가 이상한 것 같아요. 잠시만요."',
              effects: [
                {
                  type: 'message',
                  message: fromLead('m_d5_read_mic', '10:04', '마이크요? 방금까지 잘 들렸는데요.'),
                },
                { type: 'suspicion', delta: SUSPICION.delta.excuseRepeated },
              ],
            },
          ],
        },
      ],
    },

    // 장면 4. 원격 초기화. 두 번째 선택 뒤 경계심이 70을 넘으면 시작된다
    {
      id: E.wipe,
      trigger: {
        type: 'interact',
        objectId: [READ[1], READ[2]].map(choiceSignal),
        after: E.readRequest,
      },
      when: { suspicionOver: SUSPICION.remoteWipeOnDay5 },
      hint: '노트북 앞에 앉아 선택지 가운데 하나를 골라 팀장에게 답해 보세요.',
      effects: [
        { type: 'flag', key: NOTE.wiping, value: true },
        { type: 'laptop', screen: 'wipe' },
        { type: 'goal', text: '노트북이 원격으로 지워지고 있습니다. 공유기 전원을 뽑으세요!' },
        { type: 'monologue', lines: ['화면이 지워지고 있다.', '증거가 저 안에 있는데.'] },
      ],
    },
    {
      id: E.noWipe,
      trigger: {
        type: 'interact',
        objectId: [READ[1], READ[2]].map(choiceSignal),
        after: E.readRequest,
      },
      when: { suspicionAtMost: SUSPICION.remoteWipeOnDay5 },
      hint: '노트북 앞에 앉아 선택지 가운데 하나를 골라 팀장에게 답해 보세요.',
      effects: [{ type: 'laptop', screen: 'work' }, ...toLastEvidence],
    },
    {
      id: E.wipeStopped,
      trigger: { type: 'interact', objectId: ROUTER, after: E.wipe },
      when: { lacksAny: [RECORD.wiped] },
      hint: WIPE_HINT,
      effects: [
        { type: 'flag', key: NOTE.wipeStopped, value: true },
        { type: 'flag', key: NOTE.wiping, value: false },
        { type: 'monologue', lines: ['…멈췄다.', '아직 남아 있다.'] },
        ...toLastEvidence,
      ],
    },
    {
      id: E.wiped,
      // 시간은 엔진이 잰다. 화면이 재면 공유기를 뽑으러 일어난 동안 화면과 함께 타이머가 사라진다
      trigger: { type: 'afterEvent', eventId: E.wipe, delaySec: WIPE_SEC },
      when: { lacksAny: [NOTE.wipeStopped] },
      effects: [
        { type: 'flag', key: RECORD.wiped, value: true },
        { type: 'flag', key: NOTE.wiping, value: false },
        { type: 'monologue', lines: ['다 지워졌다.', '휴대폰에 남은 것만이라도 지켜야 한다.'] },
        ...toLastEvidence,
      ],
    },
    // 다른 플러그를 뽑았다. 초기화는 멈추지 않고 시간만 간다. 혼잣말이 무슨 선이었는지 알려 준다
    ...WRONG_PLUGS.map((id): GameEvent => ({
      id: `d5_pull_${id}`,
      trigger: { type: 'interact', objectId: plugObject(id), after: E.wipe },
      when: { hasAll: [NOTE.wiping] },
      hint: WIPE_HINT,
      effects: [{ type: 'monologue', lines: [`아니다. 이건 ${PLUGS[id]} 선이다.`] }],
    })),

    // 장면 5. 마지막 증거
    {
      id: E.lastEvidence,
      trigger: { type: 'interact', objectId: phoneSignal.remoteAdmin() },
      when: { hasAll: [NOTE.ceremonyOver] },
      hint: '침대나 현관 쪽에서 휴대폰(Q) 브라우저를 열어 원격 관리 페이지의 관리자 계정을 확인해 보세요.',
      effects: [
        { type: 'evidence', cardId: 'admin_account' },
        {
          type: 'monologue',
          lines: [
            '관리자 계정…',
            '이 주소. 초대 메일을 보낸 그 주소다.',
            '팀장도, 세움파트너스도 같은 사람이다.',
          ],
        },
        { type: 'goal', text: '메모장에서 마지막 문장을 완성하세요.' },
      ],
    },

    // 장면 6. 신고. 선택지가 아니라 플레이어의 행동으로 갈린다
    {
      id: E.closing,
      trigger: { type: 'afterEvent', eventId: E.lastEvidence, delaySec: 15 },
      effects: [
        {
          type: 'monologue',
          lines: [
            '승낙서에는 서명하지 않았다.',
            '내일 오후 두 시면 나는 피의자로 경찰서에 앉아 있다.',
            '그 전에 해야 한다.',
          ],
        },
        {
          type: 'goal',
          text: '5일차가 끝나 갑니다. 휴대폰 전화 앱으로 신고하거나, 침대에 누워 하루를 마치세요.',
        },
        { type: 'dayEnd' },
      ],
    },
    // 출석 요구서를 본 뒤라면 언제든 신고할 수 있다. 문장이 남았으면 처음 한 번은 끊고, 그래도 다시 걸면 신고가 된다(서류 위의 주범).
    // 한 번의 전화로 아래 사건이 차례로 걸리므로 순서를 바꾸지 않는다: 다시 건 신고(reportAnyway)가 끊는 사건(reportEarly)보다 앞에 있어야 한다
    {
      id: E.report,
      trigger: { type: 'interact', objectId: REPORT_CALLS, after: E.summonsRead },
      when: { hasAll: [ALL_SOLVED] },
      hint: REPORT_HINT,
      effects: REPORT,
    },
    {
      id: E.reportAnyway,
      trigger: { type: 'interact', objectId: REPORT_CALLS, after: E.reportEarly },
      hint: REPORT_HINT,
      effects: REPORT,
    },
    {
      id: E.reportEarly,
      trigger: { type: 'interact', objectId: REPORT_CALLS, after: E.summonsRead },
      when: { lacksAny: [ALL_SOLVED] },
      hint: REPORT_HINT,
      effects: [
        {
          type: 'monologue',
          lines: [
            '…끊어 버렸다.',
            '지금 걸면 내밀 수 있는 게 내 이름이 찍힌 서류뿐이다.',
            '메모장의 문장을 다 맞추고 나서 걸자.',
            '그래도 걸겠다면, 다시 걸면 된다.',
          ],
        },
      ],
    },
    {
      id: E.noReport,
      trigger: { type: 'interact', objectId: LAST_SLEEP_SIGNAL, after: E.closing },
      effects: [
        {
          type: 'monologue',
          lines: ['내일 경찰서에 가서 설명하면 된다.', '설명하면 알아주겠지.', '…알아주겠지.'],
        },
        { type: 'ending' },
      ],
    },
  ],
}
