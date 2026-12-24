import { Button } from "./button.tsx";

/** Sits above whatever is already on the page, and stays in view while it scrolls. An open dialog covers it, and shows its own message. */
export function SignedOut() {
  return (
    <div role="alert" className="sticky top-0 z-10 flex flex-wrap bg-paper py-3 items-center gap-x-6 gap-y-3">
      <p className="text-[19px] font-extrabold">You are signed out.</p>
      {/* Cloudflare shows its sign-in page when the whole page loads, then comes back here. */}
      <Button
        onClick={() => {
          window.location.reload();
        }}
      >
        Sign in
      </Button>
    </div>
  );
}
