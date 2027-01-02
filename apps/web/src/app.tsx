import { HistoryPage } from "./components/history-page.tsx";
import { RoadmapPage } from "./components/roadmap-page.tsx";
import { SignedOut } from "./components/signed-out.tsx";
import { SpinPage } from "./components/spin-page.tsx";
import { ThisWeekPage } from "./components/this-week-page.tsx";
import { Led, Mark } from "./components/hardware.tsx";
import { TabIcon } from "./components/tab-icon.tsx";
import { useSignedOut } from "./signed-out.ts";

const pages = [
  { path: "/", name: "This week", shape: "week", Page: ThisWeekPage },
  { path: "/history", name: "History", shape: "history", Page: HistoryPage },
  { path: "/roadmap", name: "Roadmap", shape: "roadmap", Page: RoadmapPage },
  { path: "/spin", name: "Spin", shape: "spin", Page: SpinPage },
] as const;

export function App() {
  const current = pages.find((each) => each.path === window.location.pathname) ?? pages[0];
  const isSignedOut = useSignedOut();
  return (
    <div className="wall finish finish-case mx-auto flex min-h-dvh max-w-[1400px] flex-col px-5 pt-[env(safe-area-inset-top)] pb-[calc(var(--tabs)+2.25rem)] sm:px-[clamp(20px,4.4vw,64px)]">
      <header className="flex items-center gap-x-5 pt-10 sm:px-2 sm:pt-8 sm:pb-10">
        {/* A phone has the name under the app's icon already. */}
        <p className="mr-auto flex items-center gap-4 text-[17px] whitespace-nowrap font-bold tracking-[0.02em] uppercase max-sm:sr-only">
          <Mark />
          One Thing
        </p>
        {/* On a phone, these are tabs within reach of a thumb. */}
        <nav
          aria-label="Main"
          className="flex sm:gap-4 lg:gap-7 max-sm:bar max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-10 max-sm:h-(--tabs) max-sm:px-2 max-sm:pb-[env(safe-area-inset-bottom)]"
        >
          {pages.map(({ path, name, shape }) => {
            const isCurrent = path === current.path;
            return (
              <a
                key={path}
                href={path}
                aria-current={isCurrent ? "page" : undefined}
                className={`label inline-flex min-h-11 items-center gap-2.5 whitespace-nowrap sm:min-w-11 sm:justify-center max-sm:flex-1 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:-outline-offset-4 ${isCurrent ? "" : "text-sub hover:text-text"}`}
              >
                <TabIcon shape={shape} />
                <span className="max-sm:sr-only">{name}</span>
                <Led isOn={isCurrent} className={`!size-2 max-sm:!size-1.5 sm:order-first ${isCurrent ? "" : "sm:hidden"}`} />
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
