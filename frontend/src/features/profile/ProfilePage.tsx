import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Avatar, Badge, Card } from '@/components/ui/Display';
import { FormErrorSummary, TextArea, TextInput } from '@/components/ui/Field';
import { ImageUploadButton } from '@/components/ui/Pickers';
import { useAuth } from '@/context/AuthContext';
import { useBreadcrumbs } from '@/layouts/Breadcrumbs';
import { errorMessage, parseError } from '@/services/api';
import { authApi } from '@/services/endpoints';
import { PLATFORM_ROLE_LABEL } from '@/utils/constants';
import { formatDate } from '@/utils/format';
import { passwordSchema, profileSchema, type PasswordValues, type ProfileValues } from '../auth/schemas';

function ProfileForm() {
  const { user, setUser } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user!.name, jobTitle: user!.jobTitle ?? '', bio: user!.bio ?? '' },
  });
  return (
    <form
      noValidate
      aria-label="Edit profile"
      onSubmit={handleSubmit(async (v) => {
        setServerError(null);
        try {
          const u = await authApi.updateProfile(v);
          setUser(u);
          reset({ name: u.name, jobTitle: u.jobTitle, bio: u.bio });
          toast.success('Profile updated');
        } catch (err) {
          setServerError(parseError(err).message);
        }
      })}
    >
      <div className="row g-3">
        <div className="col-12 col-md-6">
          <TextInput label="Full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
        </div>
        <div className="col-12 col-md-6">
          <TextInput
            label="Job title"
            autoComplete="organization-title"
            placeholder="e.g. Product Designer"
            error={errors.jobTitle?.message}
            {...register('jobTitle')}
          />
        </div>
      </div>
      <TextInput label="Email" value={user!.email} disabled readOnly hint="Email changes are not supported in this version." />
      <TextArea label="Bio" rows={3} placeholder="A few words about you" error={errors.bio?.message} {...register('bio')} />
      <div className="d-flex justify-content-end">
        <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
          Save profile
        </Button>
      </div>
      <FormErrorSummary errors={[errors.name?.message, errors.jobTitle?.message, errors.bio?.message]} serverError={serverError} />
    </form>
  );
}

function PasswordForm() {
  const { setSession } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  return (
    <form
      noValidate
      aria-label="Change password"
      onSubmit={handleSubmit(async (v) => {
        setServerError(null);
        try {
          const res = await authApi.changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword });
          setSession(res.user, res.accessToken);
          reset();
          toast.success('Password changed. Other sessions were signed out.');
        } catch (err) {
          const e = parseError(err);
          Object.entries(e.fields).forEach(([k, m]) => setError(k as keyof PasswordValues, { message: m }));
          setServerError(e.message);
        }
      })}
    >
      <input type="text" autoComplete="username" hidden readOnly />
      <TextInput
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register('currentPassword')}
      />
      <div className="row g-3">
        <div className="col-12 col-md-6">
          <TextInput
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="8+ characters with a letter and a number."
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />
        </div>
        <div className="col-12 col-md-6">
          <TextInput
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />
        </div>
      </div>
      <div className="d-flex justify-content-end">
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Change password
        </Button>
      </div>
      <FormErrorSummary
        errors={[errors.currentPassword?.message, errors.newPassword?.message, errors.confirmPassword?.message]}
        serverError={serverError}
      />
    </form>
  );
}

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  useBreadcrumbs([{ label: 'Profile & security' }]);
  const avatar = useMutation({
    mutationFn: authApi.uploadAvatar,
    onSuccess: (u) => (setUser(u), toast.success('Avatar updated')),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const removeAvatar = useMutation({ mutationFn: authApi.removeAvatar, onSuccess: setUser });
  if (!user) return null;
  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <div className="page__header">
        <div>
          <h1 className="page__title">Profile & security</h1>
          <p className="page__subtitle">Manage your personal information and password.</p>
        </div>
      </div>
      <Card className="mb-4">
        <div className="d-flex flex-wrap align-items-center gap-4">
          <Avatar user={user} size="xl" />
          <div className="flex-grow-1">
            <div className="h5 mb-1">{user.name}</div>
            <div className="text-muted fs-sm mb-2">
              {user.email} · Member since {formatDate(user.createdAt)}
            </div>
            <Badge tone="primary">{PLATFORM_ROLE_LABEL[user.role]}</Badge>
          </div>
          <ImageUploadButton
            label="Change avatar"
            onFile={(f) => avatar.mutate(f)}
            loading={avatar.isPending || removeAvatar.isPending}
            hasImage={Boolean(user.avatar)}
            onRemove={() => removeAvatar.mutate()}
          />
        </div>
      </Card>
      <Card title="Profile" className="mb-4">
        <ProfileForm />
      </Card>
      <Card title="Password">
        <PasswordForm />
      </Card>
    </div>
  );
}
