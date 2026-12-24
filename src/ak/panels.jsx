import { useEffect, useState } from 'react'
import { certificates, contact, education, experience, profile, projects, skills, socials } from '../content.js'
import { fromPublic } from '../fromPublic.js'
import { DEMOS } from './demos.jsx'

/*
  What each screen shows. The same component is laid onto the 3D screen on
  desktop and phones, and used as a card on the plain-text page.
*/

const Out = ({ href, children, ...rest }) =>
  href ? <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" {...rest}>{children}</a> : null

export function About() {
  return (
    <section className="panel p-about" aria-labelledby="about-h">
      <div>
        <h2 id="about-h">Hi, I’m {profile.name}.</h2>
        {profile.about.map((t) => <p key={t}>{t}</p>)}
      </div>
      <dl>
        {profile.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </section>
  )
}

export function Skills() {
  return (
    <section className="panel p-skills" aria-labelledby="skills-h">
      <h2 id="skills-h">What I work with</h2>
      <div className="groups">
        {skills.map((s) => (
          <div key={s.group}>
            <h3>{s.group}</h3>
            <ul>{s.items.map((i) => <li key={i}>{i}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export function Experience() {
  return (
    <section className="panel p-exp" aria-labelledby="exp-h">
      <h2 id="exp-h">Experience</h2>
      {experience.map((e, i) => (
        <article key={i}>
          <header><h3>{e.role}, {e.place}</h3><time>{e.when}</time></header>
          <p>{e.what}</p>
        </article>
      ))}
      <h2>Education</h2>
      {education.map((e, i) => (
        <article key={i}><header><h3>{e.title}, {e.place}</h3><time>{e.when}</time></header></article>
      ))}
      {certificates.length > 0 && <p className="certs">Certificates: {certificates.map((c) => `${c.title} (${c.by})`).join(', ')}</p>}
    </section>
  )
}

export function Projects({ onPick, active = false }) {
  const [at, setAt] = useState(0)
  const go = (i, dir = Math.sign(i - at)) => {
    setAt((i + projects.length) % projects.length)
    onPick?.(dir || 1)
  }
  useEffect(() => {
    if (!active) return
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') return // the arrows belong to the slider
      if (e.key === 'ArrowRight') go(at + 1, 1)
      if (e.key === 'ArrowLeft') go(at - 1, -1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const p = projects[at], Demo = DEMOS[p.demo]
  return (
    <section className="panel p-games" aria-labelledby="proj-h">
      <h2 id="proj-h">Select project</h2>
      <div className="cab">
        <ul className="menu">
          {projects.map((q, i) => (
            <li key={q.name}><button type="button" aria-pressed={i === at} onClick={() => go(i)}><span className="long">{q.name}</span><span className="short">{q.tab ?? q.name}</span></button></li>
          ))}
        </ul>
        <article key={at}>
          <h3>{p.name}</h3>
          <p className="meta">{p.year} / {p.stack.join(', ')}</p>
          {Demo && <Demo active={active} />}
          <p>{p.what}</p>
          <div className="row">
            <Out className="btn" href={p.link}>Open it</Out>
            <Out className="btn" href={p.code}>See the code</Out>
            {Demo && <small>The demo is a small sketch of the idea, not the real app.</small>}
            {!p.link && !p.code && <span className="soon">Link coming soon</span>}
          </div>
        </article>
      </div>
    </section>
  )
}

export function Contact() {
  return (
    <section className="panel p-mail" aria-labelledby="mail-h">
      <h2 id="mail-h">Say hello</h2>
      <p>{contact.line}</p>
      <div className="row">
        {contact.email
          ? <a className="btn" href={`mailto:${contact.email}`}>{contact.email}</a>
          : <span className="soon">Email address coming soon</span>}
        <Out className="btn ghost" href={fromPublic(profile.resume)} download={`${profile.fullName} Resume.pdf`}><span className="long">Download resume</span><span className="short">Resume</span></Out>
      </div>
      <ul>
        {socials.map((s) => (
          <li key={s.id}>
            {s.href
              ? <a href={s.href} target="_blank" rel="noreferrer"><b>{s.label}</b><span>{s.handle}</span></a>
              : <div><b>{s.label}</b><span>soon</span></div>}
          </li>
        ))}
      </ul>
    </section>
  )
}

/*
  Pixel size each screen is laid out at; must match its shape in building.js.
  `mini` is the phone layout: fewer pixels, so the text ends up larger.
*/
export const PANELS = {
  about: { Panel: About, w: 1100, h: 748, mini: [370, 252] },
  skills: { Panel: Skills, w: 1020, h: 678, mini: [370, 246] },
  experience: { Panel: Experience, w: 760, h: 977, mini: [370, 476] },
  projects: { Panel: Projects, w: 1000, h: 793, mini: [370, 293] },
  contact: { Panel: Contact, w: 1000, h: 661, mini: [370, 245] },
}
