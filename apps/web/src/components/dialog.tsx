import { Dialog as Radix } from "radix-ui";
import { useState, type ReactNode } from "react";
import { Device } from "./hardware.tsx";

type Props = {
  readonly title: string;
  readonly description: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
};

/** The shadcn/ui dialog, restyled with this app's tokens. It is open for as long as it is rendered. */
export function Dialog({ title, description, onClose, children }: Props) {
  const [opener] = useState(() => document.activeElement);
  const [section] = useState(() => opener?.closest("section") ?? null);
  return (
    <Radix.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-30 bg-glass/75" />
        <Radix.Content
          data-dialog
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // What was changed may have replaced the button, such as "Choose a track" by "Track options".
            const next = opener?.isConnected === true ? opener : section?.querySelector("button");
            if (next instanceof HTMLElement) next.focus();
          }}
          className="fixed top-1/2 left-1/2 z-30 flex max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-xl -translate-1/2 flex-col rounded-[46px]"
        >
          <Device finish="case" pad={24} className="min-h-0 [--speck-strength:0]" bodyClassName="flex flex-col sm:!p-8">
            <Radix.Title className="title text-[24px]">{title}</Radix.Title>
            <Radix.Description className="mt-2 mb-5 text-sub">{description}</Radix.Description>
            {children}
          </Device>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
