import { useCallback, useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import "@fontsource/anton/400.css";
import "@fontsource/montserrat/300.css";
import "@fontsource/montserrat/500.css";
import "./persona.css";
import menuVideo from "./assets/menu.mp4";
import menuPoster from "./assets/menu.jpg";
import resumeVideo from "./assets/resume.mp4";
import resumePoster from "./assets/resume.jpg";
import { certificates, education, experience, profile, projects, skills, socials } from "../content.js";
import { fromPublic } from "../fromPublic.js";
import { useMode } from "../mode.js";
import AboutMe from "./AboutMe.jsx";
import Backdrop from "./Backdrop.jsx";
import ListPage from "./ListPage.jsx";
import P3Menu from "./P3Menu.jsx";
import PageTransition from "./PageTransition.jsx";
import Socials from "./Socials.jsx";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const entry = (i, title, subtitle, rows, panel) => ({
  id: String(i), badge: ROMAN[i] ?? i + 1, title, subtitle, rankLabel: "QTY", rank: rows.length,
  panel: { title, progress: "", rows, notes: [], ...panel },
});

const RESUME = [
  entry(0, "EDUCATION", "Where I studied", [...education.map((e) => ({ title: e.title, status: e.status })), ...certificates.map((c) => ({ title: c.title, status: c.by }))], { notes: education.map((e) => `${e.place}, ${e.when}`) }),
  entry(1, "SKILLS", "What I work with", skills.map((s) => ({ title: s.items.join(", "), status: s.group }))),
  entry(2, "EXPERIENCE", "Where I worked", experience.map((e) => ({ title: `${e.role}, ${e.place}`, status: e.when })), {
    notes: experience.map((e) => e.what),
    links: profile.resume ? [{ label: "Download resume", href: fromPublic(profile.resume) }] : [],
  }),
];

const PROJECTS = projects.map((p, i) => ({
  ...entry(i, p.name.toUpperCase(), p.stack.join(" / "), p.stack.map((s) => ({ title: s })), {
    progress: p.year, notes: [p.what],
    links: [p.link && { label: "Open it", href: p.link }, p.code && { label: "See the code", href: p.code }].filter(Boolean),
  }),
  rankLabel: "NO.", rank: i + 1,
}));

function MenuScreen() {
  const navigate = useNavigate();
  const go = useCallback((page) => {
    if (page === "github") {
      const gh = socials.find((s) => s.id === "github")?.href;
      if (gh) { window.open(gh, "_blank", "noreferrer"); return; }
      navigate("/persona/socials");
      return;
    }
    navigate(`/persona/${page === "sideproj" ? "projects" : page}`);
  }, [navigate]);
  return (
    <div id="menu-screen">
      <Backdrop src={menuVideo} poster={menuPoster} />
      <P3Menu onNavigate={go} />
    </div>
  );
}

function ExitIcon() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect x="2" y="2" width="60" height="60" rx="15" fill="#f15f4d" stroke="#1b1219" strokeWidth="3" />
      <g fill="#fffdf8" stroke="#1b1219" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M10 50V24q0-8 8-8h2q8 0 8 8v26h-6v-9h-6v9z" />
        <path d="M35 16h7v13l8-13h7l-9 16 9 18h-7l-8-15v15h-7z" />
      </g>
    </svg>
  );
}

export default function Persona() {
  const location = useLocation();
  const switchTo = useMode();
  useEffect(() => {
    document.body.classList.add("persona");
    return () => document.body.classList.remove("persona");
  }, []);

  const page = (el, variant) => <PageTransition variant={variant}>{el}</PageTransition>;
  return (
    <>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route index element={page(<MenuScreen />)} />
          <Route path="about" element={page(<AboutMe />, "about")} />
          <Route path="resume" element={page(<ListPage src={resumeVideo} poster={resumePoster} heading="RESUME" items={RESUME} />)} />
          <Route path="projects" element={page(<ListPage src={resumeVideo} poster={resumePoster} heading="PROJECTS" items={PROJECTS} />, "resume")} />
          <Route path="socials" element={page(<Socials />, "socials")} />
          <Route path="*" element={<Navigate to="/persona" replace />} />
        </Routes>
      </AnimatePresence>
      <button type="button" className="persona-exit" onClick={() => switchTo("ak")} aria-label="Leave the Dark Hour: back to the AK building">
        <ExitIcon /><span>Back to the building</span>
      </button>
    </>
  );
}
