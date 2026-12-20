import { useCallback, useRef, useState } from 'react';

/** Small message at the top of the screen. */
export function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const show = useCallback((text, isError = false) => {
    clearTimeout(timer.current);
    setToast({ text, isError });
    timer.current = setTimeout(() => setToast(null), isError ? 5000 : 3000);
  }, []);
  const node = toast ? (
    <div role="status" className={`toast glass strong${toast.isError ? ' err' : ''}`}>{toast.text}</div>
  ) : null;
  return [node, show];
}
