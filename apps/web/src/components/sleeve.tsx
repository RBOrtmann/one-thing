import type { Print } from "@one-thing/api/prints";
import { Drawing, groundLook } from "./drawing.tsx";

type Props = { readonly print: Print; readonly hasRecord: boolean; readonly isPlaying: boolean };

/** The print of a completed objective. If it holds sounds, a record slides out and spins while one plays. */
export function Sleeve({ print, hasRecord, isPlaying }: Props) {
  return (
    <div aria-hidden="true" className="relative w-[168px] -rotate-3 sm:w-[184px]">
      {hasRecord && (
        <div data-playing={isPlaying} className="disc absolute top-[7%] left-0 w-full">
          <Drawing name="disc" />
        </div>
      )}
      <div className={`relative ${groundLook[print.ground]}`}>
        <Drawing name={print.drawing} />
      </div>
    </div>
  );
}
