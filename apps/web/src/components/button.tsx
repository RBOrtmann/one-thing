import type { ComponentProps } from "react";

type Props = ComponentProps<"button"> & {
  /** The main one is lit orange. */
  readonly look?: "plain" | "main";
  /** A round one holds only an icon, so it needs a label. */
  readonly shape?: "normal" | "round" | "large";
};

const shapeLook = { normal: "", round: "size-[46px] !p-0", large: "min-h-[62px] text-[17px] sm:min-h-[70px] sm:text-[19px]" } as const;

/** A button in its well. The class is for the well, which is what takes up room on the page. */
export function Button({ className = "", look = "plain", shape = "normal", ...props }: Props) {
  return (
    <span className={`well ${className}`}>
      <button type="button" data-look={look} className={`key ${shapeLook[shape]}`} {...props} />
    </span>
  );
}
