// 2일차 흔적. 대본 v1-3(docs/261126_대본_v1-2.md)의 2일차 장면 1~5를 옮겼다. 모양은 day1.ts와 같다.
// 대본 v1-3에서 2일차 우편이 등기 우편에서 휴대폰 개통 안내로 바뀌었다. 그 증거 카드와 빈칸 문장의 id는 메모장 견본(notebookSample.ts)과 다르다.
// 은행 알림과 계좌의 id는 휴대폰 견본(src/ui/screens/phone/phoneContent.ts)과 같다.
import { laptopSignal } from '@/engine/laptopSignal'
import { mailSignal } from '@/engine/mail'
import { phoneSignal } from '@/engine/phoneSignal'
import { phoneUnlock } from '@/engine/phoneUnlock'
import { SUSPICION } from '../rules'
import type { DayScript, Message } from '../types'
import { readFirst, readId } from './leadMessage'

const LEAD = '김아영 팀장'
/** 개통 안내 우편의 메시지 id. 겉봉(src/data/mail.ts)과 서류를 펼친 신호가 이 이름으로 짝지어진다 */
const LINE_MAIL = 'd2-post-line'
const BANK = '하나로은행'

const bankNotice = (id: string, time: string, body: string): Message => ({
  id,
  channel: 'bank',
  from: BANK,
  time,
  body,
})

/** 이 날의 사건 이름. 사건끼리 서로 가리킬 때 오타가 타입 검사에 걸리게 한곳에 둔다 */
const E = {
  wake: 'd2_wake',
  post: 'd2_post',
  postRead: 'd2_post_read',
  work: 'd2_work',
  workDone: 'd2_work_done',
  accounts: 'd2_accounts',
  accountsRead: 'd2_accounts_read',
  night: 'd2_night',
  search: 'd2_search',
} as const

export const day2: DayScript = {
  info: { day: 2, week: 3, weekday: '수', title: '흔적' },

  evidence: [
    {
      id: 'line_opened_mail',
      title: '개통 안내 우편',
      detail: '{name} 님 명의로 휴대폰 회선이 새로 개통되었습니다.',
    },
    {
      id: 'checked_notice',
      title: '검수한 투자 안내문',
      detail: '"지금 가입하시면 대표가 직접 운용합니다."',
    },
    {
      id: 'account_alert',
      title: '계좌 개설 알림',
      detail: '내 명의의 입출금 계좌가 두 개 개설됐다.',
    },
  ],

  sentences: [
    {
      id: 's2_line',
      day: 2,
      text: '누가 내 이름으로 몰래 휴대폰을 만들어 계좌까지 열었다. 그 증거는 [0]이다',
      answers: ['line_opened_mail'],
    },
  ],

  events: [
    // 장면 1. 아침, 현관
    {
      id: E.wake,
      trigger: { type: 'dayStart' },
      effects: [
        {
          type: 'monologue',
          lines: ['출근 이틀 차.', '아침에 일어나는 게 싫지 않다.', '현관에 뭔가 떨어져 있다.'],
        },
        { type: 'goal', text: '현관의 우편물을 확인하세요.' },
        // 휴대폰에 블라블라 앱이 생긴다(#142의 지킬 것: 2일차 시작). 4일차 장면 4에서 쓴다
        { type: 'flag', key: phoneUnlock('blabla'), value: true },
        { type: 'laptop', screen: 'work' },
        // 우편(channel: post)이 도착해 있어야 현관 바닥에 우편물이 보인다
        {
          type: 'message',
          message: {
            id: LINE_MAIL,
            channel: 'post',
            from: 'DT 고객센터',
            time: '08:40',
            body: '신규 회선 개통 안내\n{name} 님 명의로 휴대폰 회선이 새로 개통되었습니다.\n본인이 신청하지 않았다면 고객센터로 연락해 주세요.',
          },
        },
      ],
    },

    // 장면 2. 개통 안내 우편. 집어 들면 겉봉이 보이고, 열어 보면 속 서류가 보인다
    {
      id: E.post,
      trigger: { type: 'interact', objectId: 'interact_mail', after: E.wake },
      hint: '현관문 앞 바닥에 떨어진 우편물에 커서를 올리고 클릭해 보세요.',
      effects: [{ type: 'monologue', lines: ['개통 안내? 내 앞으로?'] }],
    },
    {
      id: E.postRead,
      trigger: { type: 'interact', objectId: mailSignal.read(LINE_MAIL), after: E.post },
      hint: '우편물을 집어 들고 "열어 보기"를 눌러 속 서류를 확인해 보세요.',
      effects: [
        { type: 'evidence', cardId: 'line_opened_mail' },
        {
          type: 'monologue',
          lines: [
            '나는 휴대폰을 새로 만든 적이 없다.',
            '잘못 온 거겠지.',
            '…그런데 이름도 주소도 맞다.',
          ],
        },
        { type: 'goal', text: '출근 시간입니다. 노트북을 켜세요.' },
      ],
    },

    // 장면 3. 업무
    ...readFirst({
      id: E.work,
      trigger: { type: 'interact', objectId: 'interact_laptop', after: E.postRead },
      hint: '책상으로 가서 노트북을 클릭해 보세요.',
      effects: [
        {
          type: 'message',
          message: {
            id: 'm_d2_morning',
            channel: 'messenger',
            from: LEAD,
            time: '09:03',
            // [이름] 줄은 메신저가 자료 카드로 그린다. 업무 게임이 들어오기 전까지 읽기만 하는 자료다.
            // 혼잣말과 밤의 검색이 가리키는 회사 이름(세움파트너스)과 고객 이름(황보미진)을 여기서 본다
            body: '{name} 씨 좋은 아침이에요! 오늘 업무도 부탁해요 :)\n[투자 안내문] 세움파트너스 · "지금 가입하시면 대표가 직접 운용합니다."\n[고객 명단] 황보미진, 도경석, 황보미진, 변하늘',
          },
        },
        { type: 'monologue', lines: ['일단 일부터 하자.'] },
        {
          type: 'goal',
          text: '팀장이 오늘 업무를 보냈습니다. 메신저에서 업무 자료를 눌러 확인하세요.',
        },
      ],
    }),
    {
      id: E.workDone,
      // shortcut: 업무 자리가 비어 있어서(대본 v1-3) 업무 자료 카드를 눌러 본 것으로 업무를 마친 것으로 친다(#241).
      // 업무 게임이 들어오면 그 게임이 끝났다는 신호로 바꾼다.
      trigger: {
        type: 'interact',
        objectId: laptopSignal.task('m_d2_morning'),
        after: readId(E.work),
      },
      hint: '노트북의 메신저에서 팀장이 보낸 투자 안내문을 눌러 보세요.',
      effects: [
        // 자료를 열어 본 뒤에 자료에 대한 혼잣말이 나온다
        {
          type: 'monologue',
          lines: [
            '오늘도 투자 안내문이다.',
            '세움파트너스. 우리 회사 이름이 아닌데.',
            '황보미진. 지난번에도 본 이름인데.',
          ],
        },
        { type: 'evidence', cardId: 'checked_notice' },
        { type: 'suspicion', delta: SUSPICION.delta.taskDone },
      ],
    },

    // 장면 4. 모르는 계좌
    {
      id: E.accounts,
      trigger: { type: 'afterEvent', eventId: E.workDone, delaySec: 8 },
      effects: [
        {
          type: 'bankOpen',
          account: { id: 'opened-1', label: '입출금통장', number: '412-208-518327' },
          time: '11:27',
          notice: bankNotice(
            'd2-bank-open-1',
            '11:27',
            '{name} 님 명의의 입출금 계좌가 개설되었습니다. 본인이 아니면 고객센터로 연락해 주세요.',
          ),
        },
        {
          type: 'message',
          message: {
            id: 'd2-sms-cert',
            channel: 'sms',
            from: '본인인증',
            time: '11:27',
            body: '[본인인증] {name} 님의 본인 인증이 완료되었습니다.',
          },
        },
        {
          type: 'bankOpen',
          account: { id: 'opened-2', label: '입출금통장', number: '412-208-518401' },
          time: '11:31',
          notice: bankNotice(
            'd2-bank-open-2',
            '11:31',
            '{name} 님 명의의 입출금 계좌가 개설되었습니다.',
          ),
        },
        { type: 'goal', text: '휴대폰 알림이 도착했습니다. 휴대폰을 확인하세요.' },
      ],
    },
    {
      id: E.accountsRead,
      // 은행 알림이나 본인 인증 문자를 잠금 화면에서 누르든 앱에서 보든, 하나만 읽어도 넘어간다
      trigger: {
        type: 'interact',
        objectId: [
          phoneSignal.read('d2-bank-open-1'),
          phoneSignal.read('d2-bank-open-2'),
          phoneSignal.read('d2-sms-cert'),
          phoneSignal.notification('d2-bank-open-1'),
          phoneSignal.notification('d2-bank-open-2'),
          phoneSignal.notification('d2-sms-cert'),
          phoneSignal.seeAccount('opened-1'),
          phoneSignal.seeAccount('opened-2'),
        ],
        after: E.accounts,
      },
      hint: '휴대폰이 울렸어요. 휴대폰을 꺼내(Q) 알림을 눌러 보세요.',
      effects: [
        { type: 'evidence', cardId: 'account_alert' },
        {
          type: 'monologue',
          lines: [
            '계좌 개설? 나 은행 간 적 없는데.',
            '본인 인증 완료라니. 내가 뭘 인증했다고.',
            '…아침에 온 개통 안내.',
            '두 개째다.',
          ],
        },
        // 휴대폰을 내려놓으면 밤이 된다(#241)
        { type: 'goal', text: '알림을 확인했습니다. 휴대폰을 내려놓으세요.' },
      ],
    },

    // 장면 5. 밤, 검색
    {
      id: E.night,
      // 은행 알림을 읽고 휴대폰을 내려놓으면 밤이 된다(#241)
      trigger: { type: 'interact', objectId: phoneSignal.close(), after: E.accountsRead },
      hint: '휴대폰을 내려놓아 보세요(Esc).',
      effects: [
        { type: 'dateCard', text: '그날 밤' },
        { type: 'night', on: true },
        { type: 'laptop', screen: 'search' },
        {
          type: 'goal',
          text: "밤이 되었습니다. 안내문에 나온 '세움파트너스'를 노트북으로 검색해 보세요.",
        },
      ],
    },
    {
      id: E.search,
      trigger: {
        type: 'interact',
        // 띄어 쓰거나 "주식회사"를 붙여 검색해도 된다
        objectId: ['세움파트너스', '세움 파트너스', '주식회사 세움파트너스'].map(
          laptopSignal.search,
        ),
        after: E.night,
      },
      note: '이 검색을 3일차 아침에 팀장이 안다. 감시를 알아채는 계기',
      hint: "노트북 브라우저의 검색 탭에서 '세움파트너스'를 검색해 보세요.",
      effects: [
        { type: 'suspicion', delta: SUSPICION.delta.laptopSearch },
        {
          type: 'monologue',
          lines: [
            '세움파트너스.',
            '아무것도 안 나온다.',
            '내일 팀장님께 여쭤볼까.',
            '아니다. 괜히 이상한 사람 되지 말자.',
            '…머리가 복잡하다.',
            // 밤에 창문을 고르면 모기 잡기가 열린다(이스터에그). 하지 않아도 하루는 끝난다
            '창문이라도 열고 환기 한번 할까.',
          ],
        },
        // 빈칸 문장은 하루를 끝내는 조건이 아니다. 맞추지 못해도 침대에 누우면 다음 날로 간다.
        // 하루가 끝난 뒤 화면 위 안내는 storyStore의 goalOf가 정한다(침대 안내, 맞출 문장이 남았으면 그 안내도).
        // 그래서 아래 문구는 화면에 보이지 않고 엔진 보기 패널에만 보인다
        { type: 'goal', text: '2일차가 끝났습니다.' },
        { type: 'dayEnd' },
      ],
    },
  ],
}
