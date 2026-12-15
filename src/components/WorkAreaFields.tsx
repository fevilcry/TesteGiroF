import { Bike, BriefcaseBusiness, Store } from 'lucide-react';
import type { WorkArea } from '../types/app';
import { WORK_AREAS } from '../utils/workAreas';

const choices = [
  { id: 'road', Icon: Bike },
  { id: 'services', Icon: BriefcaseBusiness },
  { id: 'business', Icon: Store },
] as const;

export function WorkAreaFields({ area, vehicleTools, onAreaChange, onVehicleToolsChange }: {
  area: WorkArea;
  vehicleTools: boolean;
  onAreaChange: (area: WorkArea) => void;
  onVehicleToolsChange: (enabled: boolean) => void;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-extrabold">Ramo de atuação</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {choices.map(({ id, Icon }) => (
          <button key={id} type="button" aria-pressed={area === id} onClick={() => onAreaChange(id)}
            className="app-choice flex min-h-16 items-start gap-3 rounded-2xl p-3 text-left">
            <Icon size={20} aria-hidden="true" className="mt-1 shrink-0" />
            <span>
              <span className="block text-sm font-extrabold">{WORK_AREAS[id].label}</span>
              <span className="block text-xs leading-relaxed">{WORK_AREAS[id].detail}</span>
            </span>
          </button>
        ))}
      </div>
      {area !== 'road' && (
        <label className="app-surface-elevated flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold">
          <input type="checkbox" checked={vehicleTools} onChange={(e) => onVehicleToolsChange(e.target.checked)}
            className="size-5 shrink-0" style={{ accentColor: 'var(--accent)' }} />
          Uso veículo e quero configurar deslocamento e rodízio
        </label>
      )}
    </fieldset>
  );
}
