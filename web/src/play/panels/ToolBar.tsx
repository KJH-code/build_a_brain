import type { ReactNode } from 'react'
import type { EditorState, Tool } from '../logic/editor.ts'
import { Icon, type IconName } from './Icon.tsx'
import s from './panels.module.css'

const TOOL_NAME: Record<Tool, string> = {
  select: '고르기', neuron: '뉴런', seed: '씨앗', delay: '지연선', memory: '기억', input: '입력', output: '출력',
  tonic: '상시', erase: '지우기',
}

interface Props {
  editor: EditorState
  canPaste: boolean
  onTool(tool: Tool): void
  onUndo(): void
  onRedo(): void
  onPaste(): void
  onReset(): void
  /** 줄 끝에 놓을 것 (해보기 버튼) */
  children?: ReactNode
}

export function CapButton({ icon, label, onClick, disabled, pressed, name }: {
  icon: IconName; label: string; onClick(): void; disabled?: boolean; pressed?: boolean; name?: string
}) {
  return (
    <button className={s.cap} onClick={onClick} disabled={disabled} aria-pressed={pressed} aria-label={name}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  )
}

export function ToolBar({ editor, canPaste, onTool, onUndo, onRedo, onPaste, onReset, children }: Props) {
  const tools: Tool[] = ['select', ...editor.config.parts, 'erase']
  return (
    <div className={s.tools}>
      <div className={s.toolset} role="group" aria-label="도구">
        {tools.map((tool) => (
          <button
            key={tool} className={s.cap} data-tool={tool} aria-pressed={editor.tool === tool} onClick={() => onTool(tool)}
          >
            <Icon name={tool} />
            <span>{TOOL_NAME[tool]}</span>
          </button>
        ))}
      </div>
      <div className={s.actions} role="group" aria-label="편집">
        <CapButton icon="undo" label="취소" name="실행 취소" onClick={onUndo} disabled={editor.past.length === 0} />
        <CapButton icon="redo" label="다시" name="다시 실행" onClick={onRedo} disabled={editor.future.length === 0} />
        <CapButton icon="paste" label="붙이기" name="붙여넣기" onClick={onPaste} disabled={!canPaste} />
        <CapButton icon="reset" label="처음부터" onClick={onReset} />
        {children}
      </div>
    </div>
  )
}
