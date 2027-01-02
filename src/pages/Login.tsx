import React, { useState, useEffect } from 'react';
import { auth, isConfigured } from '../firebase';
import { Button } from '../components/Button';
import { AlertTriangle, ArrowRight, Mail, Lock, Eye, EyeOff, FileText } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const navigate = useNavigate();

  useEffect(() => {
    if (auth.currentUser) {
      navigate('/');
    }
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await auth.signInWithEmailAndPassword(email.trim(), password);
      navigate('/');
    } catch (err: any) {
      console.error(err);
      setError('Invalid email or password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center app-canvas p-4 relative overflow-hidden"
      style={{
        backgroundImage: 'radial-gradient(rgba(100, 116, 139, 0.16) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }}
    >
      <div className="w-full max-w-[400px] animate-in fade-in slide-in-from-bottom-3 duration-300">
        {/* Main Flat Card */}
        <div className="bg-white dark:bg-[#151922] border border-slate-200/90 dark:border-[#232a38] rounded-3xl shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] dark:shadow-none overflow-hidden">
          {/* Subtle Royal Indigo Top Hairline */}
          <div className="h-1 w-full bg-indigo-600 dark:bg-indigo-500" />

          <div className="p-7 sm:p-8">
            {/* Brand Header */}
            <div className="flex flex-col items-center text-center mb-7">
              <div className="h-16 w-16 rounded-2xl border border-slate-200/90 dark:border-[#232a38] overflow-hidden mb-4 shadow-xs">
                <img
                  src="/logo-light.png"
                  alt="Khabarly Logo"
                  className="h-full w-full object-cover dark:hidden"
                />
                <img
                  src="/logo-dark.png"
                  alt="Khabarly Logo"
                  className="h-full w-full object-cover hidden dark:block"
                />
              </div>

              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.16em] bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/25 mb-2.5">
                Admin Portal
              </span>

              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                Sign in to Khabarly
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Manage daily meals, deposits &amp; monthly billing
              </p>
            </div>

            {!isConfigured && (
              <div className="mb-5 p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-800 dark:text-amber-300">
                  Update Firebase environment variables before signing in.
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 px-3.5 py-3 rounded-xl mb-5 text-xs border border-rose-200/80 dark:border-rose-500/25 font-medium flex items-center gap-2"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 pl-10 pr-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:bg-white dark:focus:bg-[#0d1017] focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500 outline-none transition-all text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                    placeholder="admin@example.com"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 pl-10 pr-10 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:bg-white dark:focus:bg-[#0d1017] focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-500 outline-none transition-all text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
                    placeholder="Enter your password"
                    minLength={6}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                isLoading={loading}
                className="group w-full h-11 mt-2 text-sm font-semibold"
              >
                <span>Sign In</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Button>
            </form>
          </div>

          {/* Subtle Card Footer */}
          <div className="px-7 py-3.5 bg-slate-50/80 dark:bg-[#0d1017]/60 border-t border-slate-200/70 dark:border-[#232a38] flex items-center justify-center">
            <Link
              to="/reports"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>View Public Monthly Report</span>
            </Link>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400 dark:text-slate-500 mt-5">
          Khabarly · Smart Mess &amp; Meal Ledger
        </p>
      </div>
    </div>
  );
};
