// The fixed top bar: app name, city search and unit toggle, set in the sky's
// ink colour straight on the scene (no card, no blur) so it feels part of the
// poster rather than chrome on top of it. Sits above every other layer.
// Once the page scrolls down to the details, the bar takes on the details
// surface, so their text never runs underneath the bar's text.
import { useSyncExternalStore } from 'react'
import SearchBox from './SearchBox'
import UnitToggle from './UnitToggle'

// The details start one screen down (the hero fills the first screen); the
// bar switches a little before they reach it.
const BAR_CLEARANCE = 96

function subscribe(cb: () => void) {
  window.addEventListener('scroll', cb, { passive: true })
  window.addEventListener('resize', cb)
  return () => {
    window.removeEventListener('scroll', cb)
    window.removeEventListener('resize', cb)
  }
}

const overDetails = () => window.scrollY > window.innerHeight - BAR_CLEARANCE

const TopBar = () => {
  const solid = useSyncExternalStore(subscribe, overDetails)
  return (
    <header
      className={`fixed inset-x-0 top-0 z-[20] flex items-start justify-between gap-3 px-4 py-3 font-['Archivo',sans-serif] text-[var(--ink)] sm:px-8 ${
        solid ? 'border-b border-[var(--rule)] bg-[var(--surface)]' : ''
      }`}
    >
      <span className="hidden pt-2 text-sm font-semibold tracking-wide sm:block">Living weather</span>
      <SearchBox />
      <UnitToggle />
    </header>
  )
}

export default TopBar
