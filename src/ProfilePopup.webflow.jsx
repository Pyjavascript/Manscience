import { declareComponent } from "@webflow/react";
import ProfilePopup from "./components/ProfilePopup";

export default declareComponent(ProfilePopup, {
  name: "Profile Popup",
  description:
    "Opens the profile pop-up when an element with data-open-profile is clicked.",
  group: "Manascience",
  options: {
    ssr: false,
  },
});
