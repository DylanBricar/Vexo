/* eslint-disable react-hooks/refs -- callback ref is intentionally exposed by useChat */
import { MessageRow } from "@/components/chat/MessageRow";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ChatController } from "@/hooks/useChat";

type Props = {
  actions: ChatController["actions"];
  bindings: ChatController["bindings"];
  state: ChatController["state"];
};

export function MessageList({ actions, bindings, state }: Props) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ScrollArea className="chat-bg min-h-0 flex-1">
        <section
          aria-label="Messages"
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          className="mx-auto max-w-2xl space-y-3 px-3 py-3 sm:px-4"
        >
          {state.hasMore && (
            <div className="flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void actions.loadMore()}
                disabled={state.loadingMore}
                className="min-h-8 text-xs text-muted-foreground"
              >
                {state.loadingMore
                  ? "Chargement..."
                  : "Charger les messages précédents"}
              </Button>
            </div>
          )}
          {state.messages.length === 0 && !state.hasMore && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Aucun message
            </p>
          )}
          {state.messages.map((message) => (
            <MessageRow
              key={message.id}
              message={message}
              actions={actions}
              state={state}
            />
          ))}
          {state.otherTyping && (
            <div
              className="flex justify-start"
              aria-label={`${state.otherLabel} écrit`}
              role="status"
            >
              <div className="flex items-center gap-1.5 rounded-2xl bg-muted px-4 py-3">
                {[
                  "[animation-delay:0ms]",
                  "[animation-delay:150ms]",
                  "[animation-delay:300ms]",
                ].map((delayClass) => (
                  <span
                    key={delayClass}
                    className={`size-1.5 animate-bounce rounded-full bg-muted-foreground/60 motion-reduce:animate-none ${delayClass}`}
                  />
                ))}
              </div>
            </div>
          )}
          <div ref={bindings.bindMessagesEnd} aria-hidden="true" />
        </section>
      </ScrollArea>
      {state.hasUnseen && (
        <Button
          onClick={actions.jumpToEnd}
          className="absolute bottom-3 left-1/2 h-9 -translate-x-1/2 cursor-pointer px-4 shadow-lg"
        >
          Nouveaux messages
        </Button>
      )}
    </div>
  );
}
