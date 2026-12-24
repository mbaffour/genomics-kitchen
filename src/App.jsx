import { useEffect, useState } from "react";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import KitchenShell from "./components/KitchenShell.jsx";
import LandingPage from "./components/LandingPage.jsx";
import TasteTestsPage from "./components/TasteTestsPage.jsx";
import BlogPage from "./components/BlogPage.jsx";
import SeqSieve from "./tools/SeqSieve.jsx";
import ReadLens from "./tools/ReadLens.jsx";
import SeqCompare from "./tools/SeqCompare.jsx";
import ORFScout from "./tools/ORFScout.jsx";
import HMMForge from "./tools/HMMForge.jsx";
import { WorkspaceProvider } from "./context/WorkspaceContext.jsx";

const TOOLS = { SeqSieve, ReadLens, SeqCompare, ORFScout, HMMForge };
const PAGES = ["Home", ...Object.keys(TOOLS), "Validation", "Blog", "About"];

function pageFromHash() {
  let name = location.hash.replace(/^#/, "");
  try { name = decodeURIComponent(name); } catch { return "Home"; }
  if (name.toLowerCase() === "taste tests") return "Validation";
  return PAGES.find((page) => page.toLowerCase() === name.toLowerCase()) || "Home";
}

function storedTheme() {
  try { return localStorage.getItem("gk-theme") === "light" ? "light" : "dark"; } catch { return "dark"; }
}

export default function App() {
  const [page, setPage] = useState(pageFromHash);
  // A tool stays mounted once opened, so its input and results survive a page switch.
  const [opened, setOpened] = useState([]);
  const [theme, setTheme] = useState(storedTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("gk-theme", theme); } catch { /* private mode: not remembered */ }
  }, [theme]);
  useEffect(() => {
    const follow = () => setPage(pageFromHash());
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  useEffect(() => {
    if (pageFromHash() !== page) location.hash = page;
    if (TOOLS[page]) setOpened((old) => (old.includes(page) ? old : [...old, page]));
    window.scrollTo(0, 0);
  }, [page]);
  const mounted = TOOLS[page] && !opened.includes(page) ? [...opened, page] : opened;
  return (
    <WorkspaceProvider>
      <KitchenShell page={page} setPage={setPage} theme={theme} setTheme={setTheme}>
        {page === "Home" && <LandingPage setPage={setPage} />}
        {mounted.map((name) => { const Tool = TOOLS[name]; return <div key={name} hidden={page !== name}><ErrorBoundary name={name}><Tool setPage={setPage} /></ErrorBoundary></div>; })}
        {page === "Validation" && <TasteTestsPage />}
        {page === "Blog" && <BlogPage />}
        {page === "About" && <About />}
      </KitchenShell>
    </WorkspaceProvider>
  );
}

function About() {
  return (
    <section className="bench about">
      <header className="bench-header"><div className="brand-mark">GK</div><div><p className="tool-name">About</p><h1>Genomics Kitchen</h1><p>Scientific rigor served with playful clarity.</p></div></header>
      <div className="panel">
        <p>Genomics Kitchen is a browser-only sequence preparation suite for turning FASTA and FASTQ files into clean, analysis-ready outputs. It has no backend, no server upload, no tracking, no analytics, and no hidden network calls.</p>
        <p>Scientific caveats stay visible: exact deduplication is not clustering, ORF prediction is not gene annotation, FASTQ deduplication can alter apparent abundance, and HMMForge prepares files and command recipes rather than running MAFFT or HMMER in the browser.</p>
        <div className="hero-actions">
          <a className="button primary" href="https://github.com/mbaffour/genomics-kitchen/issues/new?template=bug_report.yml" target="_blank" rel="noreferrer">Report a bug</a>
          <a className="button secondary" href="https://github.com/mbaffour/genomics-kitchen/issues/new?template=feature_request.yml" target="_blank" rel="noreferrer">Suggest improvements</a>
        </div>
      </div>
    </section>
  );
}
