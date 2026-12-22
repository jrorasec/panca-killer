import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button } from './ui/Primitives';

interface PWAInstallButtonProps {
  variant?: 'full' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'full',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'compact') {
      return (
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[10px] bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Instalar app</span>
        </button>
      );
    }

    return (
      <Button
        variant="secondary"
        fullWidth
        onClick={() => void install()}
      >
        <Download className="w-4 h-4 text-blue-500" />
        <span>Instalar aplicativo na tela inicial</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === 'compact' ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[10px] bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Instalar app</span>
          </button>
        ) : (
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setShowIOSGuide(true)}
          >
            <Download className="w-4 h-4 text-blue-500" />
            <span>Instalar aplicativo no iPhone</span>
          </Button>
        )}

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1C1E]/40 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-[16px] bg-white border border-[#C4C6CF]/80 p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-install-title"
                  className="text-lg font-semibold text-[#1A1C1E]"
                >
                  Instalar no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar instruções"
                  className="min-w-[36px] min-h-[36px] rounded-[8px] flex items-center justify-center text-[#43474E] hover:bg-[#F4F3F7] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-3 text-sm text-[#43474E] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#F4F3F7] text-[#1A1C1E] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Toque no botão{' '}
                    <strong className="text-[#1A1C1E] inline-flex items-center gap-1">
                      <Share className="w-3.5 h-3.5 inline" /> Compartilhar
                    </strong>{' '}
                    na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#F4F3F7] text-[#1A1C1E] text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Role para baixo e escolha{' '}
                    <strong className="text-[#1A1C1E]">
                      Adicionar à Tela de Início
                    </strong>
                    .
                  </span>
                </li>
              </ol>
              <Button
                variant="primary"
                fullWidth
                onClick={() => setShowIOSGuide(false)}
              >
                Entendi
              </Button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
