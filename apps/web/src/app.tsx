import { HistoryPage } from "./components/history-page.tsx";
import { RoadmapPage } from "./components/roadmap-page.tsx";
import { SignedOut } from "./components/signed-out.tsx";
import { SpinPage } from "./components/spin-page.tsx";
import { ThisWeekPage } from "./components/this-week-page.tsx";
import { Drawing } from "./components/drawing.tsx";
import { TabIcon } from "./components/tab-icon.tsx";
import { useSignedOut } from "./signed-out.ts";

const pages = [
  { path: "/", name: "This week", shape: "print", Page: ThisWeekPage },
  { path: "/history", name: "History", shape: "record", Page: HistoryPage },
  { path: "/roadmap", name: "Roadmap", shape: "steps", Page: RoadmapPage },
  { path: "/spin", name: "Spin", shape: "wheel", Page: SpinPage },
] as const;

export function App() {
  const current = pages.find((each) => each.path === window.location.pathname) ?? pages[0];
  const isSignedOut = useSignedOut();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col px-5 pb-[calc(var(--tabs)+2.25rem)] sm:px-14">
      <header className="flex items-center gap-x-8 pt-4 sm:py-[22px]">
        <p className="mr-auto flex items-center gap-2 text-[19px] font-black tracking-[-0.04em]">
          <span className="w-7.5 flex-none">
            <Drawing name="mark" />
          </span>
          One Thing
        </p>
        {/* On a phone, these are tabs within reach of a thumb. */}
        <nav
          aria-label="Main"
          className="flex sm:gap-8 max-sm:on-ink max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-10 max-sm:h-(--tabs) max-sm:bg-ink max-sm:px-2 max-sm:pb-[env(safe-area-inset-bottom)] max-sm:text-paper"
        >
          {pages.map(({ path, name, shape }) => {
            const isCurrent = path === current.path;
            return (
              <a
                key={path}
                href={path}
                aria-current={isCurrent ? "page" : undefined}
                className={`inline-flex min-h-11 items-center font-semibold max-sm:flex-1 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:text-[13px] max-sm:leading-none max-sm:-outline-offset-4 ${isCurrent ? "" : "text-muted hover:text-current"}`}
              >
                <span className={isCurrent ? "text-flame" : ""}>
                  <TabIcon shape={shape} />
                </span>
                <span className={`border-b-4 pb-1 ${isCurrent ? "border-flame" : "border-transparent"}`}>{name}</span>
              </a>
            );
          })}
        </nav>
      </header>
      {isSignedOut && <SignedOut />}
      <current.Page />
    </div>
  );
}
