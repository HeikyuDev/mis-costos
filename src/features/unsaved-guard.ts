import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import { useDialogs } from '@/ui/overlay';

/** Asks before losing edits. Call the returned function to leave on purpose. */
export function useUnsavedGuard(dirty: boolean, onDiscard?: () => void): (go: () => void) => void {
  const dialogs = useDialogs();
  const [leaving, setLeaving] = useState<{ go: () => void } | null>(null);

  usePreventRemove(dirty && !leaving, ({ repeat }) => {
    void dialogs
      .ask({
        title: '¿Descartar los cambios?',
        message: 'Lo que modificó en esta pantalla no se guardó.',
        cancel: 'Seguir editando',
        confirm: 'Descartar',
        danger: true,
      })
      .then((discard) => {
        if (!discard) return;
        onDiscard?.();
        setLeaving({ go: repeat });
      });
  });
  // Navigates only once the guard is already off.
  useEffect(() => { leaving?.go(); }, [leaving]);
  return (go) => setLeaving({ go });
}
