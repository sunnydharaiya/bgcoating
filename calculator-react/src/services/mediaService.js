// src/services/mediaService.js
import { getApiBaseUrl, getAuthToken } from '../utils/api';

function readFileAsDataUrl(fileOrBlob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Failed to read file as data URL'));
    reader.readAsDataURL(fileOrBlob);
  });
}

/**
 * Upload a File object to /api/v1/uploads/media/.
 * Falls back cleanly to FileReader.readAsDataURL(file) when offline or if the request fails.
 */
export async function uploadMediaFile(file, folder = 'general') {
  if (!file) {
    throw new Error('No file provided');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder || 'general');

  const headers = {};
  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Token ${token}`;
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/uploads/media/`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (res.ok) {
      return await res.json();
    }
    console.warn(`[mediaService] Upload failed with HTTP ${res.status}, falling back to data URL.`);
  } catch (err) {
    console.warn('[mediaService] Network error during upload, falling back to data URL:', err);
  }

  const dataUrl = await readFileAsDataUrl(file);
  return {
    url: dataUrl,
    absolute_url: dataUrl,
    path: null,
    filename: file.name || 'file',
    content_type: file.type || '',
    size: file.size || 0,
    offline: true,
  };
}

/**
 * Wrap a Blob in a File and upload it via uploadMediaFile with data URL fallback.
 */
export async function uploadBlob(blob, filename = 'capture.jpg', folder = 'general') {
  if (!blob) {
    throw new Error('No blob provided');
  }

  const file = new File([blob], filename, {
    type: blob.type || 'image/jpeg',
  });
  return uploadMediaFile(file, folder);
}
