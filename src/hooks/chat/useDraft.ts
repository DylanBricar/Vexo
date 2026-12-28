import { useCallback, useRef, useState, type RefObject } from "react";
import { validateSelectedFile } from "@/lib/message-validation";
import type { Message } from "@/types";

type Options = {
  sessionVersionRef: RefObject<number>;
  showError: (message: string) => void;
  userId: number | null;
};

/** What the user is writing: text, attachment, quoted or edited message. */
export function useDraft({ sessionVersionRef, showError, userId }: Options) {
  const [newMessage, setNewMessage] = useState("");
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const textBeforeEditRef = useRef("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const removeMedia = useCallback(() => {
    setMediaPreview(null);
    setMediaType(null);
  }, []);

  const clearDraft = useCallback(() => {
    setNewMessage("");
    setReplyTo(null);
    removeMedia();
  }, [removeMedia]);

  const resetDraft = useCallback(() => {
    clearDraft();
    setEditingMsg(null);
    textBeforeEditRef.current = "";
  }, [clearDraft]);

  const finishEdit = useCallback(() => {
    setEditingMsg(null);
    setNewMessage(textBeforeEditRef.current);
    textBeforeEditRef.current = "";
  }, []);

  const startEdit = useCallback(
    (message: Message) => {
      if (message.sender_id !== userId || !message.content || message.pending)
        return;
      if (!editingMsg) textBeforeEditRef.current = newMessage;
      setEditingMsg(message);
      setNewMessage(message.content);
      inputRef.current?.focus();
    },
    [editingMsg, newMessage, userId],
  );

  const startReply = useCallback(
    (message: Message) => {
      if (message.pending) return;
      if (editingMsg) finishEdit();
      setReplyTo(message);
      inputRef.current?.focus();
    },
    [editingMsg, finishEdit],
  );

  const cancelAction = useCallback(() => {
    if (editingMsg) finishEdit();
    else setReplyTo(null);
    inputRef.current?.focus();
  }, [editingMsg, finishEdit]);

  const handleFileSelect = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      const validation = validateSelectedFile(file);
      if (!validation.ok) {
        showError(validation.error);
        return;
      }

      const sessionVersion = sessionVersionRef.current;
      const reader = new FileReader();
      reader.onload = () => {
        if (
          sessionVersion !== sessionVersionRef.current ||
          typeof reader.result !== "string"
        )
          return;
        setMediaPreview(reader.result);
        setMediaType(file.type.startsWith("image/") ? "image" : "video");
      };
      reader.onerror = () => showError("Impossible de lire ce fichier");
      reader.readAsDataURL(file);
    },
    [sessionVersionRef, showError],
  );

  const bindComposer = useCallback((element: HTMLTextAreaElement | null) => {
    inputRef.current = element;
  }, []);
  const bindFileInput = useCallback((element: HTMLInputElement | null) => {
    fileInputRef.current = element;
  }, []);
  const bindCameraInput = useCallback((element: HTMLInputElement | null) => {
    cameraInputRef.current = element;
  }, []);
  const openFilePicker = useCallback(() => fileInputRef.current?.click(), []);
  const openCamera = useCallback(() => cameraInputRef.current?.click(), []);

  return {
    newMessage,
    mediaPreview,
    mediaType,
    replyTo,
    editingMsg,
    setNewMessage,
    removeMedia,
    clearDraft,
    resetDraft,
    finishEdit,
    startEdit,
    startReply,
    cancelAction,
    handleFileSelect,
    bindComposer,
    bindFileInput,
    bindCameraInput,
    openFilePicker,
    openCamera,
  };
}

export type Draft = ReturnType<typeof useDraft>;
