import { CheckCircle2, ExternalLink, ImagePlus, Link2, Trash2 } from 'lucide-react';
import { isGoogleDriveUrl, normalizeImageUrl } from '../../lib/driveLinks';
import { isSafeExternalUrl } from '../../lib/sanitize';
import { SafeImage } from '../SafeImage';

interface ImageUploadFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  folder?: string;
  presets?: ReadonlyArray<{ label: string; url: string }>;
  placeholder?: string;
  helperText?: string;
}

export function ImageUploadField({
  label,
  value,
  onChange,
  presets,
  placeholder = 'https://… direct image URL or Google Drive image link',
  helperText = 'Paste any direct JPG/PNG/WEBP image URL or a public Google Drive image link (set Drive access to "Anyone with the link → Viewer").',
}: ImageUploadFieldProps) {
  const driveDetected = isGoogleDriveUrl(value);
  const normalizedUrl = normalizeImageUrl(value);
  const safePreviewLink = isSafeExternalUrl(normalizedUrl);

  const handleChange = (raw: string) => {
    onChange(raw);
  };

  const handleBlur = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (isGoogleDriveUrl(trimmed)) {
      const converted = normalizeImageUrl(trimmed);
      if (converted && converted !== value) {
        onChange(converted);
      }
    } else if (trimmed !== value) {
      onChange(trimmed);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-700">{label}</label>
        <div className="flex items-center gap-3">
          {safePreviewLink && (
            <a
              href={safePreviewLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-blue-900 hover:underline inline-flex items-center gap-1"
            >
              Open
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-xs font-medium text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          )}
        </div>
      </div>

      {/* Live Preview + URL Input (No Firebase Storage Required) */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-start">
        <div className="w-full sm:w-28 h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
          {value ? (
            <SafeImage src={value} alt={label} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
              <ImagePlus className="w-5 h-5" />
              <span className="text-[10px] mt-1">Preview</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="relative">
            <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              maxLength={1200}
              value={value}
              onChange={(e) => handleChange(e.target.value)}
              onBlur={handleBlur}
              placeholder={placeholder}
              className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>

          {driveDetected && (
            <p className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Google Drive image link detected — auto-formatted for display.
            </p>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">{helperText}</p>
        </div>
      </div>

      {presets && presets.length > 0 && (
        <div className="grid grid-cols-4 gap-2 pt-0.5">
          {presets.map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() => onChange(preset.url)}
              className={`rounded-lg overflow-hidden border-2 transition-colors cursor-pointer ${
                value === preset.url ? 'border-blue-900' : 'border-transparent hover:border-slate-300'
              }`}
              title={preset.label}
            >
              <img src={preset.url} alt={preset.label} className="w-full h-11 object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
