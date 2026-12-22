import React from 'react';
import { LogOut, User as UserIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BottomSheet, Button } from './ui/Primitives';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileSheetProps {
  open: boolean;
  onClose: () => void;
}

export const ProfileSheet: React.FC<ProfileSheetProps> = ({ open, onClose }) => {
  const { db, isTestMode, signOut } = useApp();

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Perfil e configurações"
      subtitle="Informações da conta"
    >
      <div className="space-y-6">
        <div className="rounded-[12px] bg-[#F4F3F7] p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-[#1A1C1E] text-white flex items-center justify-center shrink-0">
            <UserIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#1A1C1E] truncate">
              {db.user?.name ?? 'Usuário'}
            </p>
            <p className="text-xs text-[#43474E] truncate">
              {db.user?.email ?? '—'}
            </p>
            <p className="text-[11px] text-[#74777F] mt-0.5">
              {isTestMode
                ? 'Modo de teste (dados locais)'
                : db.user?.authMethod === 'google'
                ? 'Conta Google'
                : 'Acesso por e-mail'}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#C4C6CF]/50 space-y-2.5">
          <PWAInstallButton variant="full" />
          <Button
            variant="secondary"
            fullWidth
            onClick={() => {
              onClose();
              void signOut();
            }}
          >
            <LogOut className="w-4 h-4" />
            <span>Sair da conta</span>
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
};
