"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, Paperclip, SendHorizontal, Smile, X } from "lucide-react";
import { CHAT_MEDIA_ACCEPT, validateChatMediaFile } from "@/lib/cloudinary";
import { readVideoMetadata } from "@/lib/videoCompress";
import {
  MediaPreviewModal,
  type LocalPreviewItem,
} from "@/components/messages/MediaPreviewModal";
import type { MessageReplyRef, UploadProgressItem } from "@/types/chat";

const EMOJI_PALETTE = [
  "😀", "😂", "🥹", "😍", "🥰", "😎", "🤩", "🤔",
  "😅", "😢", "😭", "😡", "🤯", "🥳", "😴", "🤝",
  "👍", "👎", "👏", "🙌", "🙏", "💪", "🔥", "✨",
  "❤️", "💚", "💙", "💯", "🎉", "🚀", "☕", "📸",
];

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
    onStatus: (status: {
      stage: "compressing" | "uploading";
      progress: number;
    }) => void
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
  const [previewItems, setPreviewItems] = useState<LocalPreviewItem[]>([]);
  const [modalSending, setModalSending] = useState(false);
  const [modalStatusLabel, setModalStatusLabel] = useState<string | null>(null);
  const [modalProgress, setModalProgress] = useState(0);
  const [modalError, setModalError] = useState<string | null>(null);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sendingText, setSendingText] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingEmitRef = useRef<number>(0);
  const previewUrlsRef = useRef<string[]>([]);

  previewUrlsRef.current = previewItems.map((i) => i.objectUrl);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      for (const url of previewUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      onTypingChange(false);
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

  const clearPreviewModal = () => {
    setPreviewItems((prev) => {
      for (const item of prev) URL.revokeObjectURL(item.objectUrl);
      return [];
    });
    setModalError(null);
    setModalStatusLabel(null);
    setModalProgress(0);
  };

  const handlePickMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setModalError(null);
    const rawFiles = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (rawFiles.length === 0) return;

    const validVideos: File[] = [];
    const validPhotos: File[] = [];

    for (const file of rawFiles) {
      try {
        const kind = validateChatMediaFile(file);
        if (kind === "video") validVideos.push(file);
        else validPhotos.push(file);
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : "Dosya seçilemedi."
        );
      }
    }

    // Prioritize video preview if a video was selected (1 video at a time for crisp playback & compression)
    if (validVideos.length > 0) {
      const videoFile = validVideos[0];
      const id = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const objectUrl = URL.createObjectURL(videoFile);
      clearPreviewModal();
      setPreviewItems([{ id, kind: "video", file: videoFile, objectUrl }]);

      void readVideoMetadata(videoFile).then((meta) => {
        setPreviewItems((curr) =>
          curr.map((item) =>
            item.id === id ? { ...item, durationSec: meta.durationSec } : item
          )
        );
      });
      return;
    }

    if (validPhotos.length > 0) {
      const items: LocalPreviewItem[] = validPhotos.slice(0, 6).map((file) => ({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "image",
        file,
        objectUrl: URL.createObjectURL(file),
      }));
      clearPreviewModal();
      setPreviewItems(items);
    }
  };

  const handleRemovePreviewItem = (id: string) => {
    setPreviewItems((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.objectUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleConfirmSendMedia = async (caption: string) => {
    if (modalSending || previewItems.length === 0) return;
    setModalSending(true);
    setModalError(null);
    setModalProgress(5);
    onTypingChange(false);

    try {
      const first = previewItems[0];
      if (first.kind === "video") {
        setModalStatusLabel("Video hazırlanıyor...");
        await onSendVideo(first.file, caption, ({ stage, progress }) => {
          setModalProgress(progress);
          setModalStatusLabel(
            stage === "compressing"
              ? `Video sıkıştırılıyor... %${progress}`
              : `Video yükleniyor... %${progress}`
          );
        });
      } else {
        setModalStatusLabel("Fotoğraf yükleniyor...");
        const files = previewItems.map((p) => p.file);
        await onSendPhotos(files, caption, (items) => {
          if (items.length === 0) return;
          const avg = Math.round(
            items.reduce((acc, cur) => acc + cur.progress, 0) / items.length
          );
          setModalProgress(avg);
          setModalStatusLabel(`Fotoğraf yükleniyor... %${avg}`);
        });
      }
      clearPreviewModal();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Medya gönderilemedi."
      );
    } finally {
      setModalSending(false);
    }
  };

  const handleSendText = async () => {
    if (sendingText) return;
    const cleanText = text.trim();
    if (!cleanText) return;

    setSendingText(true);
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
      setSendingText(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSendText();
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
              <p className="text-xs text-[#aebac1] truncate">{replyTo.preview}</p>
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

        {uploadError ? (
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
              disabled={sendingText || modalSending}
              aria-label="Fotoğraf veya video ekle"
              title="Fotoğraf veya video gönder"
              className="w-10 h-10 rounded-full text-[#aebac1] hover:text-[#e9edef] hover:bg-[#222525] flex items-center justify-center transition-colors"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={CHAT_MEDIA_ACCEPT}
              multiple
              onChange={handlePickMedia}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              disabled={sendingText}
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
            onClick={() => void handleSendText()}
            disabled={sendingText || !text.trim()}
            aria-label="Gönder"
            title="Gönder"
            className="w-10 h-10 rounded-full bg-[#25d366] hover:bg-[#20bd5a] disabled:bg-[#222525] disabled:text-[#667781] text-[#111b21] flex items-center justify-center shrink-0 transition-all active:scale-95"
          >
            {sendingText ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <SendHorizontal className="w-4 h-4" strokeWidth={2.3} />
            )}
          </button>
        </div>
      </div>

      {/* Local On-Device Media Preview Modal */}
      <MediaPreviewModal
        items={previewItems}
        sending={modalSending}
        statusLabel={modalStatusLabel}
        progress={modalProgress}
        error={modalError}
        onRemoveItem={handleRemovePreviewItem}
        onCancel={clearPreviewModal}
        onSend={handleConfirmSendMedia}
      />
    </>
  );
}
