import { Button } from "./button.tsx";
import type { Nudges } from "./use-nudges.ts";

/** Says why this device won't show a nudge, and turns them on if it can. */
export function NudgeSwitch({ nudges }: { readonly nudges: Nudges }) {
  switch (nudges.state) {
    case "off":
    case "on":
      return null;
    case "needs_home_screen":
      return <p className="mt-4 text-muted">To get nudges on this phone, open the app from your Home Screen.</p>;
    case "blocked":
      return <p className="mt-4 text-muted">Notifications from this app are blocked on this device. You can allow them in its settings.</p>;
    case "ask":
    case "failed":
      return (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <p role={nudges.state === "failed" ? "alert" : undefined}>
            {nudges.state === "failed" ? "Notifications couldn’t be turned on. Try again." : "This device doesn’t show nudges yet."}
          </p>
          <Button onClick={() => void nudges.turnOn()}>Turn on notifications</Button>
        </div>
      );
  }
}
