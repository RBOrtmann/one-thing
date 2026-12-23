import type { ComponentProps } from "react";

const looks = {
  plain: "border-current hover:bg-ink hover:text-paper",
  main: "border-ink bg-ink text-paper",
} as const;

type Props = ComponentProps<"button"> & { readonly look?: keyof typeof looks };

export function Button({ className = "", look = "plain", ...props }: Props) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-full border-2 px-[22px] py-2 font-semibold disabled:pointer-events-none disabled:opacity-50 ${looks[look]} ${className}`}
      {...props}
    />
  );
}
