import type { ErrorCode } from "@one-thing/api/contract";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";

type Props = { readonly error: ErrorCode | "unreachable"; readonly retry: () => Promise<void> };

export function LoadFailed({ error, retry }: Props) {
  if (error === "signed_out") {
    return (
      <main className="mt-10" role="alert">
        <p className="mb-5 text-[19px] font-extrabold">You are signed out.</p>
        {/* Cloudflare shows its sign-in page when the whole page loads, then comes back here. */}
        <Button
          onClick={() => {
            window.location.reload();
          }}
        >
          Sign in
        </Button>
      </main>
    );
  }
  return (
    <main className="mt-10" role="alert">
      <p className="mb-5 text-[19px] font-extrabold">{errorText(error)}</p>
      <Button onClick={() => void retry()}>Try again</Button>
    </main>
  );
}
