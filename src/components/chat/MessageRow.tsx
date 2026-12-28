import {
  CheckIcon,
  CloseIcon,
  EditIcon,
  ReplyIcon,
} from "@/components/chat/ChatIcons";
import { MessageMedia } from "@/components/chat/MessageMedia";
import type { ChatController } from "@/hooks/useChat";
import {
  formatMessageTimestamp,
  splitMessageLinks,
} from "@/lib/message-format";
import type { Message } from "@/types";

type Props = {
  actions: ChatController["actions"];
  message: Message;
  state: ChatController["state"];
};

export function MessageRow({ actions, message, state }: Props) {
  if (message.media_type === "system") return <SystemRow message={message} />;
  const isMine = message.sender_id === state.userId;
  const isNew = state.newMsgIds.has(message.id);
  const isStored = !message.pending && !message.failure;
  return (
    <article
      className={`group flex ${isMine ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`relative max-w-[88%] rounded-2xl px-3.5 py-2 sm:max-w-[80%] sm:px-4 ${bubbleClass(isMine, isNew)} ${message.pending ? "opacity-80" : ""}`}
      >
        <QuotedMessage message={message} isMine={isMine} state={state} />
        <MessageMedia actions={actions} message={message} />
        {message.content && <MessageText content={message.content} />}
        <MessageStatus message={message} isMine={isMine} isNew={isNew} />
        {isStored && (
          <MessageActions
            actions={actions}
            deletesForBoth={state.userId === 1}
            disabled={state.savingEdit}
            isMine={isMine}
            message={message}
          />
        )}
        {message.failure && <FailedSend actions={actions} message={message} />}
      </div>
    </article>
  );
}

function bubbleClass(isMine: boolean, isNew: boolean): string {
  if (isNew) return isMine ? "msg-gold-mine" : "msg-gold-other";
  return isMine
    ? "bg-primary text-primary-foreground"
    : "bg-muted text-foreground";
}

function SystemRow({ message }: { message: Message }) {
  return (
    <article className="flex justify-center">
      <div className="max-w-[92%] rounded-full bg-muted px-4 py-2 text-center text-xs text-foreground italic">
        <p>{message.content}</p>
        <time
          dateTime={message.created_at}
          className="mt-0.5 block text-[11px] not-italic"
        >
          {formatMessageTimestamp(message.created_at)}
        </time>
      </div>
    </article>
  );
}

function QuotedMessage({
  isMine,
  message,
  state,
}: { isMine: boolean } & Omit<Props, "actions">) {
  if (!message.reply_to) return null;
  const quoted = state.messageById.get(message.reply_to);
  const tone = isMine
    ? "border-primary-foreground/50 bg-primary-foreground/10"
    : "border-muted-foreground/50 bg-background/50";
  if (!quoted)
    return (
      <p
        className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-xs italic ${tone}`}
      >
        Message indisponible
      </p>
    );
  return (
    <div className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-xs ${tone}`}>
      <span className="font-semibold">
        {quoted.sender_id === state.userId ? "Toi" : state.otherLabel}
      </span>
      <p className="max-w-[200px] truncate">
        {quoted.content || (quoted.has_media ? "Média" : "...")}
      </p>
    </div>
  );
}

function MessageText({ content }: { content: string }) {
  return (
    <p className="text-base break-words whitespace-pre-wrap sm:text-sm">
      {splitMessageLinks(content).map((part, index) =>
        part.kind === "link" ? (
          <a
            key={`${part.value}-${index}`}
            href={part.value}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all underline hover:opacity-80"
          >
            {part.value}
          </a>
        ) : (
          <span key={`${part.value}-${index}`}>{part.value}</span>
        ),
      )}
    </p>
  );
}

function MessageStatus({
  isMine,
  isNew,
  message,
}: {
  isMine: boolean;
  isNew: boolean;
  message: Message;
}) {
  const showsReceipt = isMine && !isNew && !message.pending && !message.failure;
  return (
    <div
      className={`mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] ${isMine ? "justify-end" : ""}`}
    >
      {message.edited && <span className="italic opacity-80">modifié</span>}
      {message.pending && <span className="italic">Envoi...</span>}
      <time dateTime={message.created_at} className="opacity-80">
        {formatMessageTimestamp(message.created_at)}
      </time>
      {showsReceipt && (
        <span title={message.is_read ? "Lu" : "Envoyé"}>
          <CheckIcon
            double={message.is_read}
            className={`size-3.5 ${message.is_read ? "text-blue-400 dark:text-blue-700" : "opacity-70"}`}
          />
          <span className="sr-only">
            {message.is_read ? "Message lu" : "Message envoyé"}
          </span>
        </span>
      )}
    </div>
  );
}

function FailedSend({ actions, message }: Omit<Props, "state">) {
  return (
    <div
      role="alert"
      className="mt-2 flex flex-wrap items-center justify-end gap-2 rounded-lg bg-red-700 px-2 py-1.5 text-xs text-white"
    >
      <span className="mr-auto">{message.failure}</span>
      <button
        type="button"
        onClick={() => actions.retryMessage(message)}
        className="min-h-8 cursor-pointer rounded-md px-2 font-semibold underline focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
      >
        Réessayer
      </button>
      <button
        type="button"
        onClick={() => actions.discardFailed(message)}
        className="min-h-8 cursor-pointer rounded-md px-2 underline focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
      >
        Abandonner
      </button>
    </div>
  );
}

/** Below the text on touch screens, floating above the bubble with a mouse. */
function MessageActions({
  actions,
  deletesForBoth,
  disabled,
  isMine,
  message,
}: {
  deletesForBoth: boolean;
  disabled: boolean;
  isMine: boolean;
} & Omit<Props, "state">) {
  return (
    <div
      className={`mt-1 flex gap-1 sm:mouse:absolute sm:mouse:-top-3 sm:mouse:z-10 sm:mouse:mt-0 sm:mouse:opacity-0 sm:mouse:transition-opacity sm:mouse:group-focus-within:opacity-100 sm:mouse:group-hover:opacity-100 ${isMine ? "justify-end sm:mouse:-left-2" : "sm:mouse:-right-2"}`}
    >
      <ActionButton
        label="Répondre"
        disabled={disabled}
        onClick={() => actions.startReply(message)}
      >
        <ReplyIcon className="size-3.5" />
      </ActionButton>
      {isMine && message.content && (
        <ActionButton
          label="Modifier"
          disabled={disabled}
          onClick={() => actions.startEdit(message)}
        >
          <EditIcon className="size-3.5" />
        </ActionButton>
      )}
      <ActionButton
        label={deletesForBoth ? "Supprimer pour vous deux" : "Masquer pour toi"}
        destructive
        onClick={() =>
          actions.askRemoval({ kind: "message", messageId: message.id })
        }
      >
        <CloseIcon className="size-3.5" />
      </ActionButton>
    </div>
  );
}

function ActionButton({
  children,
  destructive = false,
  disabled = false,
  label,
  onClick,
}: {
  children: React.ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
}) {
  const tone = destructive
    ? "sm:mouse:bg-red-700 sm:mouse:text-white sm:mouse:hover:bg-red-800"
    : "sm:mouse:bg-foreground sm:mouse:text-background sm:mouse:hover:bg-foreground/85";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex size-8 cursor-pointer disabled:cursor-wait disabled:opacity-50 items-center justify-center rounded-full border border-current/30 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none sm:mouse:border-transparent sm:mouse:shadow-sm ${tone}`}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
