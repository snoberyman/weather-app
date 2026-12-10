// City search: an ARIA 1.2 combobox with a listbox of suggestions, plus the
// loading indicator and error message for the weather request. Focus stays in
// the input the whole time; the highlighted option is announced through
// aria-activedescendant instead of moving focus into the list.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useAppDispatch, useAppSelector } from '../app/store'
import { loadWeather } from '../app/weatherSlice'
import { searchCities, type CitySuggestion } from '../services/weatherService'
import { useDebouncedValue } from '../hooks/useDebouncedValue'

const MIN_CHARS = 2
const DEBOUNCE_MS = 250

const label = (c: CitySuggestion) => [c.name, c.region, c.country].filter(Boolean).join(', ')

const SearchBox = () => {
  const dispatch = useAppDispatch()
  const { status, error, lastQuery } = useAppSelector((s) => s.weather)
  const [text, setText] = useState('')
  const [suggestions, setSuggestions] = useState<CitySuggestion[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const listId = useId()
  // Set when a pick fills the input, so the new text does not trigger a search.
  const skipSearch = useRef(false)
  // The suggestions request in flight, so a pick can cancel it.
  const request = useRef<AbortController | null>(null)
  const debounced = useDebouncedValue(text.trim(), DEBOUNCE_MS)

  useEffect(() => {
    if (skipSearch.current) {
      skipSearch.current = false
      return
    }
    if (debounced.length < MIN_CHARS) {
      setSuggestions([])
      setOpen(false)
      return
    }
    // A newer query aborts the previous request so a slow, stale answer can
    // never overwrite the suggestions for what is typed now. The aborted check
    // also covers a request cancelled after its answer was already on the way.
    const controller = new AbortController()
    request.current = controller
    searchCities(debounced, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return
        setSuggestions(rows)
        setActive(-1)
        setOpen(rows.length > 0)
      })
      .catch(() => {
        // Suggestions are a convenience: failing quietly leaves Enter-to-search.
        if (!controller.signal.aborted) setOpen(false)
      })
    return () => controller.abort()
  }, [debounced])

  const optionId = (i: number) => `${listId}-opt-${i}`

  function pick(city: CitySuggestion) {
    // A query typed just before the pick may still be loading; its answer
    // would reopen the list over the chosen city.
    request.current?.abort()
    skipSearch.current = true
    setText(city.name)
    setOpen(false)
    setActive(-1)
    dispatch(loadWeather(`id:${city.id}`))
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (suggestions.length === 0) return
      e.preventDefault()
      setOpen(true)
      const step = e.key === 'ArrowDown' ? 1 : -1
      const n = suggestions.length
      // Wraps around; from "nothing highlighted" ArrowUp goes to the last option.
      setActive((i) => (i < 0 ? (step > 0 ? 0 : n - 1) : (i + step + n) % n))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && active >= 0) return pick(suggestions[active])
      const query = text.trim()
      if (!query) return
      // Same as a pick: the list must stay closed once a search is sent.
      request.current?.abort()
      setOpen(false)
      dispatch(loadWeather(query))
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    }
  }

  const loading = status === 'loading'

  return (
    <div className="relative w-full min-w-0 max-w-sm">
      <div className="relative">
        <input
          type="text"
          role="combobox"
          aria-label="Search for a city"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
          aria-busy={loading}
          autoComplete="off"
          placeholder="Search for a city"
          value={text}
          onChange={(e) => {
            // Typing is a new query even if a pick had just set the same text.
            skipSearch.current = false
            setText(e.target.value)
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
          className="w-full rounded-md border border-[var(--ink)] bg-[var(--surface)] px-3 py-2 pr-9 text-base text-[var(--ink)] placeholder:text-[var(--ink-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
        />
        {loading && (
          <span
            aria-hidden="true"
            className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-[var(--ink-soft)] border-t-[var(--ink)] motion-reduce:animate-none"
          />
        )}
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label="City suggestions"
        hidden={!open}
        className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-md border border-[var(--ink)] bg-[var(--surface)] text-[var(--ink)]"
      >
        {open &&
          suggestions.map((c, i) => (
            <li
              key={c.id}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: the input's blur would close the list first.
              onMouseDown={(e) => {
                e.preventDefault()
                pick(c)
              }}
              onMouseEnter={() => setActive(i)}
              className="cursor-pointer px-3 py-2 text-sm aria-selected:bg-[var(--ink)] aria-selected:text-[var(--sky-top,#000)]"
            >
              {label(c)}
            </li>
          ))}
      </ul>
      {status === 'error' && error && (
        // The error sits on the same solid surface as the input: bare text over the
        // scene could land on a cloud or in thick fog and lose its contrast.
        <div
          role="alert"
          className="mt-2 rounded-md border border-[var(--ink)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--ink)]"
        >
          <p>{error.message}</p>
          {error.retryable && (
            <button
              type="button"
              onClick={() => dispatch(loadWeather(lastQuery))}
              className="mt-1 cursor-pointer font-semibold underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
            >
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default SearchBox
