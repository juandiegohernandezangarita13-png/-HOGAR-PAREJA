import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  Users,
  Copy,
  Check,
  Share2,
  Smartphone,
  RefreshCw,
  Wifi,
  WifiOff,
  Download,
  Lock,
  KeyRound,
  Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BottomSheet } from './ui/BottomSheet';

export const ShareHouseholdModal: React.FC = () => {
  const {
    showShareModal,
    setShowShareModal,
    householdCode,
    setHouseholdCode,
    tunnelKey,
    joinPrivateTunnel,
    regeneratePrivateTunnel,
    userName,
    setUserName,
    syncStatus,
    connectedDevices,
    lastUpdatedBy,
    forceSyncNow,
    t,
  } = useApp();

  const [tab, setTab] = useState<'couple' | 'install'>('couple');
  const [codeInput, setCodeInput] = useState(householdCode);
  const [nameInput, setNameInput] = useState(userName);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [joinInput, setJoinInput] = useState<string>('');
  const [joinError, setJoinError] = useState<string>('');
  const [joinSuccess, setJoinSuccess] = useState<boolean>(false);

  useEffect(() => {
    setCodeInput(householdCode);
  }, [householdCode]);

  useEffect(() => {
    setNameInput(userName);
  }, [userName]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteUrl = `${baseUrl}/?hogar=${encodeURIComponent(householdCode)}&key=${encodeURIComponent(tunnelKey)}`;

  useEffect(() => {
    if (!showShareModal || !householdCode || !tunnelKey) return;
    let cancelled = false;
    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#171717',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('QR generation failed:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [showShareModal, inviteUrl, householdCode, tunnelKey]);

  if (!showShareModal) return null;

  const isLocalhost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setUserName(nameInput);
    if (codeInput.trim()) {
      setHouseholdCode(codeInput.trim());
    }
  };

  const handleGenerateRandomCode = () => {
    regeneratePrivateTunnel();
  };

  const handleJoinTunnel = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    setJoinSuccess(false);

    const raw = joinInput.trim();
    if (!raw) return;

    let parsedCode = '';
    let parsedKey = '';

    try {
      if (raw.includes('hogar=') && raw.includes('key=')) {
        const urlObj = new URL(raw.startsWith('http') ? raw : `${baseUrl}/${raw.replace(/^\/+/, '')}`);
        parsedCode = urlObj.searchParams.get('hogar') || '';
        parsedKey = urlObj.searchParams.get('key') || '';
      } else if (raw.includes('#')) {
        const parts = raw.split('#');
        parsedCode = parts[0] || '';
        parsedKey = parts[1] || '';
      } else if (raw.includes(':')) {
        const parts = raw.split(':');
        parsedCode = parts[0] || '';
        parsedKey = parts[1] || '';
      }
    } catch {
      // fallback handled below
    }

    if (!parsedCode.trim() || parsedKey.trim().length < 12) {
      setJoinError('Pega el enlace privado completo o el código con llave (ej. HOGAR-XXXX#llave).');
      return;
    }

    joinPrivateTunnel(parsedCode.trim(), parsedKey.trim());
    setJoinInput('');
    setJoinSuccess(true);
    setTimeout(() => setJoinSuccess(false), 3000);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // fallback
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(`${householdCode}#${tunnelKey}`);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // fallback
    }
  };

  const handleShareWhatsApp = () => {
    const message = t.whatsappMessageTemplate
      .replace('{URL}', inviteUrl)
      .replace('{CODE}', householdCode);
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
  };

  const handleNativeInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  return (
    <BottomSheet
      isOpen={showShareModal}
      onClose={() => setShowShareModal(false)}
      title={t.shareModalTitle}
      subtitle={t.shareModalSubtitle}
      maxWidthClass="sm:max-w-lg"
    >
      {/* Tabs */}
      <div className="px-4 pt-3 border-b border-hairline bg-paper flex gap-1">
        <button
          type="button"
          onClick={() => setTab('couple')}
          className={`min-h-[40px] px-3 py-2 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
            tab === 'couple'
              ? 'border-accent text-accent'
              : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{t.tabCoupleSync}</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('install')}
          className={`min-h-[40px] px-3 py-2 text-xs font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
            tab === 'install'
              ? 'border-accent text-accent'
              : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{t.tabMobileInstall}</span>
        </button>
      </div>

      <div className="p-4 space-y-4">
        {tab === 'couple' ? (
          <>
            {/* Estado de sincronización */}
            <div className="flex items-center justify-between gap-3 bg-paper border border-hairline rounded-row px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-row flex items-center justify-center shrink-0 ${
                    syncStatus === 'synced'
                      ? 'bg-accent-soft text-accent'
                      : 'bg-warning-soft text-warning'
                  }`}
                >
                  {syncStatus === 'synced' ? (
                    <Wifi className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <WifiOff className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-ink">
                      {syncStatus === 'synced'
                        ? t.synced
                        : syncStatus === 'connecting'
                        ? t.connecting
                        : t.offline}
                    </span>
                    <span className="text-[11px] font-medium text-accent bg-accent-soft px-2 py-0.5 rounded-full tabular-nums">
                      {connectedDevices} {t.devicesOnline}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted truncate">
                    {lastUpdatedBy ? `${t.lastChangeBy} ${lastUpdatedBy}` : t.instantSyncNote}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={forceSyncNow}
                className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-row border border-hairline bg-surface hover:bg-subtle text-muted hover:text-ink cursor-pointer shrink-0"
                title={t.syncNowTooltip}
                aria-label={t.syncNowTooltip}
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Nombre y Código del Hogar */}
            <form onSubmit={handleSaveSettings} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    {t.yourNameLabel}
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    onBlur={() => setUserName(nameInput)}
                    placeholder={t.yourNamePlaceholder}
                    className="w-full min-h-[42px] px-3 rounded-row bg-paper border border-hairline text-sm text-ink focus:bg-surface focus:border-accent"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted mb-1">
                    {t.householdCodeLabel}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="HOGAR-XXXX"
                      className="w-full min-h-[42px] px-3 rounded-row bg-paper border border-hairline text-sm font-mono font-semibold uppercase text-ink tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateRandomCode}
                      className="min-h-[42px] px-2.5 rounded-row bg-subtle hover:bg-hairline text-ink text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      {t.newCodeBtn}
                    </button>
                  </div>
                </div>
              </div>

              {(nameInput !== userName || codeInput !== householdCode) && (
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-row bg-accent hover:bg-accent-hover text-white font-semibold text-xs cursor-pointer"
                >
                  {t.saveAndConnectBtn} &ldquo;{codeInput}&rdquo;
                </button>
              )}
            </form>

            {/* Túnel Privado y QR Local */}
            <div className="bg-paper border border-hairline rounded-sheet p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
                  <span>{t.inviteGirlfriendTitle}</span>
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[32px] text-xs font-mono font-semibold bg-surface px-2.5 py-1 rounded-row border border-hairline text-ink inline-flex items-center gap-1.5 hover:bg-subtle cursor-pointer tabular-nums"
                >
                  <span>{householdCode}</span>
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-accent" strokeWidth={2} />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-muted" strokeWidth={1.75} />
                  )}
                </button>
              </div>

              {isLocalhost && (
                <div className="bg-warning-soft border border-warning-border rounded-row p-2.5 text-xs text-ink flex items-start gap-2">
                  <Info className="w-4 h-4 text-warning shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span>{t.localhostNotice}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="bg-surface p-2 rounded-row border border-hairline flex flex-col items-center shrink-0">
                  {qrDataUrl ? (
                    <img src={qrDataUrl} alt="QR Code" className="w-32 h-32 rounded-[4px]" />
                  ) : (
                    <div className="w-32 h-32 rounded-[4px] bg-subtle flex items-center justify-center text-muted text-xs">
                      QR...
                    </div>
                  )}
                  <span className="text-[10px] font-medium text-muted mt-1 inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-accent" strokeWidth={1.75} />
                    {t.scanQrHint}
                  </span>
                </div>

                <div className="flex-1 w-full space-y-2">
                  <p className="text-[11px] text-muted leading-relaxed">
                    Túnel privado cifrado: cualquiera que abra la web sin este QR o enlace entra a su propio espacio aislado.
                  </p>

                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-white font-semibold px-4 rounded-row text-xs cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" strokeWidth={1.75} />
                    <span>{t.shareWhatsAppBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 bg-surface hover:bg-subtle text-ink border border-hairline font-medium px-4 rounded-row text-xs cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4 text-accent" strokeWidth={2} />
                        <span className="text-accent font-semibold">{t.linkCopied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-muted" strokeWidth={1.75} />
                        <span>{t.copyDirectLinkBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Unirse al túnel privado */}
              <form onSubmit={handleJoinTunnel} className="pt-3 border-t border-hairline space-y-2">
                <label className="text-[11px] font-medium text-ink flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
                  <span>¿Tu pareja te envió su enlace o código privado? Pégalo aquí:</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={joinInput}
                    onChange={(e) => {
                      setJoinInput(e.target.value);
                      if (joinError) setJoinError('');
                    }}
                    placeholder="https://.../?hogar=...&key=... o HOGAR-XXXX#llave"
                    className="flex-1 min-h-[42px] px-3 rounded-row border border-hairline bg-surface text-xs font-mono text-ink"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-3.5 rounded-row bg-ink hover:bg-ink/90 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Conectar
                  </button>
                </div>
                {joinError && <p className="text-[11px] text-danger font-medium">{joinError}</p>}
                {joinSuccess && (
                  <p className="text-[11px] text-accent font-semibold">
                    Conectado al túnel privado de tu pareja.
                  </p>
                )}
              </form>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            {deferredPrompt && (
              <div className="bg-accent-soft border border-accent-border text-ink p-3.5 rounded-sheet flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-semibold text-sm">{t.installDirectAvailable}</h4>
                  <p className="text-xs text-muted">{t.installDirectSubtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={handleNativeInstall}
                  className="min-h-[44px] bg-accent hover:bg-accent-hover text-white font-semibold px-4 rounded-row text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  <span>{t.installNowBtn}</span>
                </button>
              </div>
            )}

            <div className="bg-paper border border-hairline rounded-sheet p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-accent" strokeWidth={1.75} />
                <div>
                  <h4 className="font-semibold text-sm text-ink">{t.installIosTitle}</h4>
                  <p className="text-[11px] text-muted">{t.installIosSubtitle}</p>
                </div>
              </div>
              <ol className="text-xs text-ink/85 space-y-1.5 pl-5 list-decimal">
                <li>{t.installIosStep1}</li>
                <li>{t.installIosStep2}</li>
                <li>{t.installIosStep3}</li>
                <li>{t.installIosStep4}</li>
              </ol>
            </div>

            <div className="bg-paper border border-hairline rounded-sheet p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-accent" strokeWidth={1.75} />
                <div>
                  <h4 className="font-semibold text-sm text-ink">{t.installAndroidTitle}</h4>
                  <p className="text-[11px] text-muted">{t.installAndroidSubtitle}</p>
                </div>
              </div>
              <ol className="text-xs text-ink/85 space-y-1.5 pl-5 list-decimal">
                <li>{t.installAndroidStep1}</li>
                <li>{t.installAndroidStep2}</li>
                <li>{t.installAndroidStep3}</li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
