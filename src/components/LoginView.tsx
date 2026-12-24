import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react';

interface LoginViewProps {
  onSignIn: (email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  loading: boolean;
  error: string;
  notice: string;
}

export function LoginView({
  onSignIn,
  onResetPassword,
  loading,
  error,
  notice,
}: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetMode, setResetMode] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    if (resetMode) {
      await onResetPassword(cleanEmail);
      return;
    }
    if (!password) return;
    await onSignIn(cleanEmail, password);
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col">
      <header className="w-full max-w-[1280px] mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">
          Kuvend
        </span>
        <span className="text-xs text-[#64748B] whitespace-nowrap shrink-0">
          Qasje e mbyllur · Pa regjistrim publik
        </span>
      </header>

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-6 pb-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-2xl p-8 lg:p-12 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#0F6A4A] mb-3">
                Facebook · Instagram · WhatsApp · AI
              </p>
              <h1
                className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-[#0F172A] leading-tight mb-3"
                style={{ textWrap: 'balance' }}
              >
                {resetMode ? 'Rivendos fjalëkalimin' : 'Hyr në Kuvend'}
              </h1>
              <p className="text-sm text-[#475569] leading-relaxed max-w-[46ch] mb-8">
                {resetMode
                  ? 'Shkruani email-in e autorizuar nga Super Admin për të marrë lidhjen e rivendosjes së fjalëkalimit.'
                  : 'Vendosni email-in dhe fjalëkalimin tuaj. Llogaritë e bizneseve dhe abonimet krijohen vetëm nga Super Admin.'}
              </p>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 max-w-md">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium text-[#334155] mb-1.5">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="emri@biznesi.com"
                      className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F6A4A]/20 focus:border-[#0F6A4A]"
                    />
                  </div>
                </div>

                {!resetMode ? (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="login-password" className="block text-xs font-medium text-[#334155]">
                        Fjalëkalimi
                      </label>
                      <button
                        type="button"
                        onClick={() => setResetMode(true)}
                        className="text-xs font-medium text-[#0F6A4A] hover:underline cursor-pointer"
                      >
                        Harruat fjalëkalimin?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#F8FAFC] border border-[#E4E7EC] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#0F6A4A]/20 focus:border-[#0F6A4A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'Fshih fjalëkalimin' : 'Shfaq fjalëkalimin'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                ) : null}

                {error ? (
                  <div className="px-3.5 py-2.5 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg leading-relaxed">
                    {error}
                  </div>
                ) : null}

                {notice ? (
                  <div className="px-3.5 py-2.5 text-xs text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg leading-relaxed">
                    {notice}
                  </div>
                ) : null}

                <div className="pt-1 flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F6A4A] rounded-lg hover:bg-[#0B553B] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6A4A] focus-visible:ring-offset-2"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    {loading
                      ? 'Po përpunohet...'
                      : resetMode
                        ? 'Dërgo lidhjen'
                        : 'Hyr'}
                  </button>
                  {resetMode ? (
                    <button
                      type="button"
                      onClick={() => setResetMode(false)}
                      className="px-4 py-2.5 text-sm font-medium text-[#475569] border border-[#E4E7EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
                    >
                      Kthehu
                    </button>
                  ) : null}
                </div>
              </form>
            </div>

            <div className="mt-8 pt-5 border-t border-[#E4E7EC] flex items-center gap-2 text-xs text-[#64748B]">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Pa regjistrim publik — llogaritë hapen vetëm nga Super Admin.</span>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#E4E7EC] bg-[#1E293B] min-h-[320px] lg:min-h-[540px]">
            <img
              src="/src/assets/images/login_workspace_visual_1798104212748.jpg"
              alt="Hapësirë moderne pune për menaxhimin e porosive dhe mesazheve"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/20 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-8 text-white">
              <p className="text-xs text-white/80 mb-2">Automatizim inteligjent shitjesh</p>
              <p className="font-display text-xl font-medium leading-snug max-w-md">
                Nga mesazhi i parë te porosia e strukturuar në sekonda, me kontroll të plotë të kuotave.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
