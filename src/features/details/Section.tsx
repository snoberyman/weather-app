// One titled block of the details section: a real h2 the page outline and
// screen readers can jump to, an optional plain-language caption, then the
// content. Blocks are separated by space and an ink rule, not boxed as cards.
import { useId, type ReactNode } from 'react'

interface SectionProps {
  title: string
  caption?: string
  children: ReactNode
}

export default function Section({ title, caption, children }: SectionProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h2 id={id} className="font-display text-2xl font-bold sm:text-3xl">
        {title}
      </h2>
      {caption && <p className="mt-1 max-w-prose text-sm text-[var(--ink-soft)]">{caption}</p>}
      <div className="mt-5">{children}</div>
    </section>
  )
}
