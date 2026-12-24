import { MAX_LABEL, SEED_MAX } from '../../core/circuit.ts'
import { DELAY_MAX, DELAY_MIN } from '../../core/expand.ts'
import type { CircuitNode } from '../../core/types.ts'
import type { EditorAction, EditorState } from '../logic/editor.ts'
import { nodeName } from '../logic/names.ts'
import { Icon } from './Icon.tsx'
import { CapButton } from './ToolBar.tsx'
import s from './panels.module.css'

function Stepper({ label, value, min, max, onChange }: {
  label: string; value: number; min: number; max: number; onChange(value: number): void
}) {
  return (
    <div className={s.stepper} role="group" aria-label={label}>
      <button aria-label={`${label} 줄이기`} disabled={value <= min} onClick={() => onChange(value - 1)}><Icon name="minus" /></button>
      <span className={s.stepValue}><b data-testid="step-value">{value}</b>{label}</span>
      <button aria-label={`${label} 늘리기`} disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" /></button>
    </div>
  )
}

function NameField({ node, onRename }: { node: CircuitNode; onRename(label: string): void }) {
  return (
    <input
      key={`${node.id}:${node.label}`}
      className={s.name}
      aria-label="장치 이름"
      defaultValue={node.label}
      maxLength={MAX_LABEL}
      onBlur={(e) => onRename(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
      }}
    />
  )
}

interface Props {
  editor: EditorState
  dispatch(action: EditorAction): void
  onCopy(): void
  /** 자유 편집기에서만: 입력에 신호를 넣는다 */
  onFire?(id: number): void
}

/** 고른 노드의 조작줄. 고정 장치에는 할 수 있는 것만 보인다. */
export function NodeBar({ editor, dispatch, onCopy, onFire }: Props) {
  const { circuit, selection, config, moving } = editor
  const nodes = circuit.nodes.filter((n) => selection.includes(n.id))
  if (nodes.length === 0) return null
  const one = nodes.length === 1 ? nodes[0] : null
  const loose = nodes.some((n) => !n.locked)
  const device = one && (one.kind === 'input' || one.kind === 'output' || one.kind === 'tonic')

  return (
    <div className={s.nodeBar} role="toolbar" aria-label="고른 부품" data-testid="node-bar">
      {(!one || one.locked) && (
        <span className={s.barName}>{one ? `${nodeName(one, config.titles)} (고정)` : `${nodes.length}개 고름`}</span>
      )}
      {one && onFire && one.kind === 'input' && (
        <CapButton icon="fire" label="발사" name="다음 틱에 발사" onClick={() => onFire(one.id)} />
      )}
      {one && device && !one.locked && (
        <NameField node={one} onRename={(label) => dispatch({ type: 'rename', id: one.id, label })} />
      )}
      {one && (one.kind === 'neuron' || one.kind === 'delay') && (
        <CapButton
          icon="loop" label="자기 고리"
          onClick={() => dispatch({ type: 'connect', src: one.id, srcPort: 'out', dst: one.id, dstPort: 'in' })}
        />
      )}
      {one?.kind === 'neuron' && config.parts.includes('seed') && (
        <Stepper
          label="씨앗" value={one.seed} min={0} max={SEED_MAX}
          onChange={(seed) => dispatch({ type: 'seed', id: one.id, seed })}
        />
      )}
      {one?.kind === 'delay' && (
        <Stepper
          label="길이" value={one.length ?? DELAY_MIN} min={DELAY_MIN} max={DELAY_MAX}
          onChange={(length) => dispatch({ type: 'length', id: one.id, length })}
        />
      )}
      {loose && (
        <>
          <CapButton icon="copy" label="복사" onClick={onCopy} />
          <CapButton icon="twin" label="복제" onClick={() => dispatch({ type: 'duplicate' })} />
          <CapButton icon="move" label="옮기기" pressed={moving} onClick={() => dispatch({ type: 'moving', on: !moving })} />
          <CapButton icon="erase" label="지우기" onClick={() => dispatch({ type: 'erase', nodes: selection, wires: [] })} />
        </>
      )}
      <button className={s.barClose} aria-label="고르기 풀기" onClick={() => dispatch({ type: 'select', ids: [] })}>
        <Icon name="close" size={18} />
      </button>
    </div>
  )
}
