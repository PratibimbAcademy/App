import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { saveAppSettings } from '../../lib/cmsService';
import { safeHexColor } from '../../lib/sanitize';
import { ImageUploadField } from './ImageUploadField';
import type { AppSettings } from '../../types';

interface AdminBrandingTabProps {
  settings: AppSettings;
  onSaved: () => Promise<void>;
}

export function AdminBrandingTab({ settings, onSaved }: AdminBrandingTabProps) {
  const [form, setForm] = useState<Omit<AppSettings, 'updatedAt'>>({
    academyName: settings.academyName,
    tagline: settings.tagline,
    logoUrl: settings.logoUrl,
    primaryColor: settings.primaryColor,
    accentColor: settings.accentColor,
    contactPhone: settings.contactPhone,
    contactEmail: settings.contactEmail,
    address: settings.address,
    telegramUrl: settings.telegramUrl,
    youtubeChannelUrl: settings.youtubeChannelUrl,
    whatsappUrl: settings.whatsappUrl,
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({
      academyName: settings.academyName,
      tagline: settings.tagline,
      logoUrl: settings.logoUrl,
      primaryColor: settings.primaryColor,
      accentColor: settings.accentColor,
      contactPhone: settings.contactPhone,
      contactEmail: settings.contactEmail,
      address: settings.address,
      telegramUrl: settings.telegramUrl,
      youtubeChannelUrl: settings.youtubeChannelUrl,
      whatsappUrl: settings.whatsappUrl,
    });
  }, [settings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await saveAppSettings(form);
      await onSaved();
      setNotice('Branding, theme colors, and contact links saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const primary = safeHexColor(form.primaryColor, '#1e3a8a');
  const accent = safeHexColor(form.accentColor, '#0f766e');

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Branding &amp; Social Links</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Control academy logo, name, theme colors, contact info, YouTube, Telegram, and WhatsApp links live.
        </p>
      </div>

      {/* Live Preview Strip */}
      <div
        className="rounded-2xl p-5 text-white flex flex-wrap items-center justify-between gap-4"
        style={{ backgroundColor: primary }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {form.logoUrl ? (
            <img
              src={form.logoUrl}
              alt="Academy logo preview"
              className="w-11 h-11 rounded-xl object-cover bg-white/10 shrink-0"
            />
          ) : (
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-lg shrink-0"
              style={{ backgroundColor: accent }}
            >
              {(form.academyName || 'P').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-base font-extrabold truncate">{form.academyName || 'Pratibimb Academy'}</div>
            <div className="text-xs text-white/80 truncate">{form.tagline}</div>
          </div>
        </div>
        <span
          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white shrink-0"
          style={{ backgroundColor: accent }}
        >
          Accent Preview
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <ImageUploadField
          label="Academy Logo"
          value={form.logoUrl}
          onChange={(url) => setForm((f) => ({ ...f, logoUrl: url }))}
          folder="branding"
          placeholder="https://… logo image URL or Google Drive image link"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Academy Name *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={form.academyName}
              onChange={(e) => setForm((f) => ({ ...f, academyName: e.target.value }))}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tagline</label>
            <input
              type="text"
              maxLength={240}
              value={form.tagline}
              onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Primary Theme Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={primary}
                onChange={(e) => setForm((f) => ({ ...f, primaryColor: e.target.value }))}
                className="w-11 h-10 rounded-lg border border-slate-300 p-1 cursor-pointer"
              />
              <input
                type="text"
                value={form.primaryColor}
                onChange={(e) => setForm((f) => ({ ...f, primaryColor: e.target.value }))}
                placeholder="#1e3a8a"
                className="flex-1 h-10 px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Accent Theme Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={accent}
                onChange={(e) => setForm((f) => ({ ...f, accentColor: e.target.value }))}
                className="w-11 h-10 rounded-lg border border-slate-300 p-1 cursor-pointer"
              />
              <input
                type="text"
                value={form.accentColor}
                onChange={(e) => setForm((f) => ({ ...f, accentColor: e.target.value }))}
                placeholder="#0f766e"
                className="flex-1 h-10 px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Contact &amp; Community Links</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Contact Phone</label>
            <input
              type="text"
              maxLength={40}
              value={form.contactPhone}
              onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
              placeholder="+91 98765 43210"
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Contact Email</label>
            <input
              type="email"
              maxLength={180}
              value={form.contactEmail}
              onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
              placeholder="contact@pratibimbacademy.in"
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Academy Address</label>
            <input
              type="text"
              maxLength={400}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="Patna / Prayagraj / Online"
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">YouTube Channel URL</label>
            <input
              type="url"
              maxLength={600}
              value={form.youtubeChannelUrl}
              onChange={(e) => setForm((f) => ({ ...f, youtubeChannelUrl: e.target.value }))}
              placeholder="https://youtube.com/@..."
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Telegram Channel URL</label>
            <input
              type="url"
              maxLength={600}
              value={form.telegramUrl}
              onChange={(e) => setForm((f) => ({ ...f, telegramUrl: e.target.value }))}
              placeholder="https://t.me/..."
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">WhatsApp Link (optional)</label>
            <input
              type="url"
              maxLength={600}
              value={form.whatsappUrl}
              onChange={(e) => setForm((f) => ({ ...f, whatsappUrl: e.target.value }))}
              placeholder="https://wa.me/91..."
              className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">{error}</div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 inline-flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {notice}
        </div>
      )}

      <div>
        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] px-6 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving…' : 'Save Branding & Links'}
        </button>
      </div>
    </form>
  );
}
