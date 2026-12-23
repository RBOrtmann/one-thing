import type { ComponentProps } from "react";

const looks = {
  plain: "border-edge hover:border-ink",
  main: "border-ink bg-ink font-medium text-chassis",
} as const;

type Props = ComponentProps<"button"> & { readonly look?: keyof typeof looks };

export function Button({ className = "", look = "plain", ...props }: Props) {
  return (
    <button
      type="button"
      className={`min-h-11 rounded-[5px] border px-[18px] py-2 disabled:cursor-default disabled:opacity-60 ${looks[look]} ${className}`}
      {...props}
    />
  );
}
