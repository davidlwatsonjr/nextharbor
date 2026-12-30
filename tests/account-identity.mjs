// Only resolved by the isolated account build. Never contact Firebase.
const user = { uid: 'fixture', email: 'person@example.com', providerData: [], getIdToken: async () => 'fixture' };
export const initializeApp = () => ({});
export const getAuth = () => ({ currentUser: user, authStateReady: async () => {} });
export const isSignInWithEmailLink = () => false;
export const onAuthStateChanged = (_, callback) => { callback(user); return () => {}; };
export class GoogleAuthProvider {}
export const EmailAuthProvider = {};
const unavailable = () => { throw Error('Unavailable in fixture'); };
export {
  unavailable as linkWithCredential, unavailable as linkWithPopup, unavailable as sendSignInLinkToEmail,
  unavailable as signInWithEmailLink, unavailable as signInWithPopup, unavailable as signOut,
};
