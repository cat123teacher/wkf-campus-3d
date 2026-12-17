import { initializeApp, getApps } from 'firebase/app';
import { getDatabase } from 'firebase/database';

export const firebaseConfig = {
  apiKey: 'AIzaSyDVbgbJez1xPKBWWGHVBrTrllFR4zc_0to',
  authDomain: 'wkf-campus-chat.firebaseapp.com',
  databaseURL: 'https://wkf-campus-chat-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'wkf-campus-chat',
  storageBucket: 'wkf-campus-chat.firebasestorage.app',
  messagingSenderId: '1005286017195',
  appId: '1:1005286017195:web:949823bb3a15aff2538fee',
};

let app = null;
let db = null;
let firebaseInitError = null;

try {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  db = getDatabase(app);
} catch (err) {
  firebaseInitError = err;
  console.warn('[Firebase] Initialization failed:', err);
}

export { app, db, firebaseInitError };
