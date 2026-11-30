/**
 * 노트북 브라우저에서 한 일의 신호 이름. 대본에서는 interact 트리거의 objectId로 쓴다.
 *
 *   trigger: { type: 'interact', objectId: laptopSignal.tab('mail'), after: 'd1_jobsite' }
 */
export const laptopSignal = {
  /**
   * 플레이어가 그 사이트의 탭을 앞으로 가져왔다. 탭을 눌렀든, 앞에 있던 다른 탭을 닫아서 드러났든,
   * 새 탭의 즐겨찾기로 열었든 같은 신호다. 대본이 띄운 것은 이 신호를 내지 않는다.
   */
  tab: (site: string) => `laptop_tab:${site}`,
  /** 플레이어가 받은편지함의 목록에서 그 메일을 열었다. 메일을 읽고 나서 나올 혼잣말에 쓴다 */
  mail: (mailId: string) => `laptop_mail:${mailId}`,
  /** 플레이어가 그 사이트의 메뉴에서 그 페이지를 눌렀다(예: 취업 사이트의 지원 현황은 page('jobsite', 'status')) */
  page: (site: string, page: string) => `laptop_page:${site}/${page}`,
  /** 플레이어가 모레온 워크의 메신저에서 그 메시지에 붙은 업무 자료 카드를 눌렀다. 자료를 보고 나서 나올 혼잣말에 쓴다 */
  task: (messageId: string) => `laptop_task:${messageId}`,
  /** 플레이어가 모레온 워크의 사이드바에서 그 항목(채널, 팀장 DM, 메일함. workNav.ts의 id)을 열었다(예: workItem('dm_kim')) */
  workItem: (itemId: string) => `laptop_work:${itemId}`,
  /** 플레이어가 노트북에서 눈을 뗐다(Esc를 누르거나 화면 밖을 눌러 노트북 보기를 닫았다) */
  leave: () => 'laptop_leave',
  /** 플레이어가 노트북의 검색 사이트에서 그 말로 검색했다. 앞뒤 빈칸은 떼고 사이의 빈칸은 하나로 줄여서 견준다 */
  search: (query: string) => `laptop_search:${query.trim().replace(/\s+/g, ' ')}`,
}

/**
 * 검색 한 번이 내는 신호 전부. 검색어 그대로에 더해, 빈칸을 뺀 것과 낱말 하나하나로도 낸다.
 * 그래서 대본이 '세움파트너스'를 기다리면 '세움 파트너스', '세움파트너스 사기', '(주)세움파트너스'로 검색해도 넘어간다
 */
export function laptopSearchSignals(query: string): string[] {
  const words = query.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return [...new Set([query, words.join(''), ...words].map(laptopSignal.search))]
}
