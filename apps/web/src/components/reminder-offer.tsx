import { Button } from "./button.tsx";
import type { Nudges } from "./use-nudges.ts";

/** Offers the weekly reminders on a device that can show them and hasn't been asked. */
export function ReminderOffer({ nudges }: { readonly nudges: Nudges }) {
  switch (nudges.state) {
    case "off":
    case "on":
    case "blocked":
    case "needs_home_screen":
      return null;
    case "ask":
    case "failed":
      return (
        <section aria-labelledby="reminders">
          <h2 id="reminders" className="mb-3 text-muted">
            Reminders
          </h2>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <p role={nudges.state === "failed" ? "alert" : undefined}>
              {nudges.state === "failed"
                ? "Notifications couldn’t be turned on. Try again."
                : "Get a nudge on Thursday and Sunday evening if the week is still open."}
            </p>
            <Button onClick={() => void nudges.turnOn()}>Turn on notifications</Button>
          </div>
        </section>
      );
  }
}
