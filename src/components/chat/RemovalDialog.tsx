import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import type { ChatController } from "@/hooks/useChat";
import { describeRemoval } from "@/lib/removal-text";

type Props = {
  actions: ChatController["actions"];
  state: ChatController["state"];
};

export function RemovalDialog({ actions, state }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const text = state.removal
    ? describeRemoval(state.removal.kind, state.userId === 1)
    : null;
  return (
    <AlertDialog.Root
      open={text !== null}
      onOpenChange={(open) => {
        if (!open && !state.removing) actions.cancelRemoval();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/60" />
        <AlertDialog.Popup
          initialFocus={cancelRef}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl border bg-card p-5 text-card-foreground shadow-xl outline-none"
        >
          <div className="space-y-2">
            <AlertDialog.Title className="text-base font-semibold">
              {text?.title}
            </AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-muted-foreground">
              {text?.effect}
            </AlertDialog.Description>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              ref={cancelRef}
              variant="outline"
              className="h-10 cursor-pointer px-4"
              disabled={state.removing}
              onClick={actions.cancelRemoval}
            >
              Annuler
            </Button>
            <Button
              className="h-10 cursor-pointer bg-red-700 px-4 text-white hover:bg-red-800"
              disabled={state.removing}
              onClick={() => void actions.confirmRemoval()}
            >
              {state.removing ? "Suppression..." : text?.action}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
