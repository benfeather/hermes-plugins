import { useId } from 'react'
import type { ReactNode } from 'react'

import type { WikiSetup } from './api.ts'

/**
 * The page's empty state when it has no wiki to read: why, the path it looked at, and the setup steps.
 * @param props - The backend's setup steps.
 * @returns The notice.
 */
export function SetupNotice({ setup }: { readonly setup: WikiSetup }): ReactNode {
  const title = useId()
  return (
    <section aria-labelledby={title} className="wiki-browser-setup">
      <h2 id={title} className="wiki-browser-setup-title">
        {setup.title}
      </h2>
      <p className="wiki-browser-muted">
        Wiki path: <code className="wiki-browser-setup-path">{setup.path}</code>
      </p>
      <ol className="wiki-browser-setup-steps">
        {setup.steps.map((step) => (
          <li key={step.text}>
            <p className="wiki-browser-setup-text">{step.text}</p>
            {step.command === undefined ? undefined : (
              <pre className="wiki-browser-setup-command">
                <code>{step.command}</code>
              </pre>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
