// shortcut: 상자는 kit WorkComposer의 스타일을 빌려 쓴다(WorkProofread와 같은 방식). kit에 입력창 틀 부품이 생기면 그것으로 바꾼다.
import { WorkButton } from '@/ui/kit/work/WorkButton'
import kit from '@/ui/kit/work/WorkComposer.module.css'
import { Icon } from '@/ui/screens/laptop/icons'
import type { MessageTask } from './messageTasks'
import styles from './WorkProofread.module.css'

interface Props {
  task: MessageTask
  /** 닫기(`btn_work_task_close`)를 눌렀을 때 */
  onClose: () => void
}

/**
 * 업무 자료를 크게 보는 화면(#242). 메신저의 입력창 자리에 놓는다.
 * 따로 할 일이 없는 자료(투자 안내문)나 마친 검수를 누르면 연다. 눌러도 아무 반응이 없는 카드가 없게 한다.
 */
export function WorkTaskView({ task, onClose }: Props) {
  return (
    <section className={`${kit.root} ${styles.root}`} aria-label={task.label}>
      <header className={styles.title}>
        <Icon name="doc" size={16} />
        {task.label}
      </header>
      <p className={styles.sentence}>{task.content}</p>
      <div className={styles.footer}>
        <p className={styles.guide}>읽기만 하는 자료예요.</p>
        <WorkButton id="btn_work_task_close" onClick={onClose}>
          닫기
        </WorkButton>
      </div>
    </section>
  )
}
