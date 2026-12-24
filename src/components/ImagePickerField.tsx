import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_IMAGE_MIME,
  MAX_IMAGE_SIZE_BYTES,
  isSafeImageSrc,
  readImageAsDataUrl,
} from '../utils/image';

interface ImagePickerFieldProps {
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  helperText?: string;
}

export const ImagePickerField: React.FC<ImagePickerFieldProps> = ({
  label,
  value,
  onChange,
  helperText,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const isInlineData = value.startsWith('data:');
  const safePreview = isSafeImageSrc(value);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      setError('Format tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setError('Ukuran gambar maksimal 1 MB. Gunakan URL gambar untuk ukuran lebih besar.');
      return;
    }
    try {
      const dataUrl = await readImageAsDataUrl(file);
      if (!isSafeImageSrc(dataUrl)) {
        setError('File gambar tidak valid.');
        return;
      }
      onChange(dataUrl);
    } catch {
      setError('Gagal membaca file gambar.');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-medium text-slate-600">{label}</label>
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept={ALLOWED_IMAGE_ACCEPT}
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F766E] hover:bg-[#F0FDFA] transition-colors"
          >
            <Upload className="h-3 w-3" />
            {value ? 'Ganti Gambar' : 'Unggah Gambar'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setError(null);
              }}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 transition-colors"
            >
              <Trash2 className="h-3 w-3" />
              Hapus
            </button>
          )}
        </div>
      </div>

      {!isInlineData && (
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setError(null);
          }}
          placeholder="Atau tempel URL gambar: https://..."
          className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
        />
      )}

      {safePreview ? (
        <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-50">
          <img
            src={value}
            alt="Pratinjau gambar"
            referrerPolicy="no-referrer"
            className="h-36 w-full bg-white object-contain"
          />
        </div>
      ) : value.trim() ? (
        <p className="text-[11px] text-red-700">
          URL gambar harus diawali https:// atau http://.
        </p>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-3 py-4 text-xs text-slate-500 hover:border-[#0F766E]/60 hover:bg-[#F0FDFA]/40 transition-colors"
        >
          <ImagePlus className="h-4 w-4 text-[#0F766E]" />
          <span>Klik untuk unggah gambar (JPG/PNG/WEBP/GIF, maks. 1 MB)</span>
        </div>
      )}

      {error && <p className="text-[11px] text-red-700">{error}</p>}
      {helperText && <p className="text-[11px] text-slate-400">{helperText}</p>}
    </div>
  );
};
