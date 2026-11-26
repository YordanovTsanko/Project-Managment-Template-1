import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail, User } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { FormErrorSummary, TextInput } from '@/components/ui/Field';
import { useAuth } from '@/context/AuthContext';
import { parseError } from '@/services/api';
import { AuthLayout } from './AuthLayout';
import { registerSchema, type RegisterValues } from './schemas';

export default function RegisterPage() {
  const { register: signUp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: params.get('email') ?? '', password: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async (v) => {
    setServerError(null);
    try {
      await signUp(v.name, v.email, v.password);
      const next = params.get('next');
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/', { replace: true });
    } catch (err) {
      const e = parseError(err);
      Object.entries(e.fields).forEach(([k, m]) => setError(k as keyof RegisterValues, { message: m }));
      if (e.code === 'CONFLICT') setError('email', { message: 'An account with this email already exists' });
      setServerError(e.message);
    }
  });

  const loginHref = params.get('next') ? `/login?next=${encodeURIComponent(params.get('next')!)}` : '/login';
  const errs = [errors.name?.message, errors.email?.message, errors.password?.message, errors.confirmPassword?.message];

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start organising your team’s work in minutes."
      footer={
        <>
          Already have an account? <Link to={loginHref}>Sign in</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate aria-label="Create account">
        <TextInput label="Full name" autoComplete="name" icon={<User size={15} />} error={errors.name?.message} {...register('name')} />
        <TextInput
          label="Work email"
          type="email"
          autoComplete="email"
          icon={<Mail size={15} />}
          error={errors.email?.message}
          {...register('email')}
        />
        <TextInput
          label="Password"
          type="password"
          autoComplete="new-password"
          icon={<Lock size={15} />}
          hint="At least 8 characters, including a letter and a number."
          error={errors.password?.message}
          {...register('password')}
        />
        <TextInput
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          icon={<Lock size={15} />}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" variant="primary" size="lg" block loading={isSubmitting}>
          Create account
        </Button>
        <FormErrorSummary errors={errs} serverError={serverError} />
      </form>
    </AuthLayout>
  );
}
