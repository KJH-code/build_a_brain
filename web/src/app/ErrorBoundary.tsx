import { Component, type ReactNode } from 'react'
import { Notice } from './Notice.tsx'
import { mapPath } from './router.ts'

/** 예상치 못한 오류. 저장된 진행은 건드리지 않는다. 주소를 key 로 주면 다른 화면으로 가면서 풀린다. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Notice
        title="화면을 그리다 오류가 났어요"
        actions={
          <>
            {/* 이미 지도 주소일 수도 있으므로 주소와 별개로 다시 그린다 */}
            <a className="app-button" href={`#${mapPath}`} onClick={() => this.setState({ failed: false })}>지도로 가기</a>
            <button className="app-link" onClick={() => window.location.reload()}>새로고침</button>
          </>
        }
      >
        <p>저장된 진행은 지우지 않았어요. 지도로 돌아가거나 새로고침하세요.</p>
      </Notice>
    )
  }
}
