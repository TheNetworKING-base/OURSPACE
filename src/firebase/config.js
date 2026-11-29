// Firebase configuration — replace these defaults with your own SDK values if needed.
// Environment variables (VITE_FIREBASE_*) take precedence when set at build time.
// Firebase web config values are public by design; database security rules protect data.

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCqzoQQ1-xJyB9b9TgIAG6h_QNSpZE2DDg',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'share-it-f7896.firebaseapp.com',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || 'https://share-it-f7896-default-rtdb.firebaseio.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'share-it-f7896',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'share-it-f7896.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '403523823894',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:403523823894:web:a8e0e0018d15b5c03d4837',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-4MKK4NMRNE',
}
