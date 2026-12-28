import { useContentVersion } from "./data/useContent";
import Brand from "./components/Brand";
import { useEffect, useState } from "react";
import Tour from "./onboarding/Tour";
import NavTour from "./onboarding/NavTour";
import WhatsNew from "./onboarding/WhatsNew";
import { firstStepFor, setTourStart } from "./onboarding/tourSteps";
import ContentGate from "./components/ContentGate";
import "./App.css";
import Dashboard from "./components/Dashboard";
import Library from "./components/Library";
import { LIBRARY_TAB_IDS } from "./components/libraryTabs";
import FeedbackOverview from "./feedback/FeedbackOverview";
import FeedbackDialog from "./feedback/FeedbackDialog";
import { useAllFeedback } from "./feedback/useFeedback";
import { getStats, videos } from "./data";
import { navigate, useRoute } from "./hooks/useRoute";
import { PATHS, pathFor } from "./routes";
import { ICONS, Lightbulb, List } from "./icons";
import { useAuth } from "./auth/context";
import { useI18n } from "./i18n/context";
import LanguageToggle from "./i18n/LanguageToggle";
import { FeedbackModeToggle, ThemeToggle } from "./prefs/PrefsToggles";
import { PlanBadge, PlanNotice } from "./auth/plan";
import { usePrefs } from "./prefs/context";
import LoginPage from "./auth/LoginPage";
import NameSetup from "./auth/NameSetup";
import InviteClaim from "./auth/InviteClaim";
import UserManagement from "./users/UserManagement";
import FlashcardsPage from "./flashcards/FlashcardsPage";
import ReviewPage from "./review/ReviewPage";
import ProposalsPage from "./proposals/ProposalsPage";
import { countOpenProposals } from "./proposals/api";
import LesprogrammaPage from "./leerpad/LesprogrammaPage";
import LeerpadenPage, { MijnLeerpadPage } from "./leerpad/LeerpadenPage";
import PlansPage from "./auth/PlansPage";
import { isSupabaseConfigured } from "./lib/supabase";

const PAGES = [
  { id: "leerpad", roles: ["leerling"] },
  { id: "flashcards" },
  { id: "dashboard", roles: ["docent", "reviewer"] },
  // Students can open the curriculum (Browse curriculum on their leerpad), but it is not in their menu.
  { id: "lesprogramma", menuRoles: ["docent", "reviewer"] },
  { id: "leerpaden", roles: ["docent", "reviewer"] },
  { id: "library" },
  { id: "feedback" },
  { id: "proposals", roles: ["docent"] },
  { id: "nakijken", roles: ["nakijker", "docent", "reviewer"] },
  { id: "users", roles: ["docent"] },
  // Not in the menu: opened from the plan under your name and from "locked" messages.
  { id: "plans", roles: ["leerling", "docent", "reviewer"], menuRoles: [] },
];

// ?nieuw in the address: always show the "What's new" card, for any role and also after closing it.
// Read once on load, because pages rewrite the query string.
const PREVIEW_NEWS = new URLSearchParams(window.location.search).has("nieuw");

// Pages that show a full-width board instead of a reading column.
const BOARD_PAGES = new Set(["lesprogramma", "leerpaden", "leerpad"]);

/** Menu icon; the active page gets the filled variant. */
function NavIcon({ id, active }) {
  const Icon = ICONS[id];
  return <Icon weight={active ? "fill" : "regular"} size={20} aria-hidden="true" />;
}

function SetupNeeded() {
  const { t } = useI18n();
  return (
    <div className="auth-screen">
      <div className="auth-card">
        <h1>{t("setup.title")}</h1>
        <p className="dim">{t("setup.body")}</p>
      </div>
    </div>
  );
}

/** Auth gate: setup → loading → login → name → the app. The language switch sits top right on every screen. */
function App() {
  return (
    <>
      <div className="lang-corner">
        <ThemeToggle />
        <LanguageToggle />
      </div>
      {isSupabaseConfigured ? <AuthGate /> : <SetupNeeded />}
    </>
  );
}

function AuthGate() {
  const { session, profile, loading, signOut } = useAuth();
  const { t } = useI18n();
  const { pathname } = useRoute();
  const inviteCode = pathname.match(/^\/uitnodiging\/([a-z0-9]+)\/?$/i)?.[1];
  if (loading) return <div className="auth-screen dim">{t("common.loading")}</div>;
  // Opened from a public grammar page (/grammatica/…): the sign-in screen says why, and the magic link comes back here.
  const fromTopic = /^\/bibliotheek\/grammatica\/[^/]+\/?$/.test(pathname);
  if (!session) return <LoginPage invited={Boolean(inviteCode)} fromTopic={fromTopic} />;
  // Before the name screen: a claimed invite already brings the name the docent entered.
  if (inviteCode) return <InviteClaim code={inviteCode} />;
  if (!profile) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <p className="auth-error">{t("app.profileError")}</p>
          <button className="fb-link" onClick={signOut}>
            {t("app.signOut")}
          </button>
        </div>
      </div>
    );
  }
  if (!profile.display_name) return <NameSetup />;
  return (
    <ContentGate>
      <Studio />
    </ContentGate>
  );
}

function Studio() {
  useContentVersion(); // counts follow edits
  const route = useRoute();
  const [appFeedbackOpen, setAppFeedbackOpen] = useState(false);
  // Phone: the menu slides in. It is open on the page it was opened on, so any page
  // change (also from a link inside the menu, like the plan) closes it.
  const [menuOpenOn, setMenuOpenOn] = useState(null);
  const menuOpen = menuOpenOn === route.pathname;
  const setMenuOpen = (open) => setMenuOpenOn(open ? route.pathname : null);
  // The tour: by itself once for a new student, or again from the sidebar.
  const [tourOpen, setTourOpen] = useState(false);
  const [tourDone, setTourDone] = useState(false);
  // From the beginning, or (from a menu item's compass) at the first step of that page.
  const startTour = (atPage) => {
    setTourStart(atPage ? firstStepFor(atPage) : 0);
    setMenuOpen(false);
    setTourOpen(false);
    setTimeout(() => setTourOpen(true)); // reopen so it reads the new start
  };
  const { feedbackMode } = usePrefs();
  const stats = getStats();
  const allFeedback = useAllFeedback();
  const { profile, role, signOut } = useAuth();
  const { t } = useI18n();
  // A nakijker only checks sentences: that is the whole app for them.
  // Zinnen nakijken can also be an extra right on top of the role (can_review).
  const pages = PAGES.filter((p) =>
    role === "nakijker"
      ? p.id === "nakijken"
      : !p.roles || p.roles.includes(role) || (p.id === "nakijken" && profile.can_review)
  );
  const [openProposals, setOpenProposals] = useState(0);
  useEffect(() => {
    if (role === "docent") countOpenProposals().then(setOpenProposals, () => {});
  }, [role]);
  const validPages = new Set(pages.map((p) => p.id));

  // The path is the source of truth for the active page (see src/routes.js).
  // Students start on their leerpad; the dashboard is a content-review tool for staff.
  // Opening the app: students on their leerpad, checkers on Zinnen nakijken; the docent on the
  // Dashboard, but on a phone straight on the Leerpaden (what you look at there in class).
  const onPhone = typeof window !== "undefined" && window.matchMedia?.("(max-width: 700px)").matches;
  const homePage =
    role === "leerling" ? "leerpad" : role === "nakijker" ? "nakijken" : onPhone && validPages.has("leerpaden") ? "leerpaden" : "dashboard";
  const allowed = (id) =>
    validPages.has(id) || (validPages.has("library") && LIBRARY_TAB_IDS.has(id));
  // A link to a card on a leerpad works for both sides: the student gets it on Mijn leerpad, staff on Leerpaden.
  const cardId = route.page === "leerpad" ? route.param : route.page === "leerpaden" ? route.sub : null;
  const cardPage = cardId && ["leerpad", "leerpaden"].find((id) => validPages.has(id));
  const page = route.page && allowed(route.page) ? route.page : cardPage || homePage;
  const navId = LIBRARY_TAB_IDS.has(page) ? "library" : page;

  // "/" or a page this role can't open: show the home page under its own path.
  useEffect(() => {
    if (page === route.page) return;
    // "-": LeerpadenPage finds out whose leerpad the card is on.
    const cardPath = page === "leerpad" ? pathFor("leerpad", cardId) : pathFor("leerpaden", "-", cardId);
    navigate(cardPage ? cardPath : PATHS[page], { replace: true });
  }, [page, route.page, cardPage, cardId]);

  // Clicking a nav item drops the previous page's filters (and closes the phone menu).
  const setPage = (id) => {
    setMenuOpen(false);
    navigate(PATHS[id === "library" ? "words" : id]);
  };

  const libraryCounts = {
    words: stats.totalWords,
    verbs: stats.totalVerbs,
    sentences: stats.totalSentences,
    topics: stats.totalTopics,
    exercises: stats.totalExercises,
    videos: videos.length,
  };
  const badges = {
    feedback: allFeedback.length || undefined,
    proposals: openProposals || undefined,
  };

  return (
    <div className="app">
      {/* Phone: a top bar with the menu button; the sidebar becomes a drawer. */}
      <header className="mobile-bar">
        <button
          type="button"
          className="mobile-menu-btn"
          aria-label={t("app.menu")}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <List size={22} />
        </button>
        <Brand as="span" />
      </header>
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
      <aside className={`sidebar ${menuOpen ? "is-open" : ""}`}>
        <Brand tagline />
        <nav>
          {pages.filter((p) => !p.menuRoles || p.menuRoles.includes(role)).map((p) => (
            <div key={p.id} className="nav-item">
              <button
                data-tour={`nav-${p.id}`}
                className={navId === p.id ? "active" : ""}
                onClick={() => setPage(p.id)}
              >
                <span className="icon">
                  <NavIcon id={p.id} active={navId === p.id} />
                </span>
                {t(`nav.${p.id}`)}
                {badges[p.id] !== undefined && (
                  <span className="badge">{badges[p.id]}</span>
                )}
              </button>
              {role === "leerling" && firstStepFor(p.id) != null && (
                <NavTour page={p.id} label={t(`nav.${p.id}`)} onStart={startTour} />
              )}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-user-name">{profile.display_name}</div>
            <PlanBadge />
            <div className="sidebar-user-meta">
              {t(`role.${role}`)} ·{" "}
              <button className="fb-link" onClick={signOut}>
                {t("app.signOut")}
              </button>
              {role === "leerling" && (
                <>
                  {" · "}
                  <span className="tour-tip-wrap">
                    <button
                      className="fb-link"
                      aria-describedby="tour-tip"
                      onClick={(e) => {
                        e.currentTarget.blur(); // else its tooltip stays open behind the tour
                        startTour(null);
                      }}
                    >
                      <ICONS.tour aria-hidden="true" /> {t("tour.again")}
                    </button>
                    <span className="tour-tip" id="tour-tip" role="tooltip">
                      <strong>{t("tour.tipTitle")}</strong>
                      {t("tour.tipText")}
                    </span>
                  </span>
                </>
              )}
            </div>
          </div>
          {/* Feedback: the switch for the buttons on cards, and (when on) feedback about the app. */}
          <FeedbackModeToggle />
          {feedbackMode && (
            <button
              className="app-feedback-btn"
              onClick={() => setAppFeedbackOpen(true)}
            >
              <Lightbulb /> {t("app.feedbackButton")}
            </button>
          )}
        </div>
      </aside>
      <main className={BOARD_PAGES.has(page) ? "main main-board" : "main"}>
        <PlanNotice />
        {page === "dashboard" && <Dashboard />}
        {LIBRARY_TAB_IDS.has(page) && (
          <Library tab={page} onTab={setPage} counts={libraryCounts} />
        )}
        {page === "feedback" && <FeedbackOverview />}
        {page === "flashcards" && <FlashcardsPage />}
        {page === "nakijken" && <ReviewPage />}
        {page === "proposals" && <ProposalsPage onCountChange={setOpenProposals} />}
        {page === "users" && <UserManagement />}
        {page === "lesprogramma" && <LesprogrammaPage />}
        {page === "leerpaden" && <LeerpadenPage />}
        {page === "leerpad" && <MijnLeerpadPage />}
        {page === "plans" && <PlansPage />}
      </main>

      {((role === "leerling" && profile.onboarded_at) || PREVIEW_NEWS) && !tourOpen && (
        <WhatsNew profileId={profile.id} preview={PREVIEW_NEWS} />
      )}

      {(tourOpen || (role === "leerling" && !profile.onboarded_at && !tourDone)) && (
        <Tour
          page={page}
          onClose={() => {
            setTourOpen(false);
            setTourDone(true);
          }}
        />
      )}

      {appFeedbackOpen && (
        <FeedbackDialog
          itemType="app"
          itemId={null}
          itemLabel={t("app.feedbackLabel")}
          onClose={() => setAppFeedbackOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
