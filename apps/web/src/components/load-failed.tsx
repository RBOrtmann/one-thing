import type { ErrorCode } from "@one-thing/api/contract";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";

type Props = { readonly error: ErrorCode | "unreachable"; readonly retry: () => Promise<void> };

export function LoadFailed({ error, retry }: Props) {
  // The page already says so, with a way to sign in.
  if (error === "signed_out") return null;
  return (
    <main className="mt-10" role="alert">
      <p className="mb-5 text-[19px] font-extrabold">{errorText(error)}</p>
      <Button onClick={() => void retry()}>Try again</Button>
    </main>
  );
}
