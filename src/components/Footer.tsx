// The page footer: the data credit WeatherAPI asks for and one line on
// privacy. It shares the details surface so the page ends on calm ground.
const Footer = () => (
  <footer className="surface relative z-[3]">
    <div className="mx-auto max-w-6xl px-5 sm:px-12">
      <div className="flex flex-col gap-2 border-t border-[var(--rule)] py-8 text-sm text-[var(--ink-soft)] sm:flex-row sm:justify-between">
        <p>
          Powered by{' '}
          <a
            href="https://www.weatherapi.com/"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[var(--ink)] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
          >
            WeatherAPI
          </a>
        </p>
        <p>Your starting city is estimated from your connection. Nothing is stored.</p>
      </div>
    </div>
  </footer>
)

export default Footer
