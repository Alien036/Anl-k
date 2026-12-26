"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Paperclip, SendHorizontal, Smile, X } from "lucide-react";
import { validateMediaFile } from "@/services/mediaService";
import {
  MediaPreviewModal,
  type PendingMediaItem,
} from "@/components/messages/MediaPreviewModal";
import type { MessageReplyRef, UploadProgressItem } from "@/types/chat";

const EMOJI_PALETTE = [
  "😀", "😂", "🥹", "😍", "🥰", "😎", "🤩", "🤔",
  "😅", "😢", "😭", "😡", "🤯", "🥳", "😴", "🤝",
  "👍", "👎", "👏", "🙌", "🙏", "💪", "🔥", "✨",
  "❤️", "💚", "💙", "💯", "🎉", "🚀", "☕", "📸",
];

const MEDIA_ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";

interface ChatInputProps {
  replyTo: MessageReplyRef | null;
  onCancelReply: () => void;
  onSendText: (text: string) => Promise<void>;
  onSendPhotos: (
    files: File[],
    caption: string,
    onProgress: (items: UploadProgressItem[]) => void
  ) => Promise<void>;
  onSendVideo: (
    file: File,
    caption: string,
    onProgress: (items: UploadProgressItem[]) => void
  ) => Promise<void>;
  onTypingChange: (isTyping: boolean) => void;
}

export function ChatInput({
  replyTo,
  onCancelReply,
  onSendText,
  onSendPhotos,
  onSendVideo,
  onTypingChange,
}: ChatInputProps) {
  const [text, setText] = useState("");
  const [pendingMedia, setPendingMedia] = useState<PendingMediaItem[]>([]);
  const [modalCaption, setModalCaption] = useState("");
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const pendingMediaRef = useRef<PendingMediaItem[]>([]);

  useEffect(() => {
    pendingMediaRef.current = pendingMedia;
  }, [pendingMedia]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      onTypingChange(false);
      for (const item of pendingMediaRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [onTypingChange]);

  const emitTyping = () => {
    const now = Date.now();
    if (now - lastTypingEmitRef.current > 1800) {
      lastTypingEmitRef.current = now;
      onTypingChange(true);
    }
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      onTypingChange(false);
    }, 3000);
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    if (e.target.value.trim()) {
      emitTyping();
    } else {
      onTypingChange(false);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setText((prev) => `${prev}${emoji}`);
    emitTyping();
    textareaRef.current?.focus();
  };

  const clearPendingMedia = useCallback(() => {
    setPendingMedia((prev) => {
      for (const item of prev) {
        URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
    setModalCaption("");
    setUploads([]);
    setUploadError(null);
  }, []);

  const handlePickMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const rawFiles = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (rawFiles.length === 0) return;

    const validImages: File[] = [];
    let validVideo: File | null = null;
    let firstError: string | null = null;

    for (const f of rawFiles) {
      try {
        const kind = validateMediaFile(f);
        if (kind === "video") {
          if (!validVideo) validVideo = f;
        } else {
          validImages.push(f);
        }
      } catch (err) {
        if (!firstError) {
          firstError =
            err instanceof Error ? err.message : "Dosya seçilemedi.";
        }
      }
    }

    if (firstError && !validVideo && validImages.length === 0) {
      setUploadError(firstError);
      return;
    }

    // Revoke any previous pending previews before opening the new preview modal
    setPendingMedia((prev) => {
      for (const item of prev) {
        URL.revokeObjectURL(item.previewUrl);
      }
      if (validVideo) {
        return [
          {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: "video",
            file: validVideo,
            previewUrl: URL.createObjectURL(validVideo),
          },
        ];
      }
      return validImages.slice(0, 6).map((file) => ({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "image",
        file,
        previewUrl: URL.createObjectURL(file),
      }));
    });

    setModalCaption(text.trim());
    if (firstError) {
      setUploadError(firstError);
    }
  };

  const removePendingItem = (id: string) => {
    setPendingMedia((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleSendPendingMedia = async () => {
    if (sending || pendingMedia.length === 0) return;
    const cleanCaption = modalCaption.trim();

    setSending(true);
    setUploadError(null);
    setEmojiOpen(false);
    onTypingChange(false);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);

    try {
      const first = pendingMedia[0];
      if (first.kind === "video") {
        await onSendVideo(first.file, cleanCaption, setUploads);
      } else {
        const files = pendingMedia.map((p) => p.file);
        await onSendPhotos(files, cleanCaption, setUploads);
      }

      clearPendingMedia();
      setText("");
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    } catch (err) {
      setUploads([]);
      setUploadError(
        err instanceof Error ? err.message : "Medya gönderilemedi."
      );
    } finally {
      setSending(false);
    }
  };

  const handleSendTextOnly = async () => {
    if (sending) return;
    const cleanText = text.trim();
    if (!cleanText) return;

    setSending(true);
    setUploadError(null);
    setEmojiOpen(false);
    onTypingChange(false);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);

    try {
      setText("");
      if (textareaRef.current) textareaRef.current.style.height = "auto";
      await onSendText(cleanText);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Mesaj gönderilemedi."
      );
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSendTextOnly();
    }
  };

  return (
    <>
      <div className="relative z-10 border-t border-[#262727] bg-[#161717] px-3 sm:px-4 py-2.5 safe-bottom shrink-0 space-y-2">
        {/* Emoji Popover */}
        {emojiOpen ? (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setEmojiOpen(false)}
            />
            <div className="absolute bottom-16 left-3 z-30 w-72 p-3 rounded-2xl bg-[#222525] border border-[#323636] shadow-2xl animate-fade-in">
              <div className="grid grid-cols-8 gap-1">
                {EMOJI_PALETTE.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleInsertEmoji(emoji)}
                    className="w-8 h-8 rounded-lg hover:bg-[#2a2c2c] text-lg flex items-center justify-center transition-transform active:scale-90"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : null}

        {/* Reply Banner */}
        {replyTo ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#222525] border-l-[3px] border-[#25d366]">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#25d366]">
                {replyTo.senderName} yanıtlanıyor
              </p>
              <p className="text-xs text-[#aebac1] truncate">
                {replyTo.preview}
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              className="p-1 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#2a2c2c]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : null}

        {uploadError && pendingMedia.length === 0 ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
            <span>{uploadError}</span>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="p-0.5 rounded-full hover:bg-rose-500/20"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {/* Main Composer Row */}
        <div className="flex items-end gap-2">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              aria-label="Fotoğraf veya video ekle"
              title="Fotoğraf veya video gönder"
              className="w-10 h-10 rounded-full text-[#aebac1] hover:text-[#e9edef] hover:bg-[#222525] flex items-center justify-center transition-colors"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={MEDIA_ACCEPT}
              multiple
              onChange={handlePickMedia}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              disabled={sending}
              aria-label="Emoji seç"
              title="Emoji"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                emojiOpen
                  ? "bg-[#222525] text-[#25d366]"
                  : "text-[#aebac1] hover:text-[#e9edef] hover:bg-[#222525]"
              }`}
            >
              <Smile className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 bg-[#222525] border border-[#2f3232] focus-within:border-[#25d366]/60 rounded-full px-4 py-2 transition-colors">
            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              placeholder="Bir mesaj yazın"
              className="w-full bg-transparent text-sm text-[#e9edef] placeholder:text-[#8696a0] resize-none focus:outline-none max-h-[120px] leading-5 block"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleSendTextOnly()}
            disabled={sending || !text.trim()}
            aria-label="Gönder"
            title="Gönder"
            className="w-10 h-10 rounded-full bg-[#25d366] hover:bg-[#20bd5a] disabled:bg-[#222525] disabled:text-[#667781] text-[#111b21] flex items-center justify-center shrink-0 transition-all active:scale-95"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <SendHorizontal className="w-4 h-4" strokeWidth={2.3} />
            )}
          </button>
        </div>
      </div>

      {/* Local Pre-Send Media Preview Modal */}
      <MediaPreviewModal
        items={pendingMedia}
        caption={modalCaption}
        onCaptionChange={setModalCaption}
        sending={sending}
        uploads={uploads}
        error={uploadError}
        onRemoveItem={removePendingItem}
        onCancel={clearPendingMedia}
        onSend={() => void handleSendPendingMedia()}
      />
    </>
  );
}
