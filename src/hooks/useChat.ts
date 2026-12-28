import { useCallback, useEffect, useRef, useState } from "react";
import { JSON_HEADERS } from "@/hooks/chat/constants";
import { useChatSync } from "@/hooks/chat/useChatSync";
import { useDraft } from "@/hooks/chat/useDraft";
import { useMessages } from "@/hooks/chat/useMessages";
import { useNotice } from "@/hooks/chat/useNotice";
import { useRemoval } from "@/hooks/chat/useRemoval";
import { useScreenshotNotice } from "@/hooks/chat/useScreenshotNotice";
import { useSending } from "@/hooks/chat/useSending";
import { useTheme } from "@/hooks/chat/useTheme";

const EMPTY_BODY = "{}";

export function useChat() {
  const [userId, setUserId] = useState<number | null>(null);
  const [userLabel, setUserLabel] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const sessionVersionRef = useRef(0);
  const stopActivityRef = useRef<(() => void) | null>(null);
  const beaconSentRef = useRef(false);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const canBypass = userId === 1;

  const { error, holdError, showError } = useNotice();
  const { theme, toggleTheme } = useTheme();
  const session = { sessionVersionRef, showError, userId };
  const store = useMessages(session);
  const draft = useDraft(session);
  const { clearMessages, receiveMessages } = store;
  const { resetDraft, setNewMessage } = draft;
  const removal = useRemoval({ sessionVersionRef, showError, store });
  const { cancelRemoval } = removal;

  const resetSession = useCallback(() => {
    sessionVersionRef.current++;
    stopActivityRef.current?.();
    clearMessages();
    resetDraft();
    cancelRemoval();
    setUserId(null);
    setUserLabel("");
    setPassword("");
    setLightboxSrc(null);
  }, [cancelRemoval, clearMessages, resetDraft]);

  const expireSession = useCallback(() => {
    resetSession();
    showError("Ta session a expiré. Reconnecte-toi.");
  }, [resetSession, showError]);

  const sync = useChatSync({
    ...session,
    onExpired: expireSession,
    receiveMessages,
    stopActivityRef,
  });
  const { notifyTyping, stopTyping } = sync;
  const sending = useSending({ ...session, draft, stopTyping, store });
  useScreenshotNotice({ enabled: Boolean(userId) && !canBypass, showError });

  const handleInputChange = useCallback(
    (value: string) => {
      setNewMessage(value);
      notifyTyping();
    },
    [notifyTyping, setNewMessage],
  );

  useEffect(() => {
    if (!userId) return;
    const disconnect = () => {
      if (beaconSentRef.current) return;
      beaconSentRef.current = true;
      stopActivityRef.current?.();
      const sent = navigator.sendBeacon(
        "/api/disconnect",
        new Blob([EMPTY_BODY], { type: "application/json" }),
      );
      if (!sent) {
        // The page is closing: nobody is left to read a failure message.
        void fetch("/api/disconnect", {
          method: "POST",
          headers: JSON_HEADERS,
          body: EMPTY_BODY,
          keepalive: true,
        }).catch(() => undefined);
      }
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) resetSession();
    };
    window.addEventListener("pagehide", disconnect);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", disconnect);
      window.removeEventListener("pageshow", restore);
      beaconSentRef.current = false;
    };
  }, [resetSession, userId]);

  const handleLogin = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    holdError("");
    const refuse = (message: string) => {
      holdError(message);
      passwordRef.current?.focus();
      passwordRef.current?.select();
    };
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as {
        error?: string;
        userId?: number;
        label?: string;
      };
      if (!response.ok || !data.userId || typeof data.label !== "string") {
        refuse(data.error || "Mot de passe incorrect");
        return;
      }
      beaconSentRef.current = false;
      setUserId(data.userId);
      setUserLabel(data.label);
      setPassword("");
    } catch {
      refuse("Connexion impossible. Vérifie ton réseau puis réessaie.");
    } finally {
      setLoading(false);
    }
  }, [holdError, loading, password]);

  const handleDisconnect = useCallback(async () => {
    if (beaconSentRef.current) return;
    beaconSentRef.current = true;
    stopActivityRef.current?.();
    try {
      const response = await fetch("/api/disconnect", {
        method: "POST",
        headers: JSON_HEADERS,
        body: EMPTY_BODY,
        keepalive: true,
      });
      if (!response.ok) throw new Error("Déconnexion refusée");
    } catch {
      showError("La déconnexion distante a échoué");
    } finally {
      resetSession();
    }
  }, [resetSession, showError]);

  const closeLightbox = useCallback(() => setLightboxSrc(null), []);
  const bindPassword = useCallback((element: HTMLInputElement | null) => {
    passwordRef.current = element;
  }, []);

  return {
    state: {
      userId,
      userLabel,
      password,
      loading,
      error,
      lightboxSrc,
      theme,
      canBypass,
      messages: store.messages,
      messageById: store.messageById,
      newMsgIds: store.newMsgIds,
      hasMore: store.hasMore,
      loadingMore: store.loadingMore,
      hasUnseen: store.hasUnseen,
      newMessage: draft.newMessage,
      mediaPreview: draft.mediaPreview,
      mediaType: draft.mediaType,
      replyTo: draft.replyTo,
      editingMsg: draft.editingMsg,
      savingEdit: sending.savingEdit,
      otherOnline: sync.otherOnline,
      otherTyping: sync.otherTyping,
      otherLabel: sync.otherLabel,
      connectionLost: sync.connectionLost,
      removal: removal.removal,
      removing: removal.removing,
    },
    actions: {
      setPassword,
      setLightboxSrc,
      closeLightbox,
      toggleTheme,
      handleInputChange,
      handleLogin,
      handleDisconnect,
      loadMore: store.loadMore,
      retryMedia: store.retryMedia,
      jumpToEnd: store.jumpToEnd,
      sendMessage: sending.sendMessage,
      retryMessage: sending.retryMessage,
      discardFailed: removal.discardFailed,
      askRemoval: removal.askRemoval,
      cancelRemoval,
      confirmRemoval: removal.confirmRemoval,
      startEdit: draft.startEdit,
      startReply: draft.startReply,
      cancelAction: draft.cancelAction,
      removeMedia: draft.removeMedia,
      handleFileSelect: draft.handleFileSelect,
      openFilePicker: draft.openFilePicker,
      openCamera: draft.openCamera,
    },
    bindings: {
      bindPassword,
      bindMessagesEnd: store.bindMessagesEnd,
      bindFileInput: draft.bindFileInput,
      bindCameraInput: draft.bindCameraInput,
      bindComposer: draft.bindComposer,
    },
  };
}

export type ChatController = ReturnType<typeof useChat>;
