export class VortexError extends Error {
  constructor(message, code = 'VORTEX_ERROR', userMessage = null) {
    super(message);
    this.name = 'VortexError';
    this.code = code;
    this.userMessage = userMessage || message;
  }
}

export function formatUserError(err) {
  if (!err) return 'Ocorreu um erro inesperado. Tente novamente em instantes.';
  if (err instanceof VortexError) return err.userMessage;
  if (err.code === 50013) {
    return 'Não tenho permissão suficiente no Discord para concluir esta ação.';
  }
  if (err.code === 50001) {
    return 'Não tenho acesso a este canal ou recurso.';
  }
  if (err.code === 10008) {
    return 'A mensagem de referência não existe mais.';
  }
  if (err.code === 10062) {
    return 'Esta interação expirou. Execute o comando novamente.';
  }
  return `Ocorreu um erro interno: ${String(err.message || err).slice(0, 180)}`;
}

export function installProcessGuards(log) {
  process.on('unhandledRejection', (reason) => {
    log.error('Unhandled Promise Rejection', reason instanceof Error ? reason : String(reason));
  });
  process.on('uncaughtException', (err) => {
    log.error('Uncaught Exception', err);
  });
}
