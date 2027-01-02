import { DropdownMenu } from "radix-ui";
import { useRef } from "react";
import { Button } from "./button.tsx";
import { Device, Icon } from "./hardware.tsx";

export type TrackChange = "rename" | "rest" | "choose";

const changes: readonly { readonly change: TrackChange; readonly name: string }[] = [
  { change: "rename", name: "Rename" },
  { change: "rest", name: "Let it rest" },
  { change: "choose", name: "Change track" },
];

/** What can be done with the track, behind one button. */
export function TrackMenu({ onChoose }: { readonly onChoose: (change: TrackChange) => void }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const chosen = useRef<TrackChange | null>(null);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button ref={trigger} shape="round" aria-label="Track options">
          <Icon name="more" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          side="top"
          sideOffset={10}
          className="z-20 flex rounded-[31px]"
          onCloseAutoFocus={(event) => {
            // The dialog opens only once the button has the focus again, because that is where it goes when it closes.
            event.preventDefault();
            trigger.current?.focus();
            if (chosen.current !== null) onChoose(chosen.current);
            chosen.current = null;
          }}
        >
          <Device finish="case" radius={24} pad={8} className="[--speck-strength:0]">
            {changes.map(({ change, name }) => (
              <DropdownMenu.Item
                key={change}
                onSelect={() => {
                  chosen.current = change;
                }}
                className="flex min-h-11 cursor-pointer items-center rounded-2xl px-4.5 font-semibold outline-none data-highlighted:bg-line"
              >
                {name}
              </DropdownMenu.Item>
            ))}
          </Device>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
