import { useSyncExternalStore } from 'react';

const storageKey = 'resumelens-theme';
const changeEvent = 'resumelens-theme-change';

function readPreference() {
  try {
    return localStorage.getItem(storageKey) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}
export function initializeTheme() {
  document.documentElement.dataset.theme = readPreference();
}
function snapshot() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}
function subscribe(notify) {
  const onStorage = (event) => {
    if (event.key === storageKey || event.key === null) {
      document.documentElement.dataset.theme = readPreference();
      notify();
    }
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(changeEvent, notify);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(changeEvent, notify);
  };
}
export function setTheme(theme) {
  const selected = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = selected;
  try {
    localStorage.setItem(storageKey, selected);
  } catch {
    // The theme still applies for this page when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(changeEvent));
}
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, snapshot, () => 'dark');
  return [theme, setTheme];
}
