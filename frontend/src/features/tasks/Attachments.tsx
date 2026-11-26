import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { useUploadsEnabled } from '@/hooks/useUploadsEnabled';
import { useAuth } from '@/context/AuthContext';
import { qk } from '@/hooks/queryKeys';
import { errorMessage } from '@/services/api';
import { taskApi } from '@/services/endpoints';
import type { Task } from '@/types';
import { cn, formatBytes, timeAgo } from '@/utils/format';

const ACCEPT = '.png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.log,.csv,.md,.zip,.docx,.xlsx,.pptx';
const MAX_MB = 10;

export function Attachments({ task, canManage, readOnly }: { task: Task; canManage: boolean; readOnly: boolean }) {
  const enabled = useUploadsEnabled();
  const { user } = useAuth();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setTask = (t: Task) => qc.setQueryData(qk.task(task.id), t);
  const upload = useMutation({
    mutationFn: (f: File) => taskApi.addAttachment(task.id, f, setProgress),
    onSuccess: (t) => (setTask(t), toast.success('File attached')),
    onError: (e) => setError(errorMessage(e)),
    onSettled: () => setProgress(null),
  });
  const remove = useMutation({
    mutationFn: (id: string) => taskApi.removeAttachment(task.id, id),
    onSuccess: setTask,
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <section aria-labelledby="attachments-heading" className="mb-4">
      <h3 id="attachments-heading" className="section-title">
        <Paperclip size={15} /> Attachments <span className="text-faint">({task.attachments.length})</span>
      </h3>
      <div className="d-flex flex-column gap-2">
        {task.attachments.map((a) => {
          const uploaderId = typeof a.uploadedBy === 'string' ? a.uploadedBy : a.uploadedBy.id;
          const canRemove = !readOnly && (canManage || uploaderId === user?.id);
          return (
            <div key={a.id} className="attachment">
              <span className="attachment__icon">
                {a.mimeType.startsWith('image/') ? <img src={a.url} alt="" loading="lazy" /> : <FileText size={16} />}
              </span>
              <div className="flex-grow-1 min-w-0">
                <a href={a.url} target="_blank" rel="noopener noreferrer" className="fw-medium d-block truncate">
                  {a.name}
                </a>
                <span className="fs-xs text-muted">
                  {formatBytes(a.size)} · {typeof a.uploadedBy === 'object' ? `${a.uploadedBy.name} · ` : ''}
                  {timeAgo(a.uploadedAt)}
                </span>
              </div>
              <a
                className="btn-pl btn-pl--ghost btn-pl--sm btn-pl--icon"
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Download ${a.name}`}
                data-tooltip="Download"
              >
                <Download size={14} />
              </a>
              {canRemove && (
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  icon={<Trash2 size={14} />}
                  aria-label={`Remove ${a.name}`}
                  tooltip="Remove"
                  loading={remove.isPending && remove.variables === a.id}
                  onClick={() => remove.mutate(a.id)}
                />
              )}
            </div>
          );
        })}
        {!readOnly && (
          <div className={cn('dropzone', !enabled && 'is-disabled')}>
            <Upload size={16} aria-hidden />
            <span className="flex-grow-1">
              {enabled
                ? `Images, PDF, text, CSV, ZIP or Office files up to ${MAX_MB} MB`
                : 'Uploads are disabled: Cloudinary is not configured on the server.'}
            </span>
            <Button size="sm" onClick={() => input.current?.click()} disabled={!enabled} loading={upload.isPending}>
              {progress !== null ? `${progress}%` : 'Upload'}
            </Button>
          </div>
        )}
        {error && <div className="field__error">{error}</div>}
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={ACCEPT}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          if (f.size > MAX_MB * 1024 * 1024) return setError(`File is too large (max ${MAX_MB} MB)`);
          setError(null);
          upload.mutate(f);
        }}
      />
    </section>
  );
}
