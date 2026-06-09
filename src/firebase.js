import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database"; // Realtime Database ke liye ye zaroori hai
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCUHFD9wp2ywOPiw9cvEw85ereRF135ESk",
  authDomain: "quick-chat-6544a.firebaseapp.com",
  projectId: "quick-chat-6544a",
  storageBucket: "quick-chat-6544a.firebasestorage.app",
  messagingSenderId: "265670284809",
  appId: "1:265670284809:web:c139a58ec89d20246fcad8",
  measurementId: "G-9SWXMJ481B"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app); // Ab ye Realtime Database instance hai
export const storage = getStorage(app);