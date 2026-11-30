import { useEffect, useState } from 'react'

/** 글자를 치는 입력칸의 type. 단추, 체크 상자처럼 글자가 들어가지 않는 입력은 빼고 본다 */
const TEXT_TYPES = new Set(['text', 'search', 'email', 'password', 'tel', 'url', 'number'])

/**
 * 글자를 치는 칸(검색창, 메신저 입력칸 등)인지. 이런 칸에 커서가 있을 때 누른 키는 글자로 들어가야 해서,
 * 휴대폰 꺼내기 같은 단축키로 쓰지 않는다
 */
export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true
  return target instanceof HTMLInputElement && TEXT_TYPES.has(target.type)
}

/** 지금 글자를 치는 칸에 커서가 있는지. 커서가 들어가고 나갈 때마다 다시 본다 */
export function useTextEntryFocused(): boolean {
  const [typing, setTyping] = useState(() =>
    typeof document === 'undefined' ? false : isTextEntry(document.activeElement),
  )
  useEffect(() => {
    // focusout 때는 아직 커서가 옮겨 가기 전이라, 옮겨 간 곳(relatedTarget)으로 본다
    const into = (e: FocusEvent) => setTyping(isTextEntry(e.target))
    const out = (e: FocusEvent) => setTyping(isTextEntry(e.relatedTarget))
    document.addEventListener('focusin', into)
    document.addEventListener('focusout', out)
    return () => {
      document.removeEventListener('focusin', into)
      document.removeEventListener('focusout', out)
    }
  }, [])
  return typing
}
