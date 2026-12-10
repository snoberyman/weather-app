// Catches a chart that fails to render, most likely because its lazily loaded
// chunk could not be fetched (a flaky connection, or a deploy that replaced
// the old chunk files). Without it the error would unmount the whole app; with
// it the chart's slot is simply left empty while the section heading, caption
// and the rest of the page stay. Error boundaries must be class components.
import { Component, type ReactNode } from 'react'

interface ChartBoundaryProps {
  children: ReactNode
}

export default class ChartBoundary extends Component<ChartBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}
