import React from 'react';

interface ExerciseIllustrationProps {
  exerciseId: string;
  pose?: 'thumb' | 'start' | 'end';
  className?: string;
  unstyled?: boolean;
}

/**
 * Custom anatomical line illustrations in charcoal (#1A1C1E) and terracotta accent (#E05A47)
 * for all 9 bodyweight exercises: thumbnail, initial position, and final position.
 */
export const ExerciseIllustration: React.FC<ExerciseIllustrationProps> = ({
  exerciseId,
  pose = 'thumb',
  className = 'w-14 h-14',
  unstyled = false,
}) => {
  const strokeMain = '#1A1C1E';
  const strokeSoft = '#74777F';
  const accent = '#E05A47';

  const normalizePoseId = (id: string): string => {
    switch (id) {
      case 'agachamento_com_apoio':
        return 'agachamento';
      case 'afundo_com_apoio':
        return 'afundo';
      case 'ponte_de_gluteos':
        return 'ponte-gluteos';
      case 'flexao_na_parede':
      case 'flexao_inclinada':
      case 'flexao_de_bracos':
        return 'flexao';
      case 'abdominal_adaptado':
        return 'abdominal';
      case 'abdominal_reverso':
      case 'abdominal_reverso_adaptado':
        return 'abdominal-reverso';
      case 'prancha_frontal':
      case 'prancha_frontal_adaptada':
        return 'prancha-frontal';
      case 'prancha_lateral':
      case 'prancha_lateral_adaptada':
        return 'prancha-lateral';
      case 'marcha_estacionaria':
      case 'marcha_leve':
      case 'caminhada_leve':
        return 'caminhada_leve';
      default:
        return id;
    }
  };

  const renderPose = () => {
    switch (normalizePoseId(exerciseId)) {
      case 'agachamento':
        if (pose === 'start') {
          return (
            <g>
              <line x1="16" y1="68" x2="64" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="40" cy="18" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="40" y1="23" x2="40" y2="44" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="40" y1="28" x2="52" y2="35" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
              <line x1="40" y1="44" x2="36" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="40" y1="44" x2="45" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="16" y1="68" x2="64" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="38" cy="27" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="36" y1="32" x2="29" y2="49" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="35" y1="35" x2="53" y2="35" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M29 49 L46 49 L43 67" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M22 36 L22 45" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M19 42 L22 46 L25 42" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );

      case 'flexao':
        if (pose === 'start') {
          return (
            <g>
              <line x1="12" y1="64" x2="68" y2="64" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="57" cy="34" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="52" y1="37" x2="18" y2="59" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="50" y1="38" x2="52" y2="63" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="18" y1="59" x2="15" y2="63" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="12" y1="64" x2="68" y2="64" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="58" cy="48" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="53" y1="50" x2="17" y2="60" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M49 51 L45 58 L52 63" fill="none" stroke={strokeMain} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M58 34 L58 41" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M55 38 L58 42 L61 38" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );

      case 'abdominal':
        if (pose === 'start') {
          return (
            <g>
              <line x1="12" y1="62" x2="68" y2="62" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="20" cy="55" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="25" y1="57" x2="44" y2="59" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M44 59 L53 45 L61 61" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="27" y1="56" x2="34" y2="49" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="12" y1="62" x2="68" y2="62" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="33" cy="39" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <path d="M35 44 Q39 54 44 59" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M44 59 L53 45 L61 61" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="36" y1="45" x2="45" y2="42" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M22 44 Q25 36 28 35" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );

      case 'prancha-frontal':
        if (pose === 'start') {
          return (
            <g>
              <line x1="10" y1="62" x2="70" y2="62" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="58" cy="43" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="53" y1="46" x2="17" y2="57" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M52 47 L52 61 L59 61" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="17" y1="57" x2="14" y2="61" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="10" y1="62" x2="70" y2="62" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="58" cy="43" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="53" y1="46" x2="17" y2="57" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M52 47 L52 61 L59 61" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="17" y1="57" x2="14" y2="61" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="24" y1="40" x2="46" y2="40" stroke={accent} strokeWidth="2.2" strokeDasharray="3 3" strokeLinecap="round" />
          </g>
        );

      case 'afundo':
        if (pose === 'start') {
          return (
            <g>
              <line x1="14" y1="68" x2="66" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="40" cy="18" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="40" y1="23" x2="40" y2="44" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="40" y1="44" x2="37" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="40" y1="44" x2="44" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="14" y1="68" x2="66" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="38" cy="25" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="38" y1="30" x2="38" y2="48" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M38 48 L53 48 L53 67" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M38 48 L27 61 L19 66" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="48" y1="40" x2="58" y2="40" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );

      case 'ponte-gluteos':
        if (pose === 'start') {
          return (
            <g>
              <line x1="12" y1="62" x2="68" y2="62" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="19" cy="56" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="24" y1="58" x2="45" y2="59" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M45 59 L54 45 L62 61" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="12" y1="62" x2="68" y2="62" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="19" cy="56" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <path d="M24 58 L52 43 L61 61" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M41 54 L41 45" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M38 48 L41 44 L44 48" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );

      case 'abdominal-reverso':
        if (pose === 'start') {
          return (
            <g>
              <line x1="12" y1="62" x2="68" y2="62" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="19" cy="56" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="24" y1="58" x2="46" y2="59" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M46 59 L55 46 L63 54" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="12" y1="62" x2="68" y2="62" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="19" cy="56" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <path d="M24 58 L41 55 Q46 52 42 42 L34 40" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M51 44 Q45 36 39 36" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );

      case 'prancha-lateral':
        if (pose === 'start') {
          return (
            <g>
              <line x1="10" y1="64" x2="70" y2="64" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="24" cy="48" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="27" y1="52" x2="60" y2="60" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M28 53 L28 63 L22 63" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="10" y1="64" x2="70" y2="64" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="23" cy="36" r="4.5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="26" y1="40" x2="61" y2="62" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M27 42 L27 63 L21 63" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="30" y1="41" x2="36" y2="27" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );

      case 'elevacao_de_panturrilhas':
        return (
          <g>
            <line x1="14" y1="68" x2="66" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="40" cy={pose === 'start' ? 20 : 14} r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="40" y1={pose === 'start' ? 25 : 19} x2="40" y2={pose === 'start' ? 46 : 41} stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1={pose === 'start' ? 46 : 41} x2="37" y2={pose === 'start' ? 67 : 62} stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1={pose === 'start' ? 46 : 41} x2="43" y2={pose === 'start' ? 67 : 62} stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="37" y1={pose === 'start' ? 67 : 62} x2="44" y2="67" stroke={strokeMain} strokeWidth="2.3" strokeLinecap="round" />
            {pose !== 'start' && (
              <>
                <path d="M54 58 L54 47" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
                <path d="M51 50 L54 46 L57 50" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
          </g>
        );

      case 'elevacao_de_bracos':
        return (
          <g>
            <line x1="16" y1="68" x2="64" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="40" cy="20" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="40" y1="25" x2="40" y2="46" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="46" x2="36" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="46" x2="44" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            {pose === 'start' ? (
              <>
                <line x1="40" y1="29" x2="31" y2="44" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="40" y1="29" x2="49" y2="44" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
              </>
            ) : (
              <>
                <line x1="40" y1="29" x2="26" y2="14" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="40" y1="29" x2="54" y2="14" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
                <path d="M23 30 Q20 22 24 17" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
                <path d="M57 30 Q60 22 56 17" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
              </>
            )}
          </g>
        );

      case 'retracao_escapular':
      case 'alongamento_peitoral':
        return (
          <g>
            <line x1="16" y1="68" x2="64" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="40" cy="20" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="40" y1="25" x2="40" y2="46" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="46" x2="36" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="46" x2="44" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M40 30 L26 36 L22 31" fill="none" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M40 30 L54 36 L58 31" fill="none" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            {pose !== 'start' && (
              <>
                <path d="M28 24 L21 24" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
                <path d="M52 24 L59 24" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
              </>
            )}
          </g>
        );

      case 'elevacao_alternada_de_joelhos_sentado':
        return (
          <g>
            <line x1="16" y1="68" x2="64" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <path d="M24 38 L24 52 L40 52 M24 52 L24 67 M39 52 L39 67" fill="none" stroke={strokeSoft} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="32" cy="24" r="4.8" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="32" y1="29" x2="31" y2="49" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M31 49 L44 50 L46 67" fill="none" stroke={strokeMain} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            {pose !== 'start' && (
              <>
                <path d="M31 49 L45 40 L52 54" fill="none" stroke={strokeMain} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M55 44 L55 36" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
              </>
            )}
          </g>
        );

      case 'caminhada_leve':
        return (
          <g>
            <line x1="14" y1="68" x2="66" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="40" cy="18" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="40" y1="23" x2="38" y2="44" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M39 28 L50 36" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M39 28 L28 38" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            {pose === 'start' ? (
              <>
                <line x1="38" y1="44" x2="34" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
                <line x1="38" y1="44" x2="43" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              </>
            ) : (
              <>
                <path d="M38 44 L48 53 L46 67" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M38 44 L29 56 L24 66" fill="none" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M54 50 L62 50" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
              </>
            )}
          </g>
        );

      case 'rotacao_de_ombros':
      case 'rotacao_de_tronco':
      case 'mobilidade_de_tornozelos':
        return (
          <g>
            <line x1="16" y1="68" x2="64" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="40" cy="20" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="40" y1="25" x2="40" y2="46" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="46" x2="35" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="46" x2="45" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="30" x2="29" y2="39" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="40" y1="30" x2="51" y2="39" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            <path
              d={
                exerciseId === 'mobilidade_de_tornozelos'
                  ? 'M49 62 A6 6 0 1 1 55 56'
                  : 'M26 30 A14 8 0 0 1 54 30'
              }
              fill="none"
              stroke={accent}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        );

      case 'polichinelo':
      default:
        if (pose === 'start') {
          return (
            <g>
              <line x1="16" y1="68" x2="64" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
              <circle cx="40" cy="18" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
              <line x1="40" y1="23" x2="40" y2="45" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="40" y1="27" x2="34" y2="42" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
              <line x1="40" y1="27" x2="46" y2="42" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
              <line x1="40" y1="45" x2="37" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="40" y1="45" x2="43" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          );
        }
        return (
          <g>
            <line x1="16" y1="68" x2="64" y2="68" stroke={strokeSoft} strokeWidth="2" strokeLinecap="round" />
            <circle cx="40" cy="18" r="5" fill="none" stroke={strokeMain} strokeWidth="2.5" />
            <line x1="40" y1="23" x2="40" y2="45" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M40 28 L27 14" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M40 28 L53 14" stroke={strokeMain} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="40" y1="45" x2="29" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="40" y1="45" x2="51" y2="67" stroke={strokeMain} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M24 22 Q24 14 29 11" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
            <path d="M56 22 Q56 14 51 11" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          </g>
        );
    }
  };

  if (unstyled) {
    return (
      <div
        className={`flex items-center justify-center shrink-0 ${className}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 80 80" className="w-full h-full">
          {renderPose()}
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/60 overflow-hidden shrink-0 ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 80 80" className="w-full h-full">
        {renderPose()}
      </svg>
    </div>
  );
};
