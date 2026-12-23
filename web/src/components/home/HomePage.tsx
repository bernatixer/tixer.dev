// ============================================
// HOME PAGE COMPONENT
// ============================================

import { FC, useEffect, useId, useRef, useState } from 'react'
import { useTheme } from '@/hooks'
import type { ThemeId } from '@/styles/theme'
import { Projects } from './Projects'
import '@/styles/home.css'

function Hint({ label, text }: { label: string; text: string }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <span
      onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(true) }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') setOpen(false) }}
    >
      <button
        type="button"
        className="tooltip"
        aria-describedby={id}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={event => {
          event.currentTarget.focus()
          setOpen(true)
        }}
        onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}
      >{label}</button>
      <span role="tooltip" id={id} hidden={!open}>{text}</span>
    </span>
  )
}

export const HomePage: FC = () => {
  const { themeId, setTheme } = useTheme()
  const cursorRef = useRef<HTMLSpanElement>(null)
  const prevTheme = useRef<ThemeId>(themeId)

  useEffect(() => {
    prevTheme.current = themeId
    setTheme('cyberDark')
    return () => { setTheme(prevTheme.current) }
  }, [])

  useEffect(() => {
    document.title = 'Bernat Torres'
    const cursor = cursorRef.current!
    const observer = new IntersectionObserver(([entry]) => {
      cursor.style.animationPlayState = entry.isIntersecting ? 'running' : 'paused'
    })
    observer.observe(cursor)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="container">
      <div className="hero-card">
        <h1 className="hero-title">
          Bernat Torres
          <span ref={cursorRef} className="cursor" aria-hidden="true" />
        </h1>
        <p className="hero-subtitle">
          <span>Product Engineer</span>
          <span className="sep">·</span>
          <a href="https://posthog.com" target="_blank" rel="noopener">
            PostHog
          </a>
        </p>
        <p className="hero-note">Building stuff, writing sometimes.</p>
        <nav className="hero-socials" aria-label="Social profiles">
          <a href="https://linkedin.com/in/bernattorres" target="_blank" rel="noopener" aria-label="LinkedIn">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M2 0h20a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2ZM5.34 3.3a2.06 2.06 0 1 0 0 4.12 2.06 2.06 0 0 0 0-4.12ZM3.56 8.98h3.56v11.46H3.56zM9.35 8.98v11.46h3.56v-5.67c0-1.5.29-2.95 2.14-2.95 1.83 0 1.85 1.71 1.85 3.04v5.58h3.55v-6.3c0-3.08-.66-5.45-4.27-5.45-1.73 0-2.89.95-3.36 1.85h-.05V8.98z" />
            </svg>
          </a>
          <a href="https://github.com/bernatixer" target="_blank" rel="noopener" aria-label="GitHub">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .3a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58l-.02-2.23c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.73.08-.73 1.2.08 1.84 1.23 1.84 1.23 1.07 1.83 2.81 1.3 3.5.99.11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.31-.54-1.53.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.8 5.62-5.48 5.92.43.37.82 1.1.82 2.22l-.02 3.5c0 .32.22.69.83.58A12 12 0 0 0 12 .3Z" />
            </svg>
          </a>
        </nav>
      </div>

      <section>
        <h2 className="section-title">Now</h2>
        <div className="now-content">
          <p>
            Product Engineer at{' '}
            <a href="https://posthog.com" target="_blank" rel="noopener">
              PostHog
            </a>
            , on the AI{' '}
            <Hint label="Observability" text="Traces, costs, latency and evals for LLM apps" />{' '}
            team. Building the products that let teams see inside their LLM apps — what they
            answered, what it cost, and whether it was any good.
          </p>
          <p>
            End to end, the way PostHog builds: from the ingestion path to the screen someone
            actually looks at.
          </p>
        </div>
      </section>

      <section>
        <h2 className="section-title">Background</h2>
        <div className="now-content">
          <p>
            Before PostHog, Tech Lead at{' '}
            <a href="https://enginy.ai" target="_blank" rel="noopener">
              Enginy
            </a>
            . Joined as the first engineer in January 2024 — we were 4 people back then, 75 by
            the time I left. High-performant systems and distributed backends, learning my way
            through management in a fast-growing startup, and infra and frontend whenever they
            needed doing.
          </p>
          <p>
            Studied Computer Science, then a postgraduate in Deep Learning. Earlier at{' '}
            <a href="https://skyscanner.net" target="_blank" rel="noopener">
              Skyscanner
            </a>{' '}
            and{' '}
            <a href="https://glovoapp.com" target="_blank" rel="noopener">
              Glovo
            </a>
            . During university, I co-directed one edition of{' '}
            <a href="https://hackupc.com" target="_blank" rel="noopener">
              HackUPC
            </a>
            , the biggest student-run hackathon in Europe, and attended many more{' '}
            <Hint label="around the world" text="Canada, Finland, Switzerland, UK, France, Denmark, Germany and Spain" />
            .
          </p>
          <p>
            I like exploring new tech and understanding how systems work.
            <br />
            Outside of that —{' '}
            <span className="hobby hobby-ski">
              skiing
              <span className="flakes" aria-hidden="true">
                <span>❄️</span>
                <span>❄️</span>
                <span>❄️</span>
                <span>❄️</span>
                <span>❄️</span>
              </span>
            </span>
            ,{' '}
            <span className="hobby hobby-hike">
              hiking <span className="mountain-scene" aria-hidden="true">🌲⛰️🌲</span>mountains
            </span>
            ,{' '}
            <span className="hobby hobby-food">
              good food
              <span className="sushi-pieces" aria-hidden="true">
                <span>🍣</span>
                <span>🍙</span>
                <span>🍱</span>
              </span>
            </span>
            , and <span className="hobby hobby-travel">exploring new places<span className="plane" aria-hidden="true">✈️</span></span>.
          </p>
        </div>
      </section>

      <Projects />
    </div>
  )
}
