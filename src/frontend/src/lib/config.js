// Runtime configuration read from Vite env variables (see .env.example).
const env = import.meta.env;

export const API_BASE_URL = (env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/+$/, '');
export const API_TIMEOUT_MS = Number(env.VITE_API_TIMEOUT_MS) || 60000;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const cloudinaryConfig = {
  cloudName: env.VITE_CLOUDINARY_CLOUD_NAME,
  uploadPreset: env.VITE_CLOUDINARY_UPLOAD_PRESET,
};
