import { Button } from "./button.tsx";
import { Plate } from "./plate.tsx";

/** Sits above whatever is already on the page, and stays in view while it scrolls. An open dialog covers it until it closes. */
export function SignedOut() {
  return (
    <div role="alert" className="sticky top-3 z-10 mb-9">
      <Plate>
        <p className="title text-[17px]">You are signed out.</p>
        {/* Cloudflare shows its sign-in page when the whole page loads, then comes back here. */}
        <Button
          onClick={() => {
            window.location.reload();
          }}
        >
          Sign in
        </Button>
      </Plate>
    </div>
  );
}
