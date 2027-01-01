/*
 * Iron Siege 100 — Optional Firebase Config (Gmail / Google Sign-In + Cloud Save + Real Friend Requests)
 *
 * To turn on real Google / Gmail Sign-In:
 *   1. Create a free project at https://console.firebase.google.com
 *   2. Enable Authentication -> Sign-in method -> Google
 *   3. Create a Firestore Database and deploy firestore.rules from this repo
 *   4. Authentication -> Settings -> Authorized domains -> add: iron-siege-100.onrender.com
 *   5. Project Settings -> Your apps -> Web app -> copy firebaseConfig and replace `null` below.
 */
window.IRON_SIEGE_FIREBASE = null;
/*
Example:
window.IRON_SIEGE_FIREBASE = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxx"
};
*/
