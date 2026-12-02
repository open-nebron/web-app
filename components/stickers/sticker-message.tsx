'use client';

import React, { useState } from 'react';
import { Reply } from 'lucide-react';
import {
  parseStickerMessageBody,
  type StickerItem,
  type StickerMessagePayload,
} from '@/lib/stickers-api';
import { StickerPicker } from './sticker-picker';

interface StickerMessageProps {
  body: string;
  replyTo?: {
    id: string;
    body: string;
    senderName: string;
    deleted?: boolean;
  };
  onJumpToReply?: () => void;
  onSendStickerBack?: (sticker: StickerItem) => void;
  spaceId?: string | null;
}

export function StickerMessage({
  body,
  replyTo,
  onJumpToReply,
  onSendStickerBack,
  spaceId,
}: StickerMessageProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const parsed: StickerMessagePayload | null = parseStickerMessageBody(body);

  if (!parsed) {
    return (
      <div className="text-xs italic text-muted-foreground px-2 py-1">
        [Sticker]
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1 w-fit max-w-full" data-testid="sticker-message">
        {replyTo && (
          <button
            type="button"
            onClick={onJumpToReply}
            className="text-xs px-2.5 py-1 rounded-lg border-l-2 bg-background/80 border-primary hover:bg-muted text-muted-foreground text-left transition-colors"
          >
            <span className="font-semibold text-[11px] flex items-center gap-1">
              <Reply className="w-3 h-3 rotate-180" />
              <span>{replyTo.senderName}</span>
            </span>
            <span className="line-clamp-1 italic text-[11px]">
              {replyTo.deleted ? '(original message deleted)' : replyTo.body}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          title={`Sticker :${parsed.name}: — click to open sticker picker`}
          className="group relative bg-transparent p-0 border-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer transition-transform hover:scale-[1.03]"
          data-testid={`sticker-message-img-${parsed.stickerId}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={parsed.fileUrl}
            alt={parsed.name}
            loading="lazy"
            className="w-36 h-36 sm:w-44 sm:h-44 object-contain select-none"
          />
        </button>
      </div>

      {onSendStickerBack && (
        <StickerPicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          onSelectSticker={(sticker) => onSendStickerBack(sticker)}
          spaceId={spaceId}
          highlightSticker={parsed}
          title="Send Sticker"
        />
      )}
    </>
  );
}
