import { ImagePlus, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fetchCompanyBranding, uploadCompanyLogo, updateCompanyLogo, updateCompanyBranding, type CompanyBranding } from '../../app/api';
import { BusyIndicator, ScreenHeading } from '../shared/ScreenPrimitives';
import './CompanyBranding.css';

export function CompanyBrandingScreen({ onBrandingChange }: { onBrandingChange: (branding: CompanyBranding) => void }) {
  const [branding, setBranding] = useState<CompanyBranding | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreviewUrl, setSelectedFilePreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [industry, setIndustry] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchCompanyBranding(controller.signal)
      .then((result) => {
        setBranding(result);
        setDisplayName(result.displayName);
        setLegalName(result.legalName ?? '');
        setIndustry(result.industry ?? '');
        setWebsiteUrl(result.websiteUrl ?? '');
        onBrandingChange(result);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
        setError(cause instanceof Error ? cause.message : 'Unable to load company branding.');
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [onBrandingChange]);

  useEffect(() => {
    if (!selectedFile) {
      setSelectedFilePreviewUrl(null);
      return;
    }
    const previewUrl = URL.createObjectURL(selectedFile);
    setSelectedFilePreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [selectedFile]);

  const saveLogo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile || !branding) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(selectedFile.type)) {
      setError('Choose a PNG, JPEG, or WebP image.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await uploadCompanyLogo(selectedFile, branding.companyId);
      setBranding(updated);
      onBrandingChange(updated);
      setSelectedFile(null);
      setSelectedFilePreviewUrl(null);
      if (fileInput.current) fileInput.current.value = '';
      setSuccess('Company logo saved.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to save the company logo.');
    } finally {
      setSaving(false);
    }
  };

  const saveDetails = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await updateCompanyBranding({
        displayName: displayName.trim(),
        legalName: legalName.trim(),
        industry: industry.trim() || undefined,
        websiteUrl: websiteUrl.trim() || undefined,
      });
      setBranding(updated);
      setDisplayName(updated.displayName);
      setLegalName(updated.legalName ?? '');
      setIndustry(updated.industry ?? '');
      setWebsiteUrl(updated.websiteUrl ?? '');
      onBrandingChange(updated);
      setSuccess('Company details saved.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to save company details.');
    } finally {
      setSaving(false);
    }
  };

  const removeLogo = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await updateCompanyLogo(null);
      setBranding(updated);
      onBrandingChange(updated);
      setSuccess('Company logo removed.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to remove the company logo.');
    } finally {
      setSaving(false);
    }
  };

  return <>
    <ScreenHeading eyebrow="Workspace settings" title="Company branding" description="Upload a company logo to show alongside the app name in your workspace." action="Choose logo" onAction={() => fileInput.current?.click()} />
    <section className="panel company-branding-panel">
      <div className="company-logo-preview" aria-label="Company logo preview">
        {selectedFilePreviewUrl
          ? <img src={selectedFilePreviewUrl} alt="Selected company logo preview" />
          : branding?.logoUrl
            ? <img src={branding.logoUrl} alt={`${branding.displayName} logo`} />
          : <span><ImagePlus size={25} /> No logo uploaded</span>}
      </div>
      <div className="company-branding-details">
        <h2>{branding?.displayName ?? 'Company logo'}</h2>
        <p>Use a PNG, JPEG, or WebP image. The logo appears in the workspace sidebar next to the app name.</p>
        <form className="company-details-form" onSubmit={(event) => void saveDetails(event)}>
          {loading ? (
            <div className="company-details-loading" role="status">
              <BusyIndicator label="Loading company details..." />
            </div>
          ) : (
            <>
              <div className="form-grid">
                <label className="field-label" htmlFor="company-display-name">
                  Company name
                  <input id="company-display-name" className="form-input" value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={200} required disabled={saving} />
                </label>
                <label className="field-label" htmlFor="company-legal-name">
                  Legal name
                  <input id="company-legal-name" className="form-input" value={legalName} onChange={(event) => setLegalName(event.target.value)} minLength={2} maxLength={200} required disabled={saving} />
                </label>
                <label className="field-label" htmlFor="company-industry">
                  Industry
                  <input id="company-industry" className="form-input" value={industry} onChange={(event) => setIndustry(event.target.value)} maxLength={100} disabled={saving} />
                </label>
                <label className="field-label" htmlFor="company-website">
                  Website
                  <input id="company-website" className="form-input" type="url" value={websiteUrl} onChange={(event) => setWebsiteUrl(event.target.value)} maxLength={2048} placeholder="https://" disabled={saving} />
                </label>
              </div>
              <button className="secondary-button" type="submit" disabled={saving}>
                {saving ? <BusyIndicator label="Saving details..." /> : 'Save details'}
              </button>
            </>
          )}
        </form>
        <form onSubmit={(event) => void saveLogo(event)}>
          <label className="field-label" htmlFor="company-logo-file">Logo image</label>
          <input
            ref={fileInput}
            id="company-logo-file"
            className="company-logo-input"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Choose a company logo"
            onChange={(event) => setSelectedFile(event.currentTarget.files?.[0] ?? null)}
            disabled={saving || loading}
          />
          {selectedFile && <p className="company-logo-selection">{selectedFile.name}</p>}
          <div className="company-branding-actions">
            <button className="primary-button" type="submit" disabled={!selectedFile || saving || loading}>
              <Upload size={15} /> {saving ? 'Saving...' : 'Save logo'}
            </button>
            {branding?.logoFileAssetId && <button className="secondary-button" type="button" onClick={() => void removeLogo()} disabled={saving}>
              <Trash2 size={15} /> Remove logo
            </button>}
          </div>
        </form>
        {error && <p className="company-branding-message error" role="alert">{error}</p>}
        {success && <p className="company-branding-message success" role="status">{success}</p>}
        {loading && <p className="company-branding-message"><BusyIndicator label="Loading company branding..." /></p>}
      </div>
    </section>
  </>;
}
