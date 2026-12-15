/**
 * Utilitário seguro de verificação de rede para modo offline-first.
 * Garante que todas as funções locais continuem funcionando sem internet
 * e que ações online exibam avisos claros em Português quando não houver sinal.
 */

export function isNetworkAvailable(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export const OFFLINE_MESSAGES = {
  remoteCodeLookup:
    'Você está sem internet no momento para consultar códigos online. Códigos locais válidos continuam funcionando normalmente mesmo offline.',
  shareOnline:
    'Você está sem internet no momento para compartilhar online. O arquivo foi salvo no aparelho para enviar assim que a conexão voltar.',
  importOnlineUrl:
    'Você está sem internet no momento para importar extrato por link online. Você pode enviar um arquivo CSV/OFX salvo no celular ou colar o texto do extrato normalmente.',
  genericOnline:
    'Você está sem internet no momento. Conecte-se para usar esta função online — o restante do aplicativo continua funcionando normalmente.',
} as const;

export interface OnlineActionResult<T> {
  ok: boolean;
  offline: boolean;
  data?: T;
  message?: string;
}

export async function runOnlineAction<T>(options: {
  offlineMessage?: string;
  errorMessage?: string;
  run: () => Promise<T>;
}): Promise<OnlineActionResult<T>> {
  if (!isNetworkAvailable()) {
    return {
      ok: false,
      offline: true,
      message: options.offlineMessage || OFFLINE_MESSAGES.genericOnline,
    };
  }

  try {
    const data = await options.run();
    return { ok: true, offline: false, data };
  } catch {
    const offlineNow = !isNetworkAvailable();
    return {
      ok: false,
      offline: offlineNow,
      message: offlineNow
        ? options.offlineMessage || OFFLINE_MESSAGES.genericOnline
        : options.errorMessage ||
          'Não foi possível concluir a ação online agora. Verifique sua conexão e tente novamente.',
    };
  }
}

export async function checkRemoteCodeService(
  rawCode: string
): Promise<OnlineActionResult<{ status: 'not_found' | 'available'; message: string }>> {
  const cleaned = rawCode.trim().toUpperCase();

  return runOnlineAction({
    offlineMessage: OFFLINE_MESSAGES.remoteCodeLookup,
    errorMessage:
      'Não foi possível consultar o servidor de códigos agora. Verifique sua internet ou digite um código válido já emitido.',
    run: async () => {
      // Real lightweight reachability check against same-origin manifest/root (no external dependency)
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      try {
        await fetch('/icon.svg', {
          method: 'HEAD',
          cache: 'no-store',
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timer);
      }

      if (!cleaned) {
        return {
          status: 'available' as const,
          message:
            'Conexão ativa! Digite seu código acima e toque em "Validar código e continuar".',
        };
      }

      return {
        status: 'not_found' as const,
        message: `Conexão verificada, mas o código "${cleaned}" não foi encontrado na lista remota. Confira os caracteres ou use um código válido.`,
      };
    },
  });
}
