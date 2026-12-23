import { Dialog as Radix } from "radix-ui";
import { useState, type ReactNode } from "react";

type Props = {
  readonly title: string;
  readonly description: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
};

/** The shadcn/ui dialog, restyled with this app's tokens. It is open for as long as it is rendered. */
export function Dialog({ title, description, onClose, children }: Props) {
  const [opener] = useState(() => document.activeElement);
  return (
    <Radix.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-30 bg-ink/70" />
        <Radix.Content
          data-dialog
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener instanceof HTMLElement) opener.focus();
          }}
          className="fixed z-30 top-1/2 left-1/2 flex max-h-[85dvh] w-[calc(100%-2.5rem)] max-w-xl -translate-1/2 flex-col bg-paper p-6 sm:p-8"
        >
          <Radix.Title className="headline text-[34px]">{title}</Radix.Title>
          <Radix.Description className="mt-2 mb-5 text-muted">{description}</Radix.Description>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
