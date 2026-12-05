import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import type { PickedFile } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { C, R } from '@/lib/theme';
import { Icon } from './Icon';
import { T } from './ui';

/** Web only: drag a PDF or photo onto the box, or click it to choose a file. */
export function DropZone({ onFile, onBrowse, busy }: { onFile: (f: PickedFile) => void; onBrowse: () => void; busy?: boolean }) {
  const { t } = useT();
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const cb = useRef(onFile);
  cb.current = onFile;
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as unknown as HTMLElement | null;
    if (!el) return;
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    const enter = (e: Event) => { stop(e); setOver(true); };
    const leave = (e: Event) => { stop(e); setOver(false); };
    const drop = (e: DragEvent) => {
      stop(e); setOver(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) cb.current({ uri: '', name: f.name, mimeType: f.type, file: f });
    };
    // A file dropped outside the box must not make the browser navigate away to it.
    const guard = (e: Event) => e.preventDefault();
    el.addEventListener('dragenter', enter);
    el.addEventListener('dragover', enter);
    el.addEventListener('dragleave', leave);
    el.addEventListener('drop', drop as EventListener);
    window.addEventListener('dragover', guard);
    window.addEventListener('drop', guard);
    return () => {
      el.removeEventListener('dragenter', enter);
      el.removeEventListener('dragover', enter);
      el.removeEventListener('dragleave', leave);
      el.removeEventListener('drop', drop as EventListener);
      window.removeEventListener('dragover', guard);
      window.removeEventListener('drop', guard);
    };
  }, []);

  return (
    <Pressable ref={ref} onPress={onBrowse} disabled={busy}
      style={(state) => [styles.zone, (over || (state as { hovered?: boolean }).hovered) && styles.zoneHover, over && styles.zoneOver]}>
      {busy ? <ActivityIndicator color={C.primary} /> : (
        <View style={styles.iconWrap}><Icon name="upload" size={24} color={C.primary} /></View>
      )}
      <T v="bodyStrong" color={C.primaryDeep} align="center">{busy ? t('uploading') : over ? t('dropActive') : t('dropTitle')}</T>
      {!busy ? <T v="caption" color={C.muted} align="center">{t('dropSub')}</T> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  zone: { marginTop: 16, minHeight: 148, borderRadius: R.md + 2, borderWidth: 2, borderStyle: 'dashed', borderColor: '#CFC9FF', backgroundColor: '#F7F6FF', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 18 },
  zoneHover: { borderColor: C.primary, backgroundColor: '#F1EFFF' },
  zoneOver: { backgroundColor: '#E6E2FF' },
  iconWrap: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#E9E6FF', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
