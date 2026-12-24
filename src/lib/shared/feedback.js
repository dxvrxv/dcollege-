/* UI notifications can be triggered from any event handler. UiHost renders them once at the app root. */
const uiEventListeners = new Set();
const emitUiEvent = event => uiEventListeners.forEach(eventListener => eventListener(event));

export const subscribeToUiEvents = listener => {
  uiEventListeners.add(listener);
  return () => uiEventListeners.delete(listener);
};

export function showToast(message, type = 'ok') {
  emitUiEvent({ kind: 'toast', msg: message, type });
}

/* Resolve with true if the user confirms the dialog. */
export function requestConfirmation(message, confirmLabel = 'Hapus') {
  return new Promise(resolve => emitUiEvent({ kind: 'ask', msg: message, ok: confirmLabel, resolve }));
}
