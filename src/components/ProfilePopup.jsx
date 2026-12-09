import { useEffect, useState } from "react";
import ProfileInfoModal from "./ProfileInfoModal";
import { supabase } from "../supabase";

// Invisible until an element with the `data-open-profile` attribute is
// clicked anywhere on the page (e.g. the navbar's profile icon in Webflow),
// then shows the profile pop-up. Logged-out visitors go to the login page.
function ProfilePopup() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onClick = async (e) => {
      if (!e.target.closest?.("[data-open-profile]")) return;
      e.preventDefault();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        window.location.href = `${window.location.origin}/auth`;
        return;
      }
      setOpen(true);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  if (!open) return null;

  return (
    <ProfileInfoModal
      onClose={() => setOpen(false)}
      onLogout={async () => {
        await supabase.auth.signOut();
        setOpen(false);
        window.location.reload();
      }}
    />
  );
}

export default ProfilePopup;
