import React, { useState } from 'react';
import {
  CalendarSync,
  CheckCircle2,
  ListChecks,
  Loader2,
  Mail,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button, ErrorNotice } from '../components/ui/Primitives';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const AuthScreen: React.FC = () => {
  const {
    signInWithGoogle,
    sendEmailSignInLink,
    completeEmailLinkSignIn,
    cancelPendingEmailLink,
    enterTestMode,
    pendingEmailLinkPrompt,
    authError,
    clearAuthError,
    storageCorruptedError,
    resetAppData,
    clearStorageCorruptionNotice,
  } = useApp();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);
  const [submittingEmail, setSubmittingEmail] = useState(false);

  const handleGoogleClick = async () => {
    clearAuthError();
    setSubmittingGoogle(true);
    try {
      await signInWithGoogle();
    } finally {
      setSubmittingGoogle(false);
    }
  };

  const handleSendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Informe um endereço de e-mail válido.');
      return;
    }
    setEmailError(null);
    setSubmittingEmail(true);
    try {
      const res = await sendEmailSignInLink(trimmed);
      if (res.ok) {
        setLinkSentTo(trimmed);
      }
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleConfirmEmailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Informe o mesmo e-mail utilizado para solicitar o link.');
      return;
    }
    setEmailError(null);
    setSubmittingEmail(true);
    try {
      await completeEmailLinkSignIn(trimmed);
    } finally {
      setSubmittingEmail(false);
    }
  };

  const busy = submittingGoogle || submittingEmail;

  return (
    <div className="min-h-screen bg-[#FAF9FC] flex flex-col justify-between px-4 py-8 sm:px-8">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-3">
        <span className="text-xl font-bold tracking-tight text-[#1A1C1E]">
          Pança Killer
        </span>
        <PWAInstallButton variant="compact" />
      </div>

      <main className="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-y-6 lg:gap-x-8 lg:gap-y-5 items-center">
        <div className="lg:col-span-6 lg:row-start-1 lg:self-end">
          <h1 className="text-3xl sm:text-4xl font-bold text-[#1A1C1E] leading-tight tracking-tight">
            Bora perder a banha.
          </h1>
        </div>

        <section className="lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:row-span-2 lg:self-center">
          <div className="bg-white rounded-[16px] border border-[#C4C6CF]/80 p-6 sm:p-8 max-w-md mx-auto lg:ml-auto">
            {storageCorruptedError && (
              <div className="mb-5">
                <ErrorNotice
                  message={storageCorruptedError}
                  actionLabel="Tentar novamente"
                  onAction={() => {
                    clearStorageCorruptionNotice();
                    resetAppData();
                  }}
                />
              </div>
            )}

            {authError && (
              <div className="mb-5">
                <ErrorNotice message={authError} />
              </div>
            )}

            {pendingEmailLinkPrompt ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-semibold text-[#1A1C1E]">
                    Confirmar e-mail de acesso
                  </h2>
                  <p className="text-sm text-[#43474E] mt-1">
                    Você abriu o link em outro navegador ou dispositivo. Digite o mesmo e-mail para concluir o acesso.
                  </p>
                </div>

                <form onSubmit={handleConfirmEmailLink} className="space-y-3" noValidate>
                  <div>
                    <label
                      htmlFor="confirm-email"
                      className="block text-sm font-medium text-[#1A1C1E] mb-1.5"
                    >
                      E-mail
                    </label>
                    <input
                      id="confirm-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailError) setEmailError(null);
                      }}
                      placeholder="voce@exemplo.com"
                      disabled={busy}
                      className="w-full min-h-[44px] px-3.5 rounded-[10px] border border-[#C4C6CF] bg-[#F4F3F7] text-sm text-[#1A1C1E] placeholder:text-[#74777F] focus:outline-none focus:border-blue-500 focus:bg-white disabled:opacity-60"
                    />
                    {emailError && (
                      <p className="text-xs text-[#BF0715] mt-1.5">{emailError}</p>
                    )}
                  </div>
                  <Button type="submit" fullWidth disabled={busy}>
                    {submittingEmail ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Mail className="w-4 h-4" />
                    )}
                    <span>{submittingEmail ? 'Confirmando...' : 'Concluir acesso'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    fullWidth
                    disabled={busy}
                    onClick={cancelPendingEmailLink}
                  >
                    Cancelar
                  </Button>
                </form>
              </div>
            ) : (
              <>
                <h2 className="text-xl font-semibold text-[#1A1C1E]">Acessar conta</h2>
                <p className="text-sm text-[#43474E] mt-1">
                  Entre para iniciar sua configuração ou continuar seu programa atual.
                </p>

                <div className="mt-6 space-y-4">
                  <Button
                    variant="secondary"
                    fullWidth
                    disabled={busy}
                    onClick={handleGoogleClick}
                    className="justify-center font-semibold"
                  >
                    {submittingGoogle ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                    )}
                    <span>
                      {submittingGoogle ? 'Conectando...' : 'Continuar com Google'}
                    </span>
                  </Button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-[#C4C6CF]/70" />
                    <span className="px-3 text-xs text-[#74777F]">ou acesse por e-mail</span>
                    <div className="flex-grow border-t border-[#C4C6CF]/70" />
                  </div>

                  {!linkSentTo ? (
                    <form onSubmit={handleSendLink} className="space-y-3" noValidate>
                      <div>
                        <label
                          htmlFor="auth-email"
                          className="block text-sm font-medium text-[#1A1C1E] mb-1.5"
                        >
                          E-mail
                        </label>
                        <input
                          id="auth-email"
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (emailError) setEmailError(null);
                          }}
                          placeholder="voce@exemplo.com"
                          disabled={busy}
                          className="w-full min-h-[44px] px-3.5 rounded-[10px] border border-[#C4C6CF] bg-[#F4F3F7] text-sm text-[#1A1C1E] placeholder:text-[#74777F] focus:outline-none focus:border-blue-500 focus:bg-white disabled:opacity-60"
                        />
                        {emailError && (
                          <p className="text-xs text-[#BF0715] mt-1.5">{emailError}</p>
                        )}
                      </div>
                      <Button type="submit" fullWidth disabled={busy}>
                        {submittingEmail ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Mail className="w-4 h-4" />
                        )}
                        <span>
                          {submittingEmail ? 'Enviando...' : 'Enviar link de acesso'}
                        </span>
                      </Button>
                    </form>
                  ) : (
                    <div className="rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/70 p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#008253] shrink-0 mt-0.5" />
                        <div className="text-sm text-[#1A1C1E]">
                          <p className="font-semibold text-[#1A1C1E]">Link enviado</p>
                          <p className="text-[#43474E] mt-0.5 leading-relaxed">
                            Enviamos um link de acesso sem senha para{' '}
                            <strong className="text-[#1A1C1E]">{linkSentTo}</strong>. Abra sua caixa de entrada (ou spam) e toque no link para entrar.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button
                          variant="secondary"
                          fullWidth
                          disabled={busy}
                          onClick={async () => {
                            clearAuthError();
                            setSubmittingEmail(true);
                            try {
                              await sendEmailSignInLink(linkSentTo);
                            } finally {
                              setSubmittingEmail(false);
                            }
                          }}
                        >
                          <span>{submittingEmail ? 'Reenviando...' : 'Reenviar link'}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          fullWidth
                          disabled={busy}
                          onClick={() => {
                            setLinkSentTo(null);
                            clearAuthError();
                          }}
                        >
                          Alterar e-mail
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#C4C6CF]/60 space-y-2">
                    <Button
                      type="button"
                      variant="ghost"
                      fullWidth
                      disabled={busy}
                      onClick={enterTestMode}
                    >
                      Entrar em modo de teste
                    </Button>
                    <p className="text-[11px] text-center text-[#74777F] leading-snug">
                      Acesso temporário local com dados de exemplo, sem login Google ou e-mail.
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        <div className="lg:col-span-6 lg:row-start-2 lg:self-start space-y-5">
          <p className="text-base text-[#43474E] leading-relaxed max-w-xl">
            Organize sua rotina semanal em treinos alternados, registre cada sessão em
            segundos e revise suas metas conforme sua percepção real de esforço.
          </p>

          <ul className="space-y-3.5 pt-2 text-sm text-[#1A1C1E]">
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-[10px] bg-white border border-[#C4C6CF]/70 text-[#1A1C1E] flex items-center justify-center shrink-0">
                <ListChecks className="w-4 h-4" />
              </span>
              <span className="leading-snug pt-1">
                Orientação passo a passo de execução e cuidados para cada movimento.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-[10px] bg-white border border-[#C4C6CF]/70 text-[#1A1C1E] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span className="leading-snug pt-1">
                Progressão semanal condicionada ao cumprimento das metas e esforço.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-8 h-8 rounded-[10px] bg-white border border-[#C4C6CF]/70 text-[#1A1C1E] flex items-center justify-center shrink-0">
                <CalendarSync className="w-4 h-4" />
              </span>
              <span className="leading-snug pt-1">
                Calendário flexível com dias de descanso preservados e reagendamento simples.
              </span>
            </li>
          </ul>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-[#74777F] flex flex-wrap items-center justify-between gap-2">
        <span>Pança Killer</span>
        <span>Acompanhamento de exercícios com peso corporal</span>
      </footer>
    </div>
  );
};
