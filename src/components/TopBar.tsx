// The fixed top bar: app name, city search and unit toggle, set in the sky's
// ink colour straight on the scene (no card, no blur) so it feels part of the
// poster rather than chrome on top of it. Sits above every other layer.
import SearchBox from './SearchBox'
import UnitToggle from './UnitToggle'

const TopBar = () => (
  <header className="fixed inset-x-0 top-0 z-[20] flex items-start justify-between gap-3 px-4 py-3 font-['Archivo',sans-serif] text-[var(--ink)] sm:px-8">
    <span className="hidden pt-2 text-sm font-semibold tracking-wide sm:block">Living weather</span>
    <SearchBox />
    <UnitToggle />
  </header>
)

export default TopBar
