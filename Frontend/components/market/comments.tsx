'use client';

import { useState } from 'react';
import { MessageCircle, Send, Heart, MessageSquare } from 'lucide-react';
import { useComments } from '@/hooks/use-comments';
import { useWallet } from '@provablehq/aleo-wallet-adaptor-react';
import { cn } from '@/lib/utils';

function formatTimeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

function truncateAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

interface CommentsProps {
  marketId: string;
  compact?: boolean;
}

export function Comments({ marketId, compact = false }: CommentsProps) {
  const { comments, isLoading, postComment, isPosting, postError } = useComments(marketId);
  const { address, connected } = useWallet();
  const [content, setContent] = useState('');
  const [replyingTo, setReplyingTo] = useState<number | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [expanded, setExpanded] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || !address || isPosting) return;
    postComment(
      { walletAddress: address, content: content.trim(), parentId: null },
      { onSuccess: () => { setContent(''); } }
    );
  };

  // Group comments into threads
  const topLevel = comments.filter(c => !c.parent_id);
  const repliesByParent = new Map<number, typeof comments>();
  comments.filter(c => c.parent_id).forEach(r => {
    const existing = repliesByParent.get(r.parent_id!) || [];
    existing.push(r);
    repliesByParent.set(r.parent_id!, existing);
  });

  // In compact mode, show limited comments unless expanded
  const visibleComments = compact && !expanded ? topLevel.slice(0, 3) : topLevel;
  const hasMore = compact && topLevel.length > 3 && !expanded;

  return (
    <div className={cn(
      compact && 'bg-[#0f1114] rounded-xl border border-[#1a1d24] p-3.5'
    )}>
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <MessageCircle className={cn('text-[#0891b2]', compact ? 'w-3.5 h-3.5' : 'w-4 h-4')} />
        <h2 className={cn('font-semibold text-white', compact ? 'text-[13px]' : 'text-[15px]')}>
          Comments
        </h2>
        <span className={cn('text-[#4a4a4e]', compact ? 'text-[11px]' : 'text-[12px]')}>
          ({comments.length})
        </span>
      </div>

      {/* Post form */}
      {connected && address ? (
        <form onSubmit={handleSubmit} className="mb-3">
          {compact ? (
            /* Compact: single-line input + send button */
            <div className="flex gap-2">
              <input
                value={content}
                onChange={(e) => setContent(e.target.value.slice(0, 500))}
                placeholder="Share your thoughts..."
                className="flex-1 rounded-lg px-3 py-2 text-[12px] text-white bg-[#080a0e] border border-[#1a1d24] placeholder:text-[#3a3a3e] focus:outline-none focus:border-[#0891b2]/40 transition-colors"
              />
              <button
                type="submit"
                disabled={!content.trim() || isPosting}
                className={cn(
                  'p-2 rounded-lg transition-colors shrink-0',
                  content.trim() && !isPosting
                    ? 'bg-[#0891b2]/15 text-[#0891b2] border border-[#0891b2]/30 hover:bg-[#0891b2]/25'
                    : 'bg-[#111113] text-[#3a3a3e] border border-[#1a1d24] cursor-not-allowed'
                )}
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            /* Full: textarea */
            <>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value.slice(0, 500))}
                placeholder="Share your thoughts..."
                rows={2}
                className="w-full rounded-lg px-4 py-3 text-[13px] text-white resize-none bg-[#0a0a0a] border border-[#2a2a2e] placeholder:text-[#4a4a4e] focus:outline-none focus:border-[#0891b2]/40 transition-colors"
              />
              <div className="flex items-center justify-between mt-1.5">
                <span className="text-[10px] text-[#3a3a3e] font-mono">{content.length}/500</span>
                <button
                  type="submit"
                  disabled={!content.trim() || isPosting}
                  className={cn(
                    'flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-medium transition-colors',
                    content.trim() && !isPosting
                      ? 'bg-[#0891b2]/15 text-[#0891b2] border border-[#0891b2]/30 hover:bg-[#0891b2]/25'
                      : 'bg-[#111113] text-[#3a3a3e] border border-[#1a1a1e] cursor-not-allowed'
                  )}
                >
                  <Send className="w-3 h-3" />
                  {isPosting ? 'Posting...' : 'Post'}
                </button>
              </div>
            </>
          )}
          {postError && (
            <p className="text-[11px] text-[#ff4d4d] mt-1.5">{(postError as Error).message}</p>
          )}
        </form>
      ) : (
        <div className={cn(
          'mb-3 rounded-lg bg-[#0a0a0a] border border-[#2a2a2e] text-[#4a4a4e] text-center',
          compact ? 'py-2 px-3 text-[11px]' : 'py-3 px-4 text-[13px]'
        )}>
          Connect wallet to comment
        </div>
      )}

      {/* Comments list */}
      {isLoading ? (
        <div className={cn('text-center text-[#3a3a3e]', compact ? 'py-4 text-[11px]' : 'py-8 text-[13px]')}>
          Loading...
        </div>
      ) : comments.length === 0 ? (
        <div className={cn('text-center text-[#4a4a4e]', compact ? 'py-4 text-[11px]' : 'py-8 text-[13px]')}>
          No comments yet. Be the first!
        </div>
      ) : (
        <div className={cn(compact ? 'space-y-2.5' : 'divide-y divide-[#1a1a1e]')}>
          {visibleComments.map((comment) => {
            const userHash = comment.wallet_address.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
            const hue = userHash % 360;
            const replies = repliesByParent.get(comment.id) || [];

            return (
              <div key={comment.id} className={cn(!compact && 'py-4 first:pt-0')}>
                <div className={cn('flex items-start', compact ? 'gap-2' : 'gap-3')}>
                  {/* Avatar */}
                  <div
                    className={cn('rounded-full shrink-0', compact ? 'w-6 h-6 p-[1px]' : 'w-8 h-8 p-[1.5px]')}
                    style={{ background: `linear-gradient(135deg, hsl(${hue}, 70%, 55%), hsl(${(hue + 60) % 360}, 70%, 55%))` }}
                  >
                    <div className="w-full h-full rounded-full bg-[#090909] flex items-center justify-center">
                      <span
                        className={cn('font-bold', compact ? 'text-[7px]' : 'text-[9px]')}
                        style={{ color: `hsl(${hue}, 60%, 70%)` }}
                      >
                        {comment.wallet_address.slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    {/* Name + time */}
                    <div className="flex items-center justify-between mb-0.5">
                      <span className={cn('font-medium text-white', compact ? 'text-[11px]' : 'text-[13px]')}>
                        {truncateAddress(comment.wallet_address)}
                      </span>
                      <span className={cn('text-[#3a3a3e] shrink-0', compact ? 'text-[10px]' : 'text-[11px]')}>
                        {formatTimeAgo(comment.created_at)}
                      </span>
                    </div>

                    {/* Content */}
                    <p className={cn(
                      'text-[#8b8d97] break-words leading-relaxed',
                      compact ? 'text-[11px]' : 'text-[13px]'
                    )}>
                      {comment.content}
                    </p>

                    {/* Actions */}
                    <div className={cn('flex items-center gap-3', compact ? 'mt-1' : 'mt-2')}>
                      <button
                        onClick={() => setReplyingTo(replyingTo === comment.id ? null : comment.id)}
                        className={cn(
                          'flex items-center gap-1 text-[#3a3a3e] hover:text-[#0891b2] transition-colors',
                          compact ? 'text-[10px]' : 'text-[11px]'
                        )}
                      >
                        <MessageSquare className={cn(compact ? 'w-2.5 h-2.5' : 'w-3 h-3')} />
                        {replies.length > 0 && replies.length}
                      </button>
                      <button className={cn(
                        'flex items-center gap-1 text-[#3a3a3e] hover:text-[#ef4444] transition-colors',
                        compact ? 'text-[10px]' : 'text-[11px]'
                      )}>
                        <Heart className={cn(compact ? 'w-2.5 h-2.5' : 'w-3 h-3')} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline reply form */}
                {replyingTo === comment.id && connected && address && (
                  <div className={cn('mt-2 flex gap-2', compact ? 'ml-8' : 'ml-11')}>
                    <input
                      value={replyContent}
                      onChange={(e) => setReplyContent(e.target.value.slice(0, 500))}
                      placeholder="Write a reply..."
                      className={cn(
                        'flex-1 rounded-lg px-3 py-1.5 text-white bg-[#0a0a0a] border border-[#2a2a2e] placeholder:text-[#4a4a4e] focus:outline-none focus:border-[#0891b2]/40',
                        compact ? 'text-[11px]' : 'text-[12px]'
                      )}
                    />
                    <button
                      onClick={() => {
                        if (!replyContent.trim()) return;
                        postComment(
                          { walletAddress: address, content: replyContent.trim(), parentId: comment.id },
                          { onSuccess: () => { setReplyContent(''); setReplyingTo(null); } }
                        );
                      }}
                      disabled={!replyContent.trim() || isPosting}
                      className={cn(
                        'px-2.5 py-1.5 rounded-lg font-medium transition-colors',
                        compact ? 'text-[11px]' : 'text-[12px]',
                        replyContent.trim() && !isPosting
                          ? 'bg-[#0891b2] text-white hover:bg-[#3a7bf0]'
                          : 'bg-[#111113] text-[#3a3a3e] cursor-not-allowed'
                      )}
                    >
                      Reply
                    </button>
                  </div>
                )}

                {/* Replies */}
                {replies.map(reply => {
                  const replyHash = reply.wallet_address.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
                  const replyHue = replyHash % 360;
                  return (
                    <div key={reply.id} className={cn(
                      'mt-2 border-l-2 border-[#1a1a1e]',
                      compact ? 'ml-8 pl-2' : 'ml-11 pl-3'
                    )}>
                      <div className={cn('flex items-start', compact ? 'gap-1.5' : 'gap-2.5')}>
                        <div
                          className={cn('rounded-full shrink-0', compact ? 'w-5 h-5 p-[1px]' : 'w-6 h-6 p-[1px]')}
                          style={{ background: `linear-gradient(135deg, hsl(${replyHue}, 70%, 55%), hsl(${(replyHue + 60) % 360}, 70%, 55%))` }}
                        >
                          <div className="w-full h-full rounded-full bg-[#090909] flex items-center justify-center">
                            <span
                              className={cn('font-bold', compact ? 'text-[6px]' : 'text-[7px]')}
                              style={{ color: `hsl(${replyHue}, 60%, 70%)` }}
                            >
                              {reply.wallet_address.slice(0, 2).toUpperCase()}
                            </span>
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className={cn('font-medium text-white', compact ? 'text-[10px]' : 'text-[12px]')}>
                              {truncateAddress(reply.wallet_address)}
                            </span>
                            <span className={cn('text-[#3a3a3e]', compact ? 'text-[9px]' : 'text-[10px]')}>
                              {formatTimeAgo(reply.created_at)}
                            </span>
                          </div>
                          <p className={cn('text-[#8b8d97] break-words', compact ? 'text-[10px]' : 'text-[12px]')}>
                            {reply.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}

          {/* Show more button */}
          {hasMore && (
            <button
              onClick={() => setExpanded(true)}
              className="w-full py-2 text-[11px] text-[#0891b2] hover:text-white transition-colors font-medium"
            >
              Show all {topLevel.length} comments
            </button>
          )}
        </div>
      )}
    </div>
  );
}
