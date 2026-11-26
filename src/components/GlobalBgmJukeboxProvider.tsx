"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";

export interface BgmTrack {
  trackNo: number | null;
  title: string;
  artist: string;
  file: string;
  src: string;
}

export interface BgmJukeboxRuntimeApi {
  openModal: (onPageClose?: () => void) => void;
  closeModal: () => void;
  togglePlayPause: () => void;
}

export interface BgmJukeboxRuntimeState {
  modalOpen: boolean;
  currentTrack: BgmTrack | null;
  isPlaying: boolean;
}

interface GlobalBgmJukeboxContextValue {
  openModal: (onPageClose?: () => void) => void;
  closeModal: () => void;
  modalOpen: boolean;
  currentTrack: BgmTrack | null;
  isPlaying: boolean;
  togglePlayPause: () => void;
}

const LazyBgmJukeboxRuntime = dynamic(
  () => import("./BgmJukeboxModal").then((m) => m.BgmJukeboxRuntime),
  { ssr: false }
);

const GlobalBgmJukeboxContext =
  createContext<GlobalBgmJukeboxContextValue | null>(null);

export function useGlobalBgmJukebox() {
  return useContext(GlobalBgmJukeboxContext);
}

export function GlobalBgmJukeboxProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activated, setActivated] = useState(false);
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<BgmTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const runtimeApiRef = useRef<BgmJukeboxRuntimeApi | null>(null);
  const pendingOpenRef = useRef<{ active: boolean; cb?: () => void }>({
    active: false,
  });

  const handleRegisterApi = useCallback((api: BgmJukeboxRuntimeApi | null) => {
    runtimeApiRef.current = api;
    setRuntimeReady(Boolean(api));
    if (api && pendingOpenRef.current.active) {
      const cb = pendingOpenRef.current.cb;
      pendingOpenRef.current = { active: false };
      api.openModal(cb);
    }
  }, []);

  const handleStateChange = useCallback((st: BgmJukeboxRuntimeState) => {
    setModalOpen(st.modalOpen);
    setCurrentTrack(st.currentTrack);
    setIsPlaying(st.isPlaying);
  }, []);

  const openModal = useCallback((onPageClose?: () => void) => {
    if (runtimeApiRef.current) {
      runtimeApiRef.current.openModal(onPageClose);
      return;
    }
    pendingOpenRef.current = { active: true, cb: onPageClose };
    setModalOpen(true);
    setActivated(true);
  }, []);

  const closeModal = useCallback(() => {
    if (runtimeApiRef.current) {
      runtimeApiRef.current.closeModal();
      return;
    }
    const cb = pendingOpenRef.current.cb;
    pendingOpenRef.current = { active: false };
    setModalOpen(false);
    cb?.();
  }, []);

  const togglePlayPause = useCallback(() => {
    runtimeApiRef.current?.togglePlayPause();
  }, []);

  const contextValue = useMemo<GlobalBgmJukeboxContextValue>(
    () => ({
      openModal,
      closeModal,
      modalOpen,
      currentTrack,
      isPlaying,
      togglePlayPause,
    }),
    [openModal, closeModal, modalOpen, currentTrack, isPlaying, togglePlayPause]
  );

  return (
    <GlobalBgmJukeboxContext.Provider value={contextValue}>
      {children}

      {activated && modalOpen && !runtimeReady && (
        <div
          onClick={closeModal}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 px-6 py-5 flex items-center gap-3 text-sm font-bold text-slate-700"
          >
            <div className="w-5 h-5 border-2 border-[#00aeef] border-t-transparent rounded-full animate-spin shrink-0" />
            <span>BGMジュークボックスを読み込み中...</span>
          </div>
        </div>
      )}

      {activated && (
        <LazyBgmJukeboxRuntime
          onRegisterApi={handleRegisterApi}
          onStateChange={handleStateChange}
        />
      )}
    </GlobalBgmJukeboxContext.Provider>
  );
}

/**
 * Page-level modal trigger wrapper that delegates to the global site-wide BGM Jukebox
 * so playback keeps running even after closing the modal or switching pages.
 */
export function BgmJukeboxModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ctx = useGlobalBgmJukebox();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!ctx) return;
    if (open) {
      ctx.openModal(() => onCloseRef.current());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, Boolean(ctx)]);

  return null;
}
