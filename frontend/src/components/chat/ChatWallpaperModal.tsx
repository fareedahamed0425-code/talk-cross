import React, { useState, useRef, useEffect } from 'react';
import {
  UploadIcon,
  ImageIcon,
  CheckIcon,
  RotateCounterClockwiseIcon,
  MagicWandIcon,
  MixerHorizontalIcon,
  ExclamationTriangleIcon,
  DesktopIcon,
  LaptopIcon,
  MobileIcon,
  ArrowLeftIcon,
} from '@radix-ui/react-icons';
import {
  compressImageTo50KB,
  CompressionResult,
} from '../../utils/imageCompressor.js';
import {
  getChatWallpaper,
  saveChatWallpaper,
  removeChatWallpaper,
  ChatWallpaper,
  WallpaperDeviceType,
  WallpaperDeviceConfig,
  DEFAULT_DEVICE_CONFIG,
  detectWallpaperDeviceType,
} from '../../utils/chatWallpaperStorage.js';

interface ChatWallpaperModalProps {
  conversationId: string;
  conversationTitle?: string;
  isOpen: boolean;
  onClose: () => void;
}

export const ChatWallpaperModal: React.FC<ChatWallpaperModalProps> = ({
  conversationId,
  conversationTitle = 'This Chat',
  isOpen,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevOpenRef = useRef<boolean>(false);
  const [existingWallpaper, setExistingWallpaper] = useState<ChatWallpaper | null>(null);

  // Staged wallpaper state
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [overlayDim, setOverlayDim] = useState<number>(0.65);
  const [selectedDevice, setSelectedDevice] = useState<WallpaperDeviceType>(() => detectWallpaperDeviceType());
  const [deviceSettings, setDeviceSettings] = useState<Record<WallpaperDeviceType, WallpaperDeviceConfig>>({
    desktop: { ...DEFAULT_DEVICE_CONFIG },
    tablet: { ...DEFAULT_DEVICE_CONFIG },
    mobile: { ...DEFAULT_DEVICE_CONFIG },
  });
  const [compressionResult, setCompressionResult] = useState<CompressionResult | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  // Initialize from current saved wallpaper ONLY when modal transitions from closed to open
  useEffect(() => {
    if (isOpen && (!prevOpenRef.current || !existingWallpaper)) {
      if (conversationId) {
        const current = getChatWallpaper(conversationId);
        setExistingWallpaper(current);
        if (current) {
          setPreviewDataUrl(current.dataUrl);
          setOverlayDim(current.overlayDim ?? 0.65);
          setDeviceSettings({
            desktop: { ...DEFAULT_DEVICE_CONFIG, ...(current.deviceSettings?.desktop || {}) },
            tablet: { ...DEFAULT_DEVICE_CONFIG, ...(current.deviceSettings?.tablet || {}) },
            mobile: { ...DEFAULT_DEVICE_CONFIG, ...(current.deviceSettings?.mobile || {}) },
          });
        } else {
          setPreviewDataUrl(null);
          setOverlayDim(0.65);
          setDeviceSettings({
            desktop: { ...DEFAULT_DEVICE_CONFIG },
            tablet: { ...DEFAULT_DEVICE_CONFIG },
            mobile: { ...DEFAULT_DEVICE_CONFIG },
          });
        }
      }
      setCompressionResult(null);
      setErrorMsg(null);
      setSavedSuccess(false);
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, conversationId]);

  if (!isOpen) return null;

  const processSelectedFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }

    try {
      setIsCompressing(true);
      setErrorMsg(null);
      const result = await compressImageTo50KB(file);
      setCompressionResult(result);
      setPreviewDataUrl(result.dataUrl);
    } catch (err: any) {
      console.error('Failed to compress image:', err);
      setErrorMsg(err?.message || 'Failed to compress image. Please try another photo.');
    } finally {
      setIsCompressing(false);
      // reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const activeConfig = deviceSettings[selectedDevice];

  const updateDeviceConfig = (patch: Partial<WallpaperDeviceConfig>) => {
    setDeviceSettings((prev) => ({
      ...prev,
      [selectedDevice]: { ...prev[selectedDevice], ...patch },
    }));
  };

  const applyFramingToAllDevices = () => {
    const currentCfg = deviceSettings[selectedDevice];
    setDeviceSettings({
      desktop: { ...currentCfg },
      tablet: { ...currentCfg },
      mobile: { ...currentCfg },
    });
  };

  const handleApply = () => {
    if (!previewDataUrl || !conversationId) return;

    const saved = saveChatWallpaper({
      conversationId,
      dataUrl: previewDataUrl,
      overlayDim,
      blur: 0,
      deviceSettings,
      updatedAt: new Date().toISOString(),
    });

    if (saved) {
      setSavedSuccess(true);
      setTimeout(() => {
        onClose();
      }, 400);
    } else {
      setErrorMsg('Unable to save chat background. Please try another image.');
    }
  };

  const handleReset = () => {
    if (!conversationId) return;
    removeChatWallpaper(conversationId);
    setPreviewDataUrl(null);
    setExistingWallpaper(null);
    setCompressionResult(null);
    onClose();
  };

  return (
    <div
      className="panel-morph-in"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        backgroundColor: 'var(--bg-panel, #121217)',
        position: 'relative',
        zIndex: 2,
      }}
    >
      {/* Inline Header */}
      <div
        style={{
          padding: '14px 18px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={onClose}
            className="icon-btn"
            style={{ width: '34px', height: '34px', borderRadius: '8px' }}
            title="Back to Chat"
            aria-label="Back to Chat"
          >
            <ArrowLeftIcon width={18} height={18} />
          </button>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              backgroundColor: 'rgba(225, 29, 72, 0.15)',
              color: 'var(--burgundy-300, #fda4af)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ImageIcon width={17} height={17} />
          </div>
          <div>
            <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Chat Wallpaper
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {conversationTitle}
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div style={{ padding: '18px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px', flex: 1, maxWidth: '640px', width: '100%', margin: '0 auto' }}>
          {/* Explanation Banner */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              backgroundColor: 'rgba(225, 29, 72, 0.08)',
              border: '1px solid rgba(225, 29, 72, 0.22)',
              display: 'flex',
              gap: '10px',
              alignItems: 'flex-start',
            }}
          >
            <MagicWandIcon width={18} height={18} style={{ color: 'var(--burgundy-300, #fda4af)', flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '12.5px', lineHeight: 1.45, color: 'rgba(255, 255, 255, 0.85)' }}>
              <strong>Custom Chat Background:</strong> Upload any image to set it as the background for this chat.
              Your image is automatically compressed down to <strong>~50KB</strong> to keep your chat instantaneous and smooth while keeping fine visual details intact!
            </div>
          </div>

          {/* Upload Trigger Area */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileSelect}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            disabled={isCompressing}
            style={{
              width: '100%',
              padding: '18px 16px',
              borderRadius: '12px',
              border: isDragOver
                ? '1.5px dashed var(--burgundy-primary, #e11d48)'
                : '1.5px dashed rgba(255, 255, 255, 0.2)',
              backgroundColor: isDragOver
                ? 'rgba(225, 29, 72, 0.12)'
                : 'rgba(255, 255, 255, 0.03)',
              color: '#ffffff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: isCompressing ? 'wait' : 'pointer',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--burgundy-primary)';
              e.currentTarget.style.backgroundColor = 'rgba(225, 29, 72, 0.06)';
            }}
            onMouseLeave={(e) => {
              if (!isDragOver) {
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.2)';
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.03)';
              }
            }}
          >
            {isCompressing ? (
              <>
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    border: '2.5px solid rgba(225, 29, 72, 0.3)',
                    borderTopColor: 'var(--burgundy-primary)',
                    animation: 'spin 0.8s linear infinite',
                  }}
                />
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--burgundy-300)' }}>
                  Optimizing image to ~50KB...
                </span>
                <span style={{ fontSize: '11.5px', color: 'rgba(255, 255, 255, 0.5)' }}>
                  Preserving sharpness and fine details
                </span>
              </>
            ) : (
              <>
                <UploadIcon width={28} height={28} color="var(--burgundy-300, #fda4af)" />
                <span style={{ fontSize: '13.5px', fontWeight: 600 }}>
                  {previewDataUrl ? 'Choose Another Image' : 'Upload Image as Chat Background'}
                </span>
                <span style={{ fontSize: '11.5px', color: 'rgba(255, 255, 255, 0.5)' }}>
                  Click to browse photos (JPG, PNG, WebP) • Auto-compressed to ~50KB
                </span>
              </>
            )}
          </button>

          {/* Error Banner */}
          {errorMsg && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#fca5a5',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <ExclamationTriangleIcon width={15} height={15} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Compression Info Badge */}
          {compressionResult && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                borderRadius: '10px',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                color: '#6ee7b7',
                fontSize: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CheckIcon width={15} height={15} />
                <span>Compressed to <strong>{(compressionResult.compressedSizeBytes / 1024).toFixed(1)} KB</strong></span>
              </div>
              <span style={{ color: 'rgba(255, 255, 255, 0.65)', fontSize: '11.5px' }}>
                Reduced by {compressionResult.reductionPercentage}% (Details preserved)
              </span>
            </div>
          )}

          {/* Live Preview of Messages over Wallpaper */}
          {previewDataUrl && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'rgba(255, 255, 255, 0.85)' }}>
                  Device Preview (Synced Everywhere)
                </span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(
                    [
                      { id: 'desktop', label: 'Desktop', icon: <DesktopIcon width={13} height={13} /> },
                      { id: 'tablet', label: 'Tablet', icon: <LaptopIcon width={13} height={13} /> },
                      { id: 'mobile', label: 'Mobile', icon: <MobileIcon width={13} height={13} /> },
                    ] as const
                  ).map((dev) => {
                    const active = selectedDevice === dev.id;
                    return (
                      <button
                        key={dev.id}
                        type="button"
                        onClick={() => setSelectedDevice(dev.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '4px 9px',
                          borderRadius: '8px',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: active ? '1px solid rgba(225, 29, 72, 0.65)' : '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: active ? 'rgba(225, 29, 72, 0.2)' : 'rgba(255,255,255,0.04)',
                          color: active ? '#ffffff' : 'rgba(255,255,255,0.65)',
                        }}
                      >
                        {dev.icon}
                        <span>{dev.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sample Chat Screen Mockup (Device-proportioned, no warping) */}
              <div style={{ display: 'flex', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.28)', borderRadius: '12px', padding: '10px' }}>
                <div
                  style={{
                    width: selectedDevice === 'mobile' ? '160px' : selectedDevice === 'tablet' ? '260px' : '100%',
                    height: selectedDevice === 'mobile' ? '220px' : '180px',
                    borderRadius: '12px',
                    position: 'relative',
                    overflow: 'hidden',
                    border: '1px solid rgba(255, 255, 255, 0.18)',
                    backgroundColor: '#0a0a0e',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    padding: '12px',
                    gap: '8px',
                    transition: 'width 0.2s ease, height 0.2s ease',
                  }}
                >
                  <img
                    src={previewDataUrl}
                    alt="Wallpaper preview"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: activeConfig.fit,
                      objectPosition: `${activeConfig.posX}% ${activeConfig.posY}%`,
                      transform: `scale(${activeConfig.scale})`,
                      transformOrigin: `${activeConfig.posX}% ${activeConfig.posY}%`,
                      pointerEvents: 'none',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      backgroundColor: `rgba(10, 10, 14, ${overlayDim})`,
                      pointerEvents: 'none',
                    }}
                  />
                  {/* Sample Received Message */}
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      alignSelf: 'flex-start',
                      maxWidth: '82%',
                      backgroundColor: 'var(--bubble-recv, #1f1f28)',
                      color: '#ffffff',
                      padding: '6px 10px',
                      borderRadius: '12px',
                      borderBottomLeftRadius: '3px',
                      fontSize: '11.5px',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                    }}
                  >
                    Hey! How does this look on {selectedDevice}? ✨
                  </div>

                  {/* Sample Sent Message */}
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      alignSelf: 'flex-end',
                      maxWidth: '82%',
                      backgroundColor: 'var(--bubble-sent, #881337)',
                      color: '#ffffff',
                      padding: '6px 10px',
                      borderRadius: '12px',
                      borderBottomRightRadius: '3px',
                      fontSize: '11.5px',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                    }}
                  >
                    Sharp, synced & zero warping! 🔥
                  </div>
                </div>
              </div>

              {/* Per-device Framing Controls */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  padding: '10px 12px',
                  backgroundColor: 'rgba(255, 255, 255, 0.03)',
                  borderRadius: '10px',
                  border: '1px solid rgba(255, 255, 255, 0.07)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11.5px' }}>
                  <span style={{ color: 'rgba(255,255,255,0.8)', fontWeight: 600 }}>
                    {selectedDevice.toUpperCase()} FRAMING (NO WARPING)
                  </span>
                  <button
                    type="button"
                    onClick={applyFramingToAllDevices}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#fda4af',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Apply to All Devices
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <label style={{ fontSize: '11px', color: 'rgba(255,255,255,0.65)' }}>
                    Horizontal Focus ({activeConfig.posX}%)
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={activeConfig.posX}
                      onChange={(e) => updateDeviceConfig({ posX: parseInt(e.target.value, 10) })}
                      style={{ width: '100%', accentColor: 'var(--burgundy-primary, #e11d48)' }}
                    />
                  </label>
                  <label style={{ fontSize: '11px', color: 'rgba(255,255,255,0.65)' }}>
                    Vertical Focus ({activeConfig.posY}%)
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={activeConfig.posY}
                      onChange={(e) => updateDeviceConfig({ posY: parseInt(e.target.value, 10) })}
                      style={{ width: '100%', accentColor: 'var(--burgundy-primary, #e11d48)' }}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <label style={{ fontSize: '11px', color: 'rgba(255,255,255,0.65)', flex: 1 }}>
                    Zoom ({activeConfig.scale.toFixed(2)}x)
                    <input
                      type="range"
                      min="1"
                      max="1.6"
                      step="0.05"
                      value={activeConfig.scale}
                      onChange={(e) => updateDeviceConfig({ scale: parseFloat(e.target.value) })}
                      style={{ width: '100%', accentColor: 'var(--burgundy-primary, #e11d48)' }}
                    />
                  </label>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {(['cover', 'contain'] as const).map((fitMode) => (
                      <button
                        key={fitMode}
                        type="button"
                        onClick={() => updateDeviceConfig({ fit: fitMode })}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: activeConfig.fit === fitMode ? '1px solid rgba(225, 29, 72, 0.65)' : '1px solid rgba(255,255,255,0.1)',
                          backgroundColor: activeConfig.fit === fitMode ? 'rgba(225, 29, 72, 0.2)' : 'transparent',
                          color: activeConfig.fit === fitMode ? '#ffffff' : 'rgba(255,255,255,0.65)',
                        }}
                      >
                        {fitMode === 'cover' ? 'Fill' : 'Fit'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dimming Slider Control */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  padding: '12px',
                  backgroundColor: 'rgba(255, 255, 255, 0.03)',
                  borderRadius: '10px',
                  border: '1px solid rgba(255, 255, 255, 0.07)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'rgba(255, 255, 255, 0.8)' }}>
                    <MixerHorizontalIcon width={13} height={13} />
                    <span>Background Dimming (Contrast)</span>
                  </span>
                  <span style={{ color: 'var(--burgundy-300)', fontWeight: 600 }}>
                    {Math.round(overlayDim * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0.25"
                  max="0.85"
                  step="0.05"
                  value={overlayDim}
                  onChange={(e) => setOverlayDim(parseFloat(e.target.value))}
                  style={{
                    width: '100%',
                    accentColor: 'var(--burgundy-primary, #e11d48)',
                    cursor: 'pointer',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', color: 'rgba(255, 255, 255, 0.45)' }}>
                  <span>Vivid (Brighter)</span>
                  <span>Balanced</span>
                  <span>Subtle (High Contrast)</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
          }}
        >
          {existingWallpaper ? (
            <button
              type="button"
              onClick={handleReset}
              className="btn-secondary"
              style={{
                fontSize: '12.5px',
                padding: '6px 12px',
                color: '#f87171',
                borderColor: 'rgba(248, 113, 113, 0.25)',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
              title="Remove custom background for this chat"
            >
              <RotateCounterClockwiseIcon width={13} height={13} />
              <span>Reset to Default</span>
            </button>
          ) : (
            <div />
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
              style={{ fontSize: '12.5px', padding: '6px 14px' }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!previewDataUrl || isCompressing}
              className="btn-primary"
              style={{
                fontSize: '12.5px',
                padding: '6px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {savedSuccess ? (
                <>
                  <CheckIcon width={14} height={14} />
                  <span>Applied!</span>
                </>
              ) : (
                <span>Set as Chat Background</span>
              )}
            </button>
          </div>
        </div>
    </div>
  );
};
