import { useState, type FormEvent } from 'react';
import type { BikeType } from '@bikefit/shared';
import type { NewBike } from '../state/fleetStore';

export interface BikeFormModalProps {
  variant: 'onboarding' | 'drawer';
  bikeType: BikeType;
  onBikeTypeChange: (type: BikeType) => void;
  onSubmit: (bike: NewBike) => void;
  onCancel?: () => void;
}

const TYPES: { id: BikeType; label: string; hint: string }[] = [
  { id: 'road', label: 'Road Bike', hint: '25–32 mm tires · hoods / drops' },
  { id: 'mtb', label: 'Mountain Bike', hint: '2.2"–2.5" tires · trail & descents' },
];

const field = 'mt-1 min-h-11 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-cta-secondary)] px-3 py-2 text-[var(--ink-primary)]';

export function BikeFormModal({ variant, bikeType, onBikeTypeChange, onSubmit, onCancel }: BikeFormModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [withSampleWear, setWithSampleWear] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError('Bicycle name is required.');
    onSubmit({ name: trimmed, description: description.trim(), bikeType, withSampleWear });
  };

  const onboarding = variant === 'onboarding';
  return (
    <form
      noValidate
      onSubmit={submit}
      role={onboarding ? undefined : 'dialog'}
      aria-label={onboarding ? 'Create your first bicycle' : 'Add bicycle'}
      className={`flex flex-col gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 backdrop-blur ${onboarding ? 'w-full max-w-md' : 'fixed inset-y-0 right-0 z-20 w-full max-w-md overflow-y-auto'}`}
    >
      <h2 className="font-[family-name:var(--font-display)] text-3xl uppercase tracking-wide">
        {onboarding ? 'Create your first bicycle' : 'Add bicycle'}
      </h2>
      <label className="text-sm text-[var(--ink-secondary)]">
        Bicycle name
        <input
          value={name}
          maxLength={60}
          aria-invalid={!!error}
          aria-describedby={error ? 'bike-name-error' : undefined}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          className={field}
        />
      </label>
      {error && (
        <p id="bike-name-error" role="alert" className="-mt-2 text-sm text-[var(--status-critical)]">
          {error}
        </p>
      )}
      <label className="text-sm text-[var(--ink-secondary)]">
        Description
        <textarea value={description} maxLength={160} rows={2} onChange={(e) => setDescription(e.target.value)} className={field} />
      </label>
      <div role="radiogroup" aria-label="Bike type" className="grid grid-cols-2 gap-3">
        {TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={bikeType === t.id}
            onClick={() => onBikeTypeChange(t.id)}
            className={`min-h-11 rounded-md border p-3 text-left ${bikeType === t.id ? 'border-[var(--border-active)]' : 'border-[var(--border-subtle)]'}`}
          >
            <span className="block font-[family-name:var(--font-display)] text-lg uppercase">{t.label}</span>
            <span className="block text-xs text-[var(--ink-muted)]">{t.hint}</span>
          </button>
        ))}
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--ink-secondary)]">
        <input type="checkbox" checked={withSampleWear} onChange={(e) => setWithSampleWear(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
        Pre-load sample wear mileage
      </label>
      <div className="flex gap-3">
        <button type="submit" className="min-h-11 flex-1 rounded-md bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-ink)]">
          {onboarding ? 'Create bicycle' : 'Park in garage'}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="min-h-11 rounded-md border border-[var(--border-subtle)] px-4 py-2">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
