import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { FormErrorSummary, TextInput } from '@/components/ui/Field';
import { useAuth } from '@/context/AuthContext';
import { parseError } from '@/services/api';
import { AuthLayout } from './AuthLayout';
import { loginSchema, type LoginValues } from './schemas';

const DEMO = [
  { label: 'Admin', email: 'admin@projecttemplate.dev' },
  { label: 'Project Manager', email: 'pm@projecttemplate.dev' },
  { label: 'Member', email: 'member@projecttemplate.dev' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [serverError, setServerError] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await login(values.email, values.password);
      const next = params.get('next');
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/', { replace: true });
    } catch (err) {
      setServerError(parseError(err).message);
    }
  });

  const registerHref = params.get('next') ? `/register?next=${encodeURIComponent(params.get('next')!)}` : '/register';

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue to your workspace."
      footer={
        <>
          New to ProjectTemplate? <Link to={registerHref}>Create an account</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate aria-label="Sign in">
        <TextInput
          label="Email"
          type="email"
          autoComplete="email"
          icon={<Mail size={15} />}
          error={errors.email?.message}
          {...register('email')}
        />
        <TextInput
          label="Password"
          type={show ? 'text' : 'password'}
          autoComplete="current-password"
          icon={<Lock size={15} />}
          error={errors.password?.message}
          labelAside={
            <button
              type="button"
              className="btn p-0 border-0 fs-xs text-muted d-inline-flex align-items-center gap-1"
              onClick={() => setShow((s) => !s)}
              aria-pressed={show}
            >
              {show ? <EyeOff size={12} /> : <Eye size={12} />} {show ? 'Hide' : 'Show'}
            </button>
          }
          {...register('password')}
        />
        <Button type="submit" variant="primary" size="lg" block loading={isSubmitting}>
          Sign in
        </Button>
        <FormErrorSummary errors={[errors.email?.message, errors.password?.message]} serverError={serverError} />
      </form>

      <div className="mt-4">
        <div className="d-flex align-items-center gap-2 text-faint fs-xs mb-2">
          <span className="flex-grow-1 divider my-0" /> Demo accounts (password: Password123!) <span className="flex-grow-1 divider my-0" />
        </div>
        <div className="d-flex flex-wrap gap-2 justify-content-center">
          {DEMO.map((d) => (
            <Button
              key={d.email}
              size="sm"
              onClick={() => {
                setValue('email', d.email, { shouldValidate: false });
                setValue('password', 'Password123!', { shouldValidate: false });
              }}
            >
              {d.label}
            </Button>
          ))}
        </div>
      </div>
    </AuthLayout>
  );
}
