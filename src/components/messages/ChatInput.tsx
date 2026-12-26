"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2, Paperclip, SendHorizontal, Smile, X } from "lucide-react";
import { validateImageFile } from "@/lib/cloudinary";
import type { MessageReplyRef, UploadProgressItem } from "@/types/chat";

const EMOJI_PALETTE = [
  "😀", "😂", "🥹", "😍", "🥰", "😎", "🤩", "🤔",
  "😅", "😢", "😭", "😡", "🤯", "🥳", "😴", "🤝",
  "👍", "👎", "👏", "🙌", "🙏", "💪", "🔥", "✨",
  "❤️", "💚", "💙", "💯", "🎉", "🚀", "☕", "📸",
];

interface PendingPhoto {
  id: string;
  file: File;
  previewUrl: string;
}

interface ChatInputProps {
  replyTo: MessageReplyRef | null;
  onCancelReply: () => void;
  onSendText: (text: string) => Promise<void>;
  onSendPhotos: (
    files: File[],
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
  onTypingChange,
}: ChatInputProps) {
  const [text, setText] = useState("");
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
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

  const handlePickPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const rawFiles = Array.from(e.target.files ?? []);
    const validFiles: File[] = [];
    for (const f of rawFiles) {
      try {
        validateImageFile(f);
        validFiles.push(f);
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : "Görsel seçilemedi."
        );
      }
    }
    if (validFiles.length === 0) {
      e.target.value = "";
      return;
    }

    const added: PendingPhoto[] = validFiles.slice(0, 6).map((file) => ({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setPendingPhotos((prev) => [...prev, ...added].slice(0, 6));
    e.target.value = "";
  };

  const removePendingPhoto = (id: string) => {
    setPendingPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleSend = async () => {
    if (sending) return;
    const cleanText = text.trim();
    if (!cleanText && pendingPhotos.length === 0) return;

    setSending(true);
    setUploadError(null);
    setEmojiOpen(false);
    onTypingChange(false);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);

    try {
      if (pendingPhotos.length > 0) {
        const files = pendingPhotos.map((p) => p.file);
        const previews = pendingPhotos.map((p) => p.previewUrl);
        await onSendPhotos(files, cleanText, setUploads);
        for (const url of previews) URL.revokeObjectURL(url);
        setPendingPhotos([]);
        setUploads([]);
        setText("");
      } else {
        setText("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";
        await onSendText(cleanText);
      }
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    } catch (err) {
      setUploads([]);
      setUploadError(
        err instanceof Error ? err.message : "Mesaj veya fotoğraf gönderilemedi."
      );
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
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

      {/* Photo Preview Tray + Upload Progress */}
      {pendingPhotos.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {pendingPhotos.map((photo) => (
              <div
                key={photo.id}
                className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 ring-1 ring-white/15 bg-[#222525]"
              >
                <img
                  src={photo.previewUrl}
                  alt="Önizleme"
                  className="w-full h-full object-cover"
                />
                {!sending ? (
                  <button
                    type="button"
                    onClick={() => removePendingPhoto(photo.id)}
                    aria-label="Fotoğrafı kaldır"
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          {uploads.length > 0 ? (
            <div className="space-y-1">
              {uploads.map((u) => (
                <div key={u.id} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] text-[#8696a0]">
                    <span className="truncate">{u.fileName}</span>
                    <span className="text-[#25d366] font-medium">
                      %{u.progress}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#222525] overflow-hidden">
                    <div
                      className="h-full bg-[#25d366] transition-all duration-150"
                      style={{ width: `${u.progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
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
            disabled={sending}
            aria-label="Fotoğraf ekle"
            title="Fotoğraf gönder"
            className="w-10 h-10 rounded-full text-[#aebac1] hover:text-[#e9edef] hover:bg-[#222525] flex items-center justify-center transition-colors"
          >
            <Paperclip className="w-5 h-5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handlePickPhotos}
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
            placeholder={
              pendingPhotos.length > 0
                ? "Fotoğrafa başlık ekleyin (isteğe bağlı)..."
                : "Bir mesaj yazın"
            }
            className="w-full bg-transparent text-sm text-[#e9edef] placeholder:text-[#8696a0] resize-none focus:outline-none max-h-[120px] leading-5 block"
          />
        </div>

        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={sending || (!text.trim() && pendingPhotos.length === 0)}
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
  );
}
