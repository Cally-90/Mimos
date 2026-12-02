import { ResetPasswordForm } from '@/components/auth/auth-forms';
export const metadata = { title: 'Redefinir senha' };
export default function ResetPasswordPage() {
  return <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4"><ResetPasswordForm /></main>;
}
