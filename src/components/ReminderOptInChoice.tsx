export function ReminderOptInChoice({ enabled, onChange, disabled }: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-bold">Deseja ativar as notificações?</legend>
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map((choice) => (
          <button key={String(choice)} type="button" disabled={disabled}
            aria-pressed={enabled === choice} onClick={() => onChange(choice)}
            className={(enabled === choice ? 'app-btn-primary' : 'app-btn-secondary') + ' min-h-11 rounded-xl px-3 text-sm font-bold'}>
            {choice ? 'Sim, ativar' : 'Não, por enquanto'}
          </button>
        ))}
      </div>
      {!enabled && (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Os lembretes podem ajudar a organizar sua rotina pessoal, lembrar das pausas e fechar o caixa do dia. Você pode ativá-los quando quiser.
        </p>
      )}
    </fieldset>
  );
}
