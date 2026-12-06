import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, errorMessage, fieldErrors } from '../api';
import { CATEGORIES } from '../constants';
import { useToast } from '../context/ToastContext';

const empty = {
  title: '',
  description: '',
  category: '',
  color: '',
  brand: '',
  distinctiveMarks: '',
  location: '',
  eventDate: '',
  privateHint: '',
};

function localISO(date) {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 10);
}

export function ReportItem() {
  const { kind, id } = useParams();
  const navigate = useNavigate();
  const push = useToast();
  const lost = kind === 'lost';
  const validKind = kind === 'lost' || kind === 'found';
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(empty);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(id));

  const bounds = useMemo(() => {
    const oldest = new Date();
    oldest.setFullYear(oldest.getFullYear() - 5);
    return { min: localISO(oldest), max: localISO(new Date()) };
  }, []);

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    api.get(`/api/items/${id}`)
      .then(({ data }) => {
        if (!active) return;
        const item = data.item;
        if (!item.mine) {
          setError('You can only edit your own report.');
          return;
        }
        setForm({
          title: item.title || '',
          description: item.description || '',
          category: item.category || '',
          color: item.color || '',
          brand: item.brand || '',
          distinctiveMarks: item.distinctiveMarks || '',
          location: item.location || '',
          eventDate: item.eventDate ? localISO(new Date(item.eventDate)) : '',
          privateHint: item.privateHint || '',
        });
      })
      .catch((err) => setError(errorMessage(err, 'That report could not be opened.')))
      .finally(() => setLoading(false));
    return () => {
      active = false;
    };
  }, [id]);

  if (!validKind) {
    return <p className="page note">Choose a lost report or a found report.</p>;
  }

  function set(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function validateStep() {
    const next = {};
    if (form.title.trim().length < 3) next.title = 'Give the item a title of at least 3 characters.';
    if (form.description.trim().length < 20) next.description = 'Describe it in at least 20 characters, so it can be compared.';
    if (!CATEGORIES.includes(form.category)) next.category = 'Choose a category.';
    if (form.location.trim().length < 2) next.location = 'Say where it was lost or found.';
    if (!form.eventDate) next.eventDate = 'Choose the date.';
    else if (form.eventDate > bounds.max || form.eventDate < bounds.min) next.eventDate = 'Choose a date within the last five years, and not in the future.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!validateStep()) {
      setStep(0);
      return;
    }
    setBusy(true);
    setError('');
    const data = new FormData();
    data.append('type', lost ? 'lost' : 'found');
    for (const [key, value] of Object.entries(form)) data.append(key, value);
    files.forEach((file) => data.append('images', file));
    try {
      const response = id
        ? await api.put(`/api/items/${id}`, data)
        : await api.post('/api/items', data);
      push(id ? 'Report updated. It will be compared again.' : 'Report filed. Comparison has started.');
      navigate(`/items/${response.data.item.id}`);
    } catch (err) {
      setError(errorMessage(err, 'The report could not be saved.'));
      setErrors(fieldErrors(err));
      setStep(0);
    } finally {
      setBusy(false);
    }
  }

  const previews = useMemo(
    () => files.map((file) => ({ name: `${file.name}-${file.size}`, url: URL.createObjectURL(file) })),
    [files]
  );
  useEffect(() => () => {
    previews.forEach((preview) => URL.revokeObjectURL(preview.url));
  }, [previews]);

  return (
    <div className="page narrow">
      <header className="page-head">
        <p className="eyebrow">{id ? 'Edit report' : lost ? 'Missing item' : 'Found item'}</p>
        <h1>{id ? 'Update this report' : lost ? 'Report something lost' : 'Report something found'}</h1>
        <ol className="steps" aria-label="Progress">
          {['Details', 'Photo', 'Check'].map((label, index) => (
            <li key={label} className={index === step ? 'current' : index < step ? 'done' : ''}>{label}</li>
          ))}
        </ol>
      </header>
      {loading ? <p className="quiet">Loading the report…</p> : (
        <form className="card form" onSubmit={onSubmit}>
          {step === 0 && (
            <>
              <label>Title<input value={form.title} onChange={set('title')} maxLength={80} required />{errors.title && <small>{errors.title}</small>}</label>
              <label>Category
                <select value={form.category} onChange={set('category')} required>
                  <option value="">Choose</option>
                  {CATEGORIES.map((entry) => <option key={entry}>{entry}</option>)}
                </select>
                {errors.category && <small>{errors.category}</small>}
              </label>
              <div className="split">
                <label>Color<input value={form.color} onChange={set('color')} maxLength={40} /></label>
                <label>Brand<input value={form.brand} onChange={set('brand')} maxLength={60} /></label>
              </div>
              <label>Distinctive marks<input value={form.distinctiveMarks} onChange={set('distinctiveMarks')} maxLength={300} placeholder="A crack, an engraving, a sticker" /></label>
              <label>Place<input value={form.location} onChange={set('location')} maxLength={140} required />{errors.location && <small>{errors.location}</small>}</label>
              <label>Date
                <input type="date" value={form.eventDate} min={bounds.min} max={bounds.max} onChange={set('eventDate')} required />
                {errors.eventDate && <small>{errors.eventDate}</small>}
              </label>
              <label>Description
                <textarea value={form.description} onChange={set('description')} minLength={20} maxLength={2000} rows={5} required />
                {errors.description && <small>{errors.description}</small>}
              </label>
            </>
          )}
          {step === 1 && (
            <>
              <label>Photos <span className="quiet">up to 3, JPEG, PNG, or WebP, 5 MB each</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => setFiles(Array.from(event.target.files || []).slice(0, 3))}
                />
              </label>
              <p className="quiet">Only the first photo is sent to the comparison model, together with the written details. If you add no photo, and the other report has one, that single photo is used instead.</p>
              <div className="previews">
                {previews.map((preview) => <img key={preview.name} src={preview.url} alt="" />)}
              </div>
              <label>Private hint <span className="quiet">never sent to the model, shown only to you and, after a confirmed match, used by you to check the other person</span>
                <textarea value={form.privateHint} onChange={set('privateHint')} maxLength={300} rows={3} placeholder="Something only the owner would know" />
              </label>
            </>
          )}
          {step === 2 && (
            <div className="review-copy">
              <h2>{form.title || 'Untitled'}</h2>
              <p>{lost ? 'Missing' : 'Found'} · {form.category || 'No category'} · {form.eventDate || 'No date'}</p>
              <p>{form.location}</p>
              <p>{form.description}</p>
              <p className="quiet">{form.color || 'No color'} · {form.brand || 'No brand'} · {form.distinctiveMarks || 'No distinctive marks'}</p>
              <p className="quiet">{files.length ? `${files.length} new photo${files.length > 1 ? 's' : ''} attached.` : 'No new photo attached.'}</p>
            </div>
          )}
          {error && <p className="note">{error}</p>}
          <div className="form-actions">
            {step > 0 && <button className="btn btn-ghost" type="button" onClick={() => setStep((value) => value - 1)}>Back</button>}
            {step < 2 && (
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  if (step === 0 && !validateStep()) return;
                  setStep((value) => value + 1);
                }}
              >
                Continue
              </button>
            )}
            {step === 2 && <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'File report'}</button>}
          </div>
        </form>
      )}
    </div>
  );
}
