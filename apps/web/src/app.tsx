import { HistoryPage } from "./components/history-page.tsx";
import { ThisWeekPage } from "./components/this-week-page.tsx";

const pages = [
  { path: "/", name: "This week" },
  { path: "/history", name: "History" },
] as const;

export function App() {
  const isHistory = window.location.pathname === "/history";
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col px-5 py-9 sm:px-14">
      <header className="-my-2 flex flex-wrap items-center gap-x-8">
        <p className="mr-auto text-[19px] font-semibold">One Thing</p>
        <nav aria-label="Main" className="flex gap-6 sm:gap-8">
          {pages.map(({ path, name }) => {
            const isCurrent = isHistory === (path === "/history");
            return (
              <a
                key={path}
                href={path}
                aria-current={isCurrent ? "page" : undefined}
                className={`inline-flex min-h-11 items-center ${isCurrent ? "" : "text-muted hover:text-ink"}`}
              >
                <span className={`border-b-2 pb-1 ${isCurrent ? "border-lamp" : "border-transparent"}`}>{name}</span>
              </a>
            );
          })}
        </nav>
      </header>
      {isHistory ? <HistoryPage /> : <ThisWeekPage />}
    </div>
  );
}
