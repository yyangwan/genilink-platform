export function confirmDraftExit() {
  return window.dispatchEvent(new Event('genilink:draft-exit', { cancelable: true }));
}
