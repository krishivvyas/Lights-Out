import { useSyncExternalStore } from "react";
import { cloud } from "../profile/cloud";
import { S } from "./strings";

/** "Save your progress" card: sign in with Google so XP and outfits follow you to every device. */
export default function AccountCard() {
  const st = useSyncExternalStore(cloud.subscribe, cloud.get);
  const A = S.account;
  if (st.status === "off") return <div className="account-card paper is-off"><p>{A.off}</p></div>;
  if (st.status === "in") {
    return (
      <div className="account-card paper is-in">
        <div className="font-black">✓ {A.signedIn(st.who)}</div>
        <p>{A.synced}</p>
        <button className="link-btn" onClick={() => void cloud.signOut()}>{A.signOut}</button>
      </div>
    );
  }
  return (
    <div className="account-card paper">
      <div className="font-black">{A.title}</div>
      <p>{st.status === "error" ? A.error : A.pitch}</p>
      <button className="google-btn" disabled={st.status === "busy"} onClick={() => void cloud.signIn()}>
        <svg viewBox="0 0 48 48" aria-hidden className="h-5 w-5">
          <path fill="#ea4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z" />
          <path fill="#4285f4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z" />
          <path fill="#fbbc05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z" />
          <path fill="#34a853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
        </svg>
        {st.status === "busy" ? A.busy : st.status === "error" ? A.retry : A.google}
      </button>
    </div>
  );
}
