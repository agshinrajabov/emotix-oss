'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/client';
import { setCsrfToken } from '@/lib/api/client';
import { Shield, AlertCircle, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { AlertBanner } from '@/components/shared';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/admin-login', { email, password });
      const csrfToken = response.data.data?.csrfToken;
      const user = response.data.data?.user;

      if (!user) {
        setError('Login failed: No user data received');
        setLoading(false);
        return;
      }

      if (csrfToken) {
        setCsrfToken(csrfToken);
      }

      try {
        await api.get('/superadmin/dashboard');
        router.push('/dashboard');
      } catch {
        setError('Access denied. Superadmin role required.');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-ink flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo & Title */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-accent-primary rounded-xl mb-4">
            <Shield className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-paper mb-1">SuperAdmin</h1>
          <p className="text-sm text-stone">Emotix Platform Management</p>
        </div>

        {/* Login Card */}
        <Card className="border-whisper">
          <CardContent className="p-6">
            <form onSubmit={handleLogin} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-ink">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@emotix.com"
                  required
                  className="border-whisper"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-ink">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                  className="border-whisper"
                />
              </div>

              {error && (
                <AlertBanner variant="error">
                  {error}
                </AlertBanner>
              )}

              <Button type="submit" disabled={loading} className="w-full bg-accent-primary hover:bg-accent-hover text-white">
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  'Sign In'
                )}
              </Button>
            </form>

            <div className="mt-5 pt-5 border-t border-whisper">
              <p className="text-xs text-stone text-center">
                Restricted area. Only authorized personnel with superadmin credentials can access.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Test credentials hint — set via createSuperAdmin script */}
      </div>
    </div>
  );
}
