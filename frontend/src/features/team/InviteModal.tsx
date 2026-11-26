import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Info, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Dropdown';
import { Field, FormErrorSummary, TextInput } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { qk } from '@/hooks/queryKeys';
import { parseError } from '@/services/api';
import { workspaceApi } from '@/services/endpoints';
import { emailSchema } from '../auth/schemas';

const schema = z.object({ email: emailSchema, role: z.enum(['manager', 'member']) });
type Values = z.infer<typeof schema>;

export function InviteModal({ open, onClose, workspaceId }: { open: boolean; onClose: () => void; workspaceId: string }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite to workspace"
      description="Invitations expire after 7 days and can only be accepted by the invited email."
    >
      <InviteForm onClose={onClose} workspaceId={workspaceId} />
    </Modal>
  );
}

function InviteForm({ onClose, workspaceId }: { onClose: () => void; workspaceId: string }) {
  const qc = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const [result, setResult] = useState<{ email: string; delivered: boolean; link?: string } | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', role: 'member' } });

  const invite = useMutation({
    mutationFn: (v: Values) => workspaceApi.invite(workspaceId, v),
    onSuccess: (r, v) => {
      void qc.invalidateQueries({ queryKey: qk.invitations(workspaceId) });
      setResult({ email: v.email, delivered: r.delivery.delivered, link: r.devInviteUrl });
    },
    onError: (err) => {
      const e = parseError(err);
      if (e.fields.email) setError('email', { message: e.fields.email });
      else if (e.code === 'CONFLICT') setError('email', { message: e.message });
      setServerError(e.message);
    },
  });

  return (
    <>
      {result ? (
        <div data-testid="invite-result">
          {result.delivered ? (
            <div className="d-flex gap-3 align-items-start">
              <MailCheck className="text-success flex-shrink-0" />
              <p className="mb-0">
                Invitation emailed to <strong>{result.email}</strong>.
              </p>
            </div>
          ) : (
            <>
              <div
                className="d-flex gap-2 align-items-start mb-3 p-3 rounded"
                style={{ background: 'var(--pl-warning-soft)', color: 'var(--pl-warning)' }}
              >
                <Info size={16} className="flex-shrink-0 mt-1" />
                <span className="fs-sm">
                  The invitation for <strong>{result.email}</strong> was created, but <strong>no email was sent</strong> because SMTP is not
                  configured on the server.
                  {result.link ? ' Share this development link instead:' : ' Configure SMTP to deliver invitation emails.'}
                </span>
              </div>
              {result.link && (
                <div className="d-flex gap-2">
                  <input
                    className="input-pl"
                    readOnly
                    value={result.link}
                    aria-label="Invitation link"
                    data-testid="invite-link"
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <Button
                    icon={<Copy size={15} />}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(result.link!);
                        toast.success('Link copied');
                      } catch {
                        toast.error('Copy failed — select the link and copy it manually');
                      }
                    }}
                  >
                    Copy
                  </Button>
                </div>
              )}
            </>
          )}
          <div className="d-flex justify-content-end gap-2 mt-4">
            <Button onClick={() => (reset({ email: '', role: 'member' }), setResult(null))}>Invite another</Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form noValidate onSubmit={handleSubmit((v) => invite.mutateAsync(v).catch(() => undefined))} aria-label="Invite member">
          <TextInput
            label="Email address"
            type="email"
            placeholder="teammate@company.com"
            autoFocus
            error={errors.email?.message}
            {...register('email')}
          />
          <Field label="Role" htmlFor="invite-role" hint="Managers can create projects, manage tasks and invite people.">
            <Controller
              control={control}
              name="role"
              render={({ field }) => (
                <Select
                  id="invite-role"
                  value={field.value}
                  onChange={(v) => field.onChange(v ?? 'member')}
                  options={[
                    { value: 'member', label: 'Member' },
                    { value: 'manager', label: 'Manager' },
                  ]}
                />
              )}
            />
          </Field>
          <div className="d-flex justify-content-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={invite.isPending}>
              Send invitation
            </Button>
          </div>
          <FormErrorSummary errors={[errors.email?.message]} serverError={serverError} />
        </form>
      )}
    </>
  );
}
