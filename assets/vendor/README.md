مكتبات جاهزة مجمّعة بأداة esbuild ومستضافة هنا كي لا يعتمد الموقع على خوادم خارجية:

- `firebase.js`: ‏Firebase JS SDK 13.5.1 ‏(app، auth، firestore/lite)، رخصة Apache-2.0. لإضافة دالة: عدّل ملف `entry.js` الآتي ثم نفّذ `esbuild entry.js --bundle --minify --format=esm --legal-comments=none --outfile=firebase.js`

```js
export { initializeApp } from 'firebase/app';
export { getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut, onAuthStateChanged, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification } from 'firebase/auth';
export { getFirestore, connectFirestoreEmulator, doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, query, where, serverTimestamp, Bytes, getCount } from 'firebase/firestore/lite';
```

- `pdf-lib.js`: ‏pdf-lib 1.17.1، رخصة MIT. تُحمّل فقط عند رفع صفحات الكتاب.
