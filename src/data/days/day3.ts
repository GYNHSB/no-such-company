// 3일차 감시. 대본 v1-3(docs/261126_대본_v1-2.md)의 3일차 장면 1~4를 옮겼다. 모양은 day1.ts와 같다.
// 증거 카드의 id는 메모장 견본(notebookSample.ts)과 같고, 은행 알림의 id는 휴대폰 견본(phoneContent.ts)과 같다.
// 선택지를 고른 뒤에 이어지는 사건은 choiceSignal(선택지 id)을 기다린다.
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

/** 이 날의 사건 이름 */
const E = {
  wake: 'd3_wake',
  remark: 'd3_remark',
  remarkRead: 'd3_remark_read',
  resolve: 'd3_resolve',
  work: 'd3_work',
  workDone: 'd3_work_done',
  signRequest: 'd3_sign_request',
  signAnswered: 'd3_sign_answered',
  bankSeen: 'd3_bank_seen',
} as const

/** 선택지 이름. 고른 뒤의 사건이 가리킨다 */
const ANSWER = ['d3_answer_work', 'd3_answer_nothing', 'd3_answer_ask'] as const
const SIGN = ['d3_sign_yes', 'd3_sign_later', 'd3_sign_ask'] as const

export const day3: DayScript = {
  info: { day: 3, week: 4, weekday: '금', title: '감시' },

  evidence: [
    {
      id: 'leader_remark',
      title: '팀장의 한마디',
      detail: '"어젯밤에 \'세움파트너스\' 검색하셨던데, 무슨 일 있어요?"',
    },
    {
      id: 'webcam_light',
      title: '웹캠 불빛',
      detail: '켠 적 없는 웹캠에 불이 들어와 있다.',
    },
    {
      id: 'my_name_in_notice',
      title: '안내문 속 내 이름',
      detail: '"문의: 세움파트너스 대표이사 {name}"',
    },
  ],

  sentences: [], // 3일차에는 빈칸 문장 없음

  events: [
    // 장면 1. 팀장의 한마디
    {
      id: E.wake,
      trigger: { type: 'dayStart' },
      effects: [
        { type: 'goal', text: '출근 시간입니다. 노트북을 켜세요.' },
        { type: 'laptop', screen: 'work' },
      ],
    },
    {
      id: E.remark,
      trigger: { type: 'interact', objectId: 'interact_laptop', after: E.wake },
      note: '2일차 밤의 검색을 팀장이 안다. 감시를 알아채는 장면. 이날부터 웹캠이 켜져 있다',
      hint: '책상으로 가서 노트북을 클릭해 보세요.',
      effects: [
        { type: 'webcam', on: true },
        {
          type: 'message',
          message: fromLead(
            'm_d3_search',
            '09:01',
            "{name} 씨, 어젯밤에 '세움파트너스' 검색하셨던데, 무슨 일 있어요?",
          ),
        },
        { type: 'goal', text: '팀장에게서 메시지가 왔습니다. 메신저에서 확인하세요.' },
      ],
    },
    {
      // 팀장 DM을 눌러 메시지를 읽은 뒤에 혼잣말과 답하기 선택지가 나온다(#237)
      id: E.remarkRead,
      trigger: {
        type: 'interact',
        objectId: laptopSignal.workItem('dm_kim'),
        after: E.remark,
      },
      hint: "노트북 메신저 왼쪽 목록에서 '김아영 팀장'을 눌러 메시지를 읽어 보세요.",
      effects: [
        { type: 'evidence', cardId: 'leader_remark' },
        { type: 'evidence', cardId: 'webcam_light' },
        {
          type: 'monologue',
          lines: [
            '…어젯밤 검색을 어떻게 알지?',
            '나 혼자 있었는데.',
            '웹캠에 불이 들어와 있다.',
            '나는 켠 적이 없다.',
          ],
        },
        { type: 'goal', text: '팀장에게 답하세요.' },
        {
          type: 'choice',
          prompt: '팀장에게 뭐라고 답할까',
          choices: [
            {
              id: ANSWER[0],
              label: '"업무 자료에 나온 회사라 궁금해서요."',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d3_answer_work',
                    '09:02',
                    '아, 그랬구나 :) 궁금한 건 저한테 먼저 물어봐요. 그게 더 빨라요.',
                  ),
                },
              ],
            },
            {
              id: ANSWER[1],
              label: '"아무것도 아니에요. 오늘 업무 바로 시작할게요!"',
              effects: [
                {
                  type: 'message',
                  message: fromLead('m_d3_answer_nothing', '09:02', '네네, 오늘도 잘 부탁해요 :)'),
                },
                { type: 'suspicion', delta: SUSPICION.delta.agree },
              ],
            },
            {
              id: ANSWER[2],
              label: '"제 명의로 모르는 계좌가 만들어졌던데요. 팀장님은 아세요?"',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d3_answer_ask',
                    '09:02',
                    '계좌요? 글쎄요, 저는 잘 모르겠네요. 일단 오늘 업무부터 할까요?',
                  ),
                },
                { type: 'suspicion', delta: SUSPICION.delta.probeWrong },
              ],
            },
          ],
        },
      ],
    },

    // 장면 2. 결심
    {
      id: E.resolve,
      trigger: { type: 'interact', objectId: ANSWER.map(choiceSignal), after: E.remarkRead },
      hint: '노트북 앞에 앉아 선택지 가운데 하나를 골라 팀장에게 답해 보세요.',
      effects: [
        {
          type: 'monologue',
          lines: [
            '내 노트북이 나를 보고 있었다.',
            '언제부터지.',
            '…내 손으로 설치한 그날부터다.',
            '지우면 바로 들킨다.',
            '여기서 그만두면 내 이름으로 된 계좌와 회선만 남는다.',
            '티 내지 말자. 평소처럼.',
          ],
        },
        { type: 'goal', text: '이제부터 조사는 휴대폰으로, 웹캠이 보지 않는 곳에서 하세요.' },
      ],
    },

    // 장면 3. 일하는 척
    ...readFirst({
      id: E.work,
      trigger: { type: 'afterEvent', eventId: E.resolve, delaySec: 10 },
      effects: [
        {
          type: 'message',
          // [이름] 줄은 메신저가 읽기만 하는 자료 카드로 그린다. 안내문에 내 이름이 대표로 적혀 있는 것을 여기서 본다
          message: fromLead(
            'm_d3_work',
            '09:20',
            '오늘 업무도 부탁해요 :)\n[투자 안내문] "… 문의: 세움파트너스 대표이사 {name}"\n[고객 명단] 황보미진, 마동현, 황보미진, 도경석',
          ),
        },
        { type: 'monologue', lines: ['평소처럼. 평소처럼 일하는 거다.'] },
        {
          type: 'goal',
          text: '팀장이 오늘 업무를 보냈습니다. 메신저에서 업무 자료를 눌러 확인하세요.',
        },
      ],
    }),
    {
      id: E.workDone,
      // shortcut: 업무 자리가 비어 있어서(대본 v1-3) 업무 자료 카드를 눌러 본 것으로 업무를 마친 것으로 친다.
      // 업무 게임이 들어오면 그 게임이 끝났다는 신호로 바꾼다. 그 게임이 "문의: 세움파트너스 대표이사 ○○"을 보여 줘야 한다.
      trigger: {
        type: 'interact',
        objectId: laptopSignal.task('m_d3_work'),
        after: readId(E.work),
      },
      hint: '노트북의 메신저에서 팀장이 보낸 투자 안내문을 눌러 보세요.',
      effects: [
        { type: 'evidence', cardId: 'my_name_in_notice' },
        { type: 'suspicion', delta: SUSPICION.delta.taskDone },
        {
          type: 'monologue',
          lines: [
            '대표이사 {name}.',
            '업무 자료에 내 이름이 적혀 있다.',
            '나는 대표가 된 적이 없는데.',
          ],
        },
      ],
    },

    // 요청 1. 전자 서명 등록. 응하면 넘김 기록(서명)이 남는다
    ...readFirst({
      id: E.signRequest,
      trigger: { type: 'afterEvent', eventId: E.workDone, delaySec: 8 },
      note: '두 번째 사인. 근로 계약서의 서명과 달리, 어떤 서류에든 찍을 수 있는 서명을 통째로 넘기는 것이다',
      effects: [
        {
          type: 'message',
          message: fromLead(
            'm_d3_sign',
            '09:40',
            '{name} 씨, 급여 이체랑 보험 서류 처리하려면 전자 서명 등록이 필요해요. 서류마다 사인받기 번거로워서요. 서명 칸에 사인해 주세요 :)',
          ),
        },
        {
          type: 'monologue',
          lines: [
            '계약서에는 이미 서명했는데, 이번에는 서명을 등록하라고 한다.',
            '등록하면 내 서명을 저쪽에서 마음대로 찍을 수 있다.',
            '어제까지였다면 바로 했을 거다.',
          ],
        },
        {
          type: 'choice',
          prompt: '전자 서명을 등록할까',
          choices: [
            {
              // shortcut: 대본은 응하면 서명 칸이 뜬다고 했지만, 지금은 선택지만으로 넘긴 것으로 친다. 서명 칸은 근로 계약서 화면을 다시 쓰면 된다
              id: SIGN[0],
              label: '서명해서 보낸다',
              effects: [
                {
                  type: 'message',
                  message: fromLead('m_d3_sign_yes', '09:41', '확인했어요. 고마워요 :)'),
                },
                { type: 'flag', key: GIVEN.signature, value: true },
                { type: 'suspicion', delta: SUSPICION.delta.taskDone },
              ],
            },
            {
              id: SIGN[1],
              label: '"급한 업무부터 끝내고 이따 할게요."',
              effects: [
                {
                  type: 'message',
                  message: fromLead('m_d3_sign_later', '09:41', '네, 오늘 안에만 부탁해요 :)'),
                },
                { type: 'suspicion', delta: SUSPICION.delta.taskPostponed },
              ],
            },
            {
              id: SIGN[2],
              label: '"어디에 쓰이는 서명인가요?"',
              effects: [
                {
                  type: 'message',
                  message: fromLead(
                    'm_d3_sign_ask',
                    '09:41',
                    '급여랑 보험 서류에만 써요. 다들 하는 거라 걱정 안 하셔도 돼요 :)',
                  ),
                },
                { type: 'suspicion', delta: SUSPICION.delta.probeRight },
              ],
            },
          ],
        },
      ],
    }),

    // 장면 4. 휴대폰으로 확인
    {
      id: E.signAnswered,
      trigger: { type: 'interact', objectId: SIGN.map(choiceSignal), after: readId(E.signRequest) },
      hint: '팀장이 메신저를 보냈어요. 노트북 앞에 앉아 선택지 가운데 하나를 골라 답해 보세요.',
      effects: [
        {
          type: 'message',
          message: {
            id: 'd3-bank-count',
            channel: 'bank',
            from: '하나로은행',
            // 서명 요청에 답하면 밤이 되고, 그 밤에 온다
            time: '21:40',
            body: '{name} 님 명의 계좌 3개.',
          },
        },
        { type: 'goal', text: '침대 쪽이나 현관 쪽으로 가서 휴대폰을 확인하세요.' },
        // 그날의 마지막 업무를 마치면 밤이 된다(#228)
        { type: 'dateCard', text: '그날 밤' },
        { type: 'night', on: true },
      ],
    },
    {
      id: E.bankSeen,
      // 알림을 누르든 은행 앱에서 계좌를 보든 넘어간다
      trigger: {
        type: 'interact',
        objectId: [
          phoneSignal.read('d3-bank-count'),
          phoneSignal.notification('d3-bank-count'),
          phoneSignal.seeAccount('opened-1'),
          phoneSignal.seeAccount('opened-2'),
        ],
        after: E.signAnswered,
      },
      hint: '노트북에서 일어나(Esc) 침대나 현관 쪽으로 간 뒤, 휴대폰(Q)의 은행 앱을 열어 보세요.',
      effects: [
        {
          type: 'monologue',
          lines: [
            '계좌가 세 개다.',
            '내가 만든 건 하나뿐인데.',
            '증거를 모아야 한다. 들키기 전에.',
            '오늘 밤은 잠이 안 올 것 같다.',
          ],
        },
        { type: 'goal', text: '3일차가 끝났습니다.' },
        { type: 'dayEnd' },
      ],
    },
  ],
}
