import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Ocorreu um erro inesperado ao carregar seus dados.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error?.includes('Quota exceeded')) {
        friendly =
          'O limite diário de uso do banco de dados foi atingido. Tente novamente amanhã.';
      } else if (parsed?.error?.includes('Missing or insufficient permissions')) {
        friendly =
          'Não foi possível validar sua permissão de acesso. Saia da conta e entre novamente.';
      }
    } catch {
      // keep default friendly message
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9FC] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-[16px] border border-[#C4C6CF]/80 p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#FFDAD6] text-[#BF0715] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold text-[#1A1C1E]">
                Algo deu errado
              </h1>
              <p className="text-sm text-[#43474E] leading-relaxed">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] px-4 rounded-[10px] bg-blue-500 hover:bg-blue-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Recarregar aplicativo</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
