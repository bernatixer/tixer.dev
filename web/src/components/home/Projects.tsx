import { useId } from 'react'

const projects = [
  {
    name: 'Simul',
    href: 'https://simul.sh',
    description: 'Coding agents on Mac',
    logo: (
      <>
        <circle cx="9.5" cy="9.5" r="2.7" />
        <circle cx="9.5" cy="2.5" r="1.85" />
        <circle cx="14.5" cy="4.5" r="1.85" />
        <circle cx="16.5" cy="9.5" r="1.85" />
        <circle cx="14.5" cy="14.5" r="1.85" />
        <circle cx="9.5" cy="16.5" r="1.85" />
        <circle cx="4.5" cy="14.5" r="1.85" />
        <circle cx="2.5" cy="9.5" r="1.85" />
        <circle cx="4.5" cy="4.5" r="1.85" />
      </>
    ),
    preview: <path d="M2 5h3v2h2v2h2v2H7v2H5v2H2v-2h2v-2h2V9H4V7H2zM10 13h7v2h-7z" />,
  },
  {
    name: 'Focus',
    href: 'https://focus.tixer.dev',
    description: 'Tasks and weekly goals',
    logo: <path fillRule="evenodd" d="M2 2h15v15H2zM6 6h7v7H6z" />,
    preview: <path fillRule="evenodd" d="M2 2h15v15H2zM4 9h2v2h2V9h2V7h2V5h2v3h-2v2h-2v2H8v2H6v-2H4z" />,
  },
]

export function Projects() {
  const id = useId()
  return (
    <nav className="projects" aria-labelledby={id}>
      <h2 id={id} className="section-title">Projects</h2>
      {projects.map(({ name, href, description, logo, preview }) => {
        const dots = `${id}-${name}`
        return (
          <a key={href} className={`project project--${name.toLowerCase()}`} href={href} target="_blank" rel="noopener">
            <svg className="project__icon" viewBox="0 0 19 19" aria-hidden="true">
              <defs>
                <pattern id={dots} width="1" height="1" patternUnits="userSpaceOnUse">
                  <circle cx=".5" cy=".5" r=".41" fill="currentColor" />
                </pattern>
              </defs>
              <g fill={`url(#${dots})`}>
                <g className="project__logo">{logo}</g>
                <g className="project__preview">{preview}</g>
              </g>
            </svg>
            <span>
              <span className="project__name">
                {name}
                <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor" aria-hidden="true">
                  <path d="M1 0h7v7H6V4H5v1H4v1H3v1H2v1H0V6h1V5h1V4h1V3h1V2H1z" />
                </svg>
              </span>
              <span className="project__description">{description}</span>
            </span>
          </a>
        )
      })}
    </nav>
  )
}
