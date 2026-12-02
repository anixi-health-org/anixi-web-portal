import React from 'react';
import { WifiIcon, SignalSlashIcon } from '@heroicons/react/24/outline';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatOfflineSyncedLabel } from '../services/offlinePatientStore';

export const OfflineStatusBanner: React.FC = () => {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div
      role="status"
      className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-950"
    >
      <span className="inline-flex items-center gap-2 font-medium">
        <SignalSlashIcon className="h-4 w-4 shrink-0" aria-hidden />
        You are offline. Cached patient charts stay available; edits and video need a connection.
      </span>
    </div>
  );
};

export const OfflineChartBanner: React.FC<{
  syncedAt: number;
  pinned: boolean;
  onTogglePin?: () => void;
  pinBusy?: boolean;
}> = ({ syncedAt, pinned, onTogglePin, pinBusy }) => {
  const online = useOnlineStatus();

  return (
    <div
      role="status"
      className={`mb-4 flex flex-col gap-2 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
        online
          ? 'border-[#d7e5df] bg-[#f3faf7] text-[#1f3d34]'
          : 'border-amber-200 bg-amber-50 text-amber-950'
      }`}
    >
      <div className="inline-flex items-start gap-2">
        {online ? (
          <WifiIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        ) : (
          <SignalSlashIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        )}
        <div>
          <p className="font-medium">
            {online ? 'Offline copy on this device' : 'Viewing cached patient record'}
          </p>
          <p className="mt-0.5 text-[13px] opacity-90">
            Last synced {formatOfflineSyncedLabel(syncedAt)}
            {pinned ? ' · Kept offline' : ''}
            {online ? '' : ' · Read only until you reconnect'}
          </p>
        </div>
      </div>
      {onTogglePin ? (
        <button
          type="button"
          disabled={pinBusy}
          onClick={onTogglePin}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-current/20 bg-white/70 px-3 text-sm font-medium transition hover:bg-white disabled:opacity-60"
        >
          {pinned ? 'Remove offline keep' : 'Keep offline'}
        </button>
      ) : null}
    </div>
  );
};
