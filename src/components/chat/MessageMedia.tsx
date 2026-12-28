/* eslint-disable @next/next/no-img-element -- decrypted data URL, nothing to optimize */
import type { ChatController } from "@/hooks/useChat";
import type { Message } from "@/types";

type Props = {
  actions: ChatController["actions"];
  message: Message;
};

export function MessageMedia({ actions, message }: Props) {
  const { media } = message;
  if (!media)
    return message.has_media ? (
      <MissingMedia {...{ actions, message }} />
    ) : null;
  if (message.media_type === "video")
    return (
      <video
        src={media}
        controls
        className="mb-1 max-h-64 max-w-full rounded-lg"
        playsInline
        preload="metadata"
        aria-label="Vidéo envoyée"
      />
    );
  if (message.media_type !== "image") return null;
  return (
    <button
      type="button"
      className="mb-1 block cursor-zoom-in rounded-lg focus-visible:ring-3 focus-visible:ring-ring/70 focus-visible:outline-none"
      onClick={() => actions.setLightboxSrc(media)}
      aria-label="Agrandir l'image envoyée"
    >
      <img
        src={media}
        alt="Image envoyée"
        className="max-h-64 max-w-full rounded-lg object-contain"
        loading="lazy"
        decoding="async"
      />
    </button>
  );
}

function MissingMedia({ actions, message }: Props) {
  if (message.mediaFailed)
    return (
      <div className="flex flex-wrap items-center gap-2 py-1 text-xs">
        <span role="status">Média indisponible</span>
        <button
          type="button"
          onClick={() => actions.retryMedia(message.id)}
          className="min-h-8 cursor-pointer rounded-md px-2 font-semibold underline focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
        >
          Réessayer
        </button>
      </div>
    );
  return (
    <div className="flex items-center gap-2 py-2 text-xs" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
      Chargement du média...
    </div>
  );
}
