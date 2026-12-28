import { createContext, use, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, Tap, Txt, type IconName } from './components';
import { MIN_TARGET, radius, space } from './theme';
import { usePalette } from './theme-context';

/** Bottom sheet: the choices land where the thumb already is. */
export function Sheet({ visible, onClose, title, children }: {
  visible: boolean;
  onClose(): void;
  title: string;
  children: ReactNode;
}) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={{ position: 'absolute', inset: 0, backgroundColor: palette.scrim }}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: palette.surface, borderTopLeftRadius: radius.l, borderTopRightRadius: radius.l, maxHeight: '80%',
            paddingTop: space.xl, paddingBottom: insets.bottom + space.l,
          }}>
          <Txt variant="title" accessibilityRole="header" style={{ paddingHorizontal: space.xl, paddingBottom: space.s }}>{title}</Txt>
          <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function SheetRow({ icon, label, detail, selected, danger, onPress }: {
  icon?: IconName;
  label: string;
  detail?: string;
  selected?: boolean;
  danger?: boolean;
  onPress(): void;
}) {
  const tone = danger ? 'danger' : 'text';
  return (
    <Tap
      onPress={onPress}
      accessibilityState={{ selected: !!selected }}
      style={{ minHeight: MIN_TARGET + 4, flexDirection: 'row', alignItems: 'center', gap: space.l, paddingHorizontal: space.xl, paddingVertical: space.s }}>
      {icon && <Icon name={icon} tone={danger ? 'danger' : 'textMuted'} />}
      <View style={{ flex: 1 }}>
        <Txt tone={tone}>{label}</Txt>
        {detail && <Txt variant="small" tone="textMuted">{detail}</Txt>}
      </View>
      {selected && <Icon name="check" tone="primary" />}
    </Tap>
  );
}

interface Question {
  title: string;
  message: string;
  confirm?: string;
  cancel?: string;
  danger?: boolean;
}

interface Dialogs {
  /** Resolves true only when the user confirms. */
  ask(question: Question & { confirm: string }): Promise<boolean>;
  tell(title: string, message: string): Promise<void>;
}

const DialogContext = createContext<Dialogs | null>(null);

export function useDialogs(): Dialogs {
  const dialogs = use(DialogContext);
  if (!dialogs) throw new Error('useDialogs needs DialogProvider');
  return dialogs;
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const palette = usePalette();
  const [question, setQuestion] = useState<Question | null>(null);
  const [asked, setAsked] = useState(0);
  const answer = useRef<((value: boolean) => void) | null>(null);

  const open = useCallback((next: Question) => {
    answer.current?.(false);
    setQuestion(next);
    setAsked((count) => count + 1);
    return new Promise<boolean>((resolve) => { answer.current = resolve; });
  }, []);
  const close = (value: boolean) => {
    setQuestion(null);
    answer.current?.(value);
    answer.current = null;
  };
  const dialogs = useMemo<Dialogs>(
    () => ({ ask: open, tell: async (title, message) => { await open({ title, message }); } }),
    [open],
  );

  return (
    <DialogContext value={dialogs}>
      {children}
      {/* A new modal for each question, so it opens above any other that is already on screen. */}
      <Modal key={asked} visible={!!question} transparent animationType="fade" onRequestClose={() => close(false)} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, justifyContent: 'center', padding: space.xl, backgroundColor: palette.scrim }}>
          {question && (
            <View
              accessibilityViewIsModal
              accessibilityRole="alert"
              style={{ backgroundColor: palette.surface, borderRadius: radius.l, padding: space.xl, gap: space.s, alignSelf: 'center', width: '100%', maxWidth: 400 }}>
              <Txt variant="title" accessibilityRole="header">{question.title}</Txt>
              <Txt tone="textMuted">{question.message}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: space.s, marginTop: space.l }}>
                {question.confirm ? (
                  <>
                    <Button kind="secondary" label={question.cancel ?? 'Cancelar'} onPress={() => close(false)} />
                    <Button kind={question.danger ? 'danger' : 'primary'} label={question.confirm} onPress={() => close(true)} />
                  </>
                ) : (
                  <Button label="Entendido" onPress={() => close(false)} />
                )}
              </View>
            </View>
          )}
        </View>
      </Modal>
    </DialogContext>
  );
}
