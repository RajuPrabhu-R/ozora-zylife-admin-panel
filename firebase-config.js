import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";


const firebaseConfig = {
  apiKey: "AIzaSyAjoyH4BsxGxkAPw29TIUObsmZdBzLam-0",
  authDomain: "ozora-zylife.firebaseapp.com",
  projectId: "ozora-zylife",
  storageBucket: "ozora-zylife.firebasestorage.app",
  messagingSenderId: "402635415486",
  appId: "1:402635415486:web:6d97bbc277125036c7e3ef",
  measurementId: "G-TY8S4YFB7P"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
