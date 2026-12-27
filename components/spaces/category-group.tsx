'use client';

import React from 'react';
import { ChevronDown, ChevronRight, GripVertical, Plus } from 'lucide-react';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { MuteDuration, SpaceCategory, SpaceChannel } from '@/lib/spaces-api';
import { useSpacesStore } from '@/lib/spaces-store';
import { ChannelItem } from './channel-item';

interface CategoryGroupProps {
  category: SpaceCategory;
  channels: SpaceChannel[];
  activeChannelId?: string;
  canManageChannels: boolean;
  canManageRoles: boolean;
  mutedChannelIds?: Set<string>;
  onSelectChannel: (channel: SpaceChannel) => void;
  onAddChannel: (categoryId: string) => void;
  onOpenChannelSettings: (channel: SpaceChannel) => void;
  onMuteChannel?: (channelId: string, duration: MuteDuration) => void;
}

export function CategoryGroup({
  category,
  channels,
  activeChannelId,
  canManageChannels,
  canManageRoles,
  mutedChannelIds,
  onSelectChannel,
  onAddChannel,
  onOpenChannelSettings,
  onMuteChannel,
}: CategoryGroupProps) {
  const isCollapsed = useSpacesStore((s) => Boolean(s.collapsedCategories[category.id]));
  const toggleCategoryCollapsed = useSpacesStore((s) => s.toggleCategoryCollapsed);
  const unreadByChannel = useSpacesStore((s) => s.unreadByChannel);
  const mentionsByChannel = useSpacesStore((s) => s.mentionsByChannel);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `cat:${category.id}`,
    data: { type: 'category', categoryId: category.id },
    disabled: !canManageChannels,
  });

  const sortableStyle: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  return (
    <div ref={setNodeRef} style={sortableStyle} className="space-y-1">
      <div className="group/cat flex items-center justify-between px-1.5 py-1 text-[11px] font-semibold tracking-wider text-muted-foreground">
        <div className="flex items-center gap-0.5 min-w-0 flex-1">
          {canManageChannels && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Reorder ${category.name}`}
              className="opacity-0 group-hover/cat:opacity-100 focus:opacity-100 cursor-grab active:cursor-grabbing text-muted-foreground/60 hover:text-foreground -ml-1 shrink-0"
            >
              <GripVertical className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleCategoryCollapsed(category.id)}
            aria-expanded={!isCollapsed}
            className="flex items-center gap-2 hover:text-foreground transition-colors flex-1 text-left min-w-0"
          >
            {isCollapsed ? (
              <ChevronRight className="w-3 h-3 shrink-0" />
            ) : (
              <ChevronDown className="w-3 h-3 shrink-0" />
            )}
            <span className="truncate uppercase">{category.name}</span>
            <span className="flex-1 h-px bg-border/60" />
          </button>
        </div>

        {canManageChannels && (
          <button
            type="button"
            onClick={() => onAddChannel(category.id)}
            aria-label={`Add channel to ${category.name}`}
            className="p-0.5 rounded hover:bg-accent hover:text-foreground transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {!isCollapsed && (
        <SortableContext
          items={channels.map((ch) => `ch:${ch.id}`)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-0.5">
            {channels.map((ch) => (
              <ChannelItem
                key={ch.id}
                channel={ch}
                isActive={ch.id === activeChannelId}
                canManage={canManageChannels || canManageRoles}
                draggable={canManageChannels}
                unreadCount={unreadByChannel[ch.id] || 0}
                mentionCount={mentionsByChannel[ch.id] || 0}
                isMuted={mutedChannelIds?.has(ch.id) || false}
                onSelect={onSelectChannel}
                onOpenSettings={onOpenChannelSettings}
                onMuteChannel={onMuteChannel}
              />
            ))}
          </div>
        </SortableContext>
      )}
    </div>
  );
}
