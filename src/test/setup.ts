// Vitest setup: registers jest-dom matchers (toBeInTheDocument, etc.) for component
// tests, and unmounts rendered trees after each test. Testing Library only cleans
// up on its own when test globals are enabled, and this project imports them.
import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(cleanup)
