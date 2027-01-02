import type { ReactNode } from "react";
import { Device } from "./hardware.tsx";

/** A slim device for a line or two, with something to do or somewhere to go beside it. */
export function Plate({ children }: { readonly children: ReactNode }) {
  return (
    <Device finish="case" radius={30} pad={18} className="[--speck-strength:0]" bodyClassName="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 !px-6">
      {children}
    </Device>
  );
}
