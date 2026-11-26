import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Avatar, Skeleton } from '@/components/ui/Display';
import { FormErrorSummary, TextArea } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { qk } from '@/hooks/queryKeys';
import { errorMessage, parseError } from '@/services/api';
import { taskApi } from '@/services/endpoints';
import type { Comment } from '@/types';
import { timeAgo } from '@/utils/format';

const commentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000, 'Comment is too long (max 5000 characters)'),
});
type CommentValues = z.infer<typeof commentSchema>;

function CommentForm({
  initial = '',
  onSubmit,
  onCancel,
  submitLabel,
}: {
  initial?: string;
  onSubmit: (body: string) => Promise<unknown>;
  onCancel?: () => void;
  submitLabel: string;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CommentValues>({ resolver: zodResolver(commentSchema), defaultValues: { body: initial } });
  const submit = handleSubmit(async (v) => {
    setServerError(null);
    try {
      await onSubmit(v.body);
      reset({ body: '' });
    } catch (err) {
      setServerError(parseError(err).message);
    }
  });
  return (
    <form noValidate onSubmit={submit} aria-label={submitLabel}>
      <TextArea
        rows={3}
        placeholder="Write a comment…  (Ctrl/⌘ + Enter to send)"
        aria-label="Comment"
        error={errors.body?.message}
        wrapperClassName="mb-2"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit();
        }}
        {...register('body')}
      />
      <div className="d-flex justify-content-end gap-2">
        {onCancel && (
          <Button size="sm" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        )}
        <Button size="sm" type="submit" variant="primary" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
      {serverError && <FormErrorSummary errors={[]} serverError={serverError} />}
    </form>
  );
}

export function Comments({ taskId, canModerate }: { taskId: string; canModerate: boolean }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Comment | null>(null);
  const { data, isLoading } = useQuery({ queryKey: qk.comments(taskId), queryFn: () => taskApi.comments(taskId) });
  const refresh = () => qc.invalidateQueries({ queryKey: qk.comments(taskId) });

  const add = useMutation({ mutationFn: (body: string) => taskApi.addComment(taskId, body), onSuccess: refresh });
  const edit = useMutation({
    mutationFn: (v: { id: string; body: string }) => taskApi.updateComment(v.id, v.body),
    onSuccess: () => (refresh(), setEditing(null)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => taskApi.deleteComment(id),
    onSuccess: () => {
      void refresh();
      setDeleting(null);
      toast.success('Comment deleted');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <section aria-labelledby="comments-heading">
      <h3 id="comments-heading" className="section-title">
        <MessageSquare size={15} /> Comments {data ? <span className="text-faint">({data.meta.total})</span> : null}
      </h3>
      {isLoading ? (
        <Skeleton height={60} />
      ) : (
        <div data-testid="comments">
          {data?.items.length === 0 && <p className="text-muted fs-sm">No comments yet. Start the conversation.</p>}
          {data?.items.map((c) => {
            const mine = c.author.id === user?.id;
            return (
              <article key={c.id} className="comment" data-testid="comment">
                <Avatar user={c.author} size="sm" />
                <div className="comment__bubble">
                  <div className="comment__meta">
                    <strong>{c.author.name}</strong>
                    <time className="text-faint fs-xs" dateTime={c.createdAt} title={new Date(c.createdAt).toLocaleString()}>
                      {timeAgo(c.createdAt)}
                    </time>
                    {c.editedAt && <span className="text-faint fs-xs">(edited)</span>}
                    <span className="ms-auto d-flex gap-1">
                      {mine && editing !== c.id && (
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={<Pencil size={13} />}
                          aria-label="Edit comment"
                          tooltip="Edit"
                          onClick={() => setEditing(c.id)}
                        />
                      )}
                      {(mine || canModerate) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          icon={<Trash2 size={13} />}
                          aria-label="Delete comment"
                          tooltip="Delete"
                          onClick={() => setDeleting(c)}
                        />
                      )}
                    </span>
                  </div>
                  {editing === c.id ? (
                    <div className="mt-2">
                      <CommentForm
                        initial={c.body}
                        submitLabel="Save"
                        onCancel={() => setEditing(null)}
                        onSubmit={(body) => edit.mutateAsync({ id: c.id, body })}
                      />
                    </div>
                  ) : (
                    <div className="comment__body">{c.body}</div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <div className="d-flex gap-3 mt-3">
        <Avatar user={user} size="sm" />
        <div className="flex-grow-1">
          <CommentForm submitLabel="Comment" onSubmit={(body) => add.mutateAsync(body)} />
        </div>
      </div>
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete comment?"
        message="This comment will be permanently removed."
        confirmLabel="Delete"
        loading={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </section>
  );
}
