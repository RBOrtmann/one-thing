import { HistoryPage } from "./components/history-page.tsx";
import { RoadmapPage } from "./components/roadmap-page.tsx";
import { SignedOut } from "./components/signed-out.tsx";
import { SpinPage } from "./components/spin-page.tsx";
import { ThisWeekPage } from "./components/this-week-page.tsx";
import { useSignedOut } from "./signed-out.ts";

const pages = [
  { path: "/", name: "This week", Page: ThisWeekPage },
  { path: "/history", name: "History", Page: HistoryPage },
  { path: "/roadmap", name: "Roadmap", Page: RoadmapPage },
  { path: "/spin", name: "Spin", Page: SpinPage },
] as const;

export function App() {
  const current = pages.find((each) => each.path === window.location.pathname) ?? pages[0];
  const isSignedOut = useSignedOut();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col px-5 pb-9 sm:px-14">
      <header className="-mx-5 flex flex-wrap items-center gap-x-8 px-5 py-2.5 max-sm:on-ink max-sm:bg-ink max-sm:text-paper sm:mx-0 sm:px-0 sm:py-[22px]">
        <p className="mr-auto flex items-center gap-1.5 text-[19px] font-black tracking-[-0.04em]">
          One Thing
          <span aria-hidden="true" className="lamp size-2.5 bg-flame" />
        </p>
        <nav aria-label="Main" className="flex gap-4 sm:gap-8">
          {pages.map(({ path, name }) => {
            const isCurrent = path === current.path;
            return (
              <a
                key={path}
                href={path}
                aria-current={isCurrent ? "page" : undefined}
                className={`inline-flex min-h-11 items-center font-semibold ${isCurrent ? "" : "text-muted hover:text-current"}`}
              >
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
