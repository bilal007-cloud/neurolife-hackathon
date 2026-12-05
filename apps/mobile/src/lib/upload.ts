import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';

import { api, PickedFile } from './api';
import { useSession } from './store';

export type Source = 'file' | 'library' | 'camera';

async function pick(source: Source): Promise<PickedFile | null> {
  if (source === 'file') {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*', 'text/plain'], copyToCacheDirectory: true, multiple: false,
    });
    if (res.canceled || !res.assets?.length) return null;
    const a = res.assets[0];
    return { uri: a.uri, name: a.name, mimeType: a.mimeType, file: a.file ?? null };
  }
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, allowsEditing: Platform.OS !== 'web' };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  return { uri: a.uri, name: a.fileName ?? `report-${Date.now()}.jpg`, mimeType: a.mimeType ?? 'image/jpeg', file: a.file ?? null };
}

export function useUpload() {
  const qc = useQueryClient();
  const lang = useSession((s) => s.lang);
  const m = useMutation({
    mutationFn: async (source: Source | PickedFile) => {
      const file = typeof source === 'string' ? await pick(source) : source;
      if (!file) return null;
      return api.upload(file, lang);
    },
    onSuccess: (report) => {
      if (!report) return;
      qc.invalidateQueries({ queryKey: ['reports'] });
      qc.invalidateQueries({ queryKey: ['usage'] });
      router.push({ pathname: '/report/[id]', params: { id: report.id } });
    },
    onError: (e: Error) => {
      if (Platform.OS === 'web') window.alert(e.message);
      else Alert.alert('NeuroLife', e.message);
    },
  });
  return { upload: m.mutate, uploading: m.isPending };
}
